// Purchase Order Service
import { getPrismaClient } from '../database'
import type { PurchaseOrder, CreatePurchaseOrderInput, ApiResponse } from '../../shared/types'

export class PurchaseOrderService {
    static async create(data: CreatePurchaseOrderInput): Promise<ApiResponse<PurchaseOrder>> {
        try {
            const prisma = getPrismaClient()

            const created = await prisma.$transaction(async (tx) => {
                // 1. Verify supplier existence
                const supplier = await tx.supplier.findFirst({
                    where: { id: data.supplierId, deletedAt: null },
                })
                if (!supplier) {
                    throw new Error('Supplier not found')
                }

                // 2. Validate items and verify products exist
                for (const item of data.items) {
                    if (item.quantity <= 0 || !Number.isFinite(item.quantity)) {
                        throw new Error(`Invalid item quantity: ${item.quantity}`)
                    }
                    if (item.unitCost < 0 || !Number.isFinite(item.unitCost)) {
                        throw new Error(`Invalid unit cost: ${item.unitCost}`)
                    }
                    const product = await tx.product.findFirst({
                        where: { id: item.productId, deletedAt: null },
                    })
                    if (!product) {
                        throw new Error(`Product not found: ${item.productId}`)
                    }
                }

                // 3. Atomically generate unique PO number matching /^PO-\d+/
                let poNumber = `PO-${Date.now()}${Math.floor(100 + Math.random() * 900)}`
                while (await tx.purchaseOrder.findUnique({ where: { poNumber } })) {
                    poNumber = `PO-${Date.now()}${Math.floor(100 + Math.random() * 900)}`
                }

                // 4. Calculate totals
                let subtotal = 0
                const items = data.items.map(item => {
                    const total = item.quantity * item.unitCost
                    subtotal += total
                    return { ...item, total }
                })
                const tax = data.tax || 0
                const total = subtotal + tax

                // 5. Create PO and items atomically
                return await tx.purchaseOrder.create({
                    data: {
                        poNumber,
                        supplierId: data.supplierId,
                        subtotal,
                        tax,
                        total,
                        notes: data.notes,
                        items: {
                            create: items,
                        },
                    },
                    include: {
                        supplier: true,
                        items: true,
                    },
                })
            })

            return {
                success: true,
                data: this.mapPurchaseOrder(created),
            }
        } catch (error) {
            console.error('Create purchase order error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to create purchase order',
            }
        }
    }

    static async getAll(): Promise<ApiResponse<PurchaseOrder[]>> {
        try {
            const prisma = getPrismaClient()
            const orders = await prisma.purchaseOrder.findMany({
                where: { deletedAt: null },
                include: {
                    supplier: true,
                    items: true,
                },
                orderBy: { createdAt: 'desc' },
            })

            return {
                success: true,
                data: orders.map(this.mapPurchaseOrder),
            }
        } catch (error) {
            console.error('Get all purchase orders error:', error)
            return { success: false, error: 'Failed to fetch purchase orders' }
        }
    }

    static async getById(id: string): Promise<ApiResponse<PurchaseOrder>> {
        try {
            const prisma = getPrismaClient()
            const order = await prisma.purchaseOrder.findUnique({
                where: { id },
                include: {
                    supplier: true,
                    items: true,
                },
            })

            if (!order || order.deletedAt) {
                return { success: false, error: 'Purchase order not found' }
            }

            return {
                success: true,
                data: this.mapPurchaseOrder(order),
            }
        } catch (error) {
            console.error('Get purchase order by id error:', error)
            return { success: false, error: 'Failed to fetch purchase order' }
        }
    }

    static async updateStatus(id: string, status: string): Promise<ApiResponse<PurchaseOrder>> {
        try {
            const prisma = getPrismaClient()

            const updateData: any = { status }
            if (status === 'ORDERED') {
                updateData.orderedAt = new Date()
            } else if (status === 'RECEIVED') {
                updateData.receivedAt = new Date()
            }

            const order = await prisma.purchaseOrder.update({
                where: { id },
                data: updateData,
                include: {
                    supplier: true,
                    items: true,
                },
            })

            return {
                success: true,
                data: this.mapPurchaseOrder(order),
            }
        } catch (error) {
            console.error('Update purchase order status error:', error)
            return { success: false, error: 'Failed to update purchase order' }
        }
    }

    static async receiveItems(id: string, receivedItems: Array<{ itemId: string; quantity: number; batchNo?: string; expiryDate?: string }>): Promise<ApiResponse<PurchaseOrder>> {
        try {
            const prisma = getPrismaClient()

            const updatedOrder = await prisma.$transaction(async (tx) => {
                const order = await tx.purchaseOrder.findUnique({
                    where: { id },
                    include: { items: true },
                })

                if (!order || order.deletedAt) {
                    throw new Error('Purchase order not found')
                }

                if (order.status === 'CANCELLED') {
                    throw new Error('Cannot receive items for a cancelled purchase order')
                }

                // 1. Boundary & quantity validation
                const itemMap = new Map(order.items.map((i) => [i.id, i]))
                const plannedReceived = new Map<string, number>()

                for (const item of receivedItems) {
                    if (!Number.isFinite(item.quantity) || item.quantity < 0) {
                        throw new Error('Received quantity cannot be negative')
                    }
                    if (item.quantity === 0) continue

                    const poItem = itemMap.get(item.itemId)
                    if (!poItem) {
                        // TC-PO-B5: Non-existent item IDs are ignored safely
                        continue
                    }

                    const currentTotal = plannedReceived.get(item.itemId) ?? poItem.receivedQty
                    const newTotal = currentTotal + item.quantity

                    if (newTotal > poItem.quantity) {
                        throw new Error(
                            `Received quantity (${newTotal}) exceeds ordered quantity (${poItem.quantity}) for item ${poItem.id}`
                        )
                    }
                    plannedReceived.set(item.itemId, newTotal)
                }

                // 2. Process valid items
                for (const item of receivedItems) {
                    if (item.quantity <= 0) continue

                    const poItem = itemMap.get(item.itemId)
                    if (!poItem) continue

                    // Update PO item received qty
                    await tx.purchaseOrderItem.update({
                        where: { id: item.itemId },
                        data: { receivedQty: { increment: item.quantity } },
                    })

                    // Add to inventory (find or create)
                    let inventory = await tx.inventory.findUnique({
                        where: { productId: poItem.productId },
                    })

                    if (!inventory) {
                        inventory = await tx.inventory.create({
                            data: {
                                productId: poItem.productId,
                                quantity: item.quantity,
                                minStock: 10,
                            },
                        })
                    } else {
                        await tx.inventory.update({
                            where: { id: inventory.id },
                            data: { quantity: { increment: item.quantity } },
                        })
                    }

                    // Create InventoryBatch if batch data is supplied or product has existing batches
                    if (item.batchNo) {
                        await tx.inventoryBatch.create({
                            data: {
                                inventoryId: inventory.id,
                                batchNo: item.batchNo,
                                quantity: item.quantity,
                                expiryDate: item.expiryDate ? new Date(item.expiryDate) : null,
                                status: 'GOOD',
                            },
                        })
                    } else {
                        const existingBatchesCount = await tx.inventoryBatch.count({
                            where: { inventoryId: inventory.id, deletedAt: null },
                        })
                        if (existingBatchesCount > 0) {
                            await tx.inventoryBatch.create({
                                data: {
                                    inventoryId: inventory.id,
                                    batchNo: `${order.poNumber}`,
                                    quantity: item.quantity,
                                    status: 'GOOD',
                                },
                            })
                        }
                    }
                }

                // 3. Check if all items received - auto-set to RECEIVED
                const freshItems = await tx.purchaseOrderItem.findMany({
                    where: { purchaseOrderId: id },
                })
                const allReceived = freshItems.every(i => i.receivedQty >= i.quantity)
                if (allReceived) {
                    await tx.purchaseOrder.update({
                        where: { id },
                        data: { status: 'RECEIVED', receivedAt: new Date() },
                    })
                }

                const finalOrder = await tx.purchaseOrder.findUnique({
                    where: { id },
                    include: { supplier: true, items: true },
                })

                return finalOrder!
            })

            return {
                success: true,
                data: this.mapPurchaseOrder(updatedOrder),
            }
        } catch (error) {
            console.error('Receive purchase order items error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to receive items',
            }
        }
    }

    static async delete(id: string): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()
            await prisma.purchaseOrder.update({
                where: { id },
                data: { deletedAt: new Date() },
            })
            return { success: true, data: true }
        } catch (error) {
            console.error('Delete purchase order error:', error)
            return { success: false, error: 'Failed to delete purchase order' }
        }
    }

    private static mapPurchaseOrder(po: any): PurchaseOrder {
        return {
            id: po.id,
            poNumber: po.poNumber,
            supplierId: po.supplierId,
            supplier: po.supplier,
            items: po.items?.map((item: any) => ({
                id: item.id,
                purchaseOrderId: item.purchaseOrderId,
                productId: item.productId,
                quantity: item.quantity,
                unitCost: item.unitCost,
                receivedQty: item.receivedQty,
                total: item.total,
            })) || [],
            subtotal: po.subtotal,
            tax: po.tax,
            total: po.total,
            status: po.status,
            notes: po.notes,
            orderedAt: po.orderedAt?.toISOString(),
            receivedAt: po.receivedAt?.toISOString(),
            createdAt: po.createdAt.toISOString(),
            updatedAt: po.updatedAt.toISOString(),
        }
    }
}
