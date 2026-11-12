// Supplier Return Service
import { getPrismaClient } from '../database'
import { randomUUID } from 'crypto'
import type { SupplierReturn, CreateSupplierReturnInput, ApiResponse } from '../../shared/types'
import { AuthService } from './auth.service'

const RETURN_NUMBER_PREFIX = 'SRT'

export class SupplierReturnService {
    private static generateReturnNumber(): string {
        const date = new Date()
        const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '')
        const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0')
        return `${RETURN_NUMBER_PREFIX}-${dateStr}-${random}`
    }

    private static mapSupplierReturn(ret: any): SupplierReturn {
        return {
            id: ret.id,
            returnNumber: ret.returnNumber,
            supplierId: ret.supplierId,
            supplier: ret.supplier ? {
                id: ret.supplier.id,
                name: ret.supplier.name,
                company: ret.supplier.company,
                email: ret.supplier.email,
                phone: ret.supplier.phone,
                isActive: ret.supplier.isActive,
                createdAt: ret.supplier.createdAt.toISOString(),
                updatedAt: ret.supplier.updatedAt.toISOString(),
            } : undefined,
            userId: ret.userId,
            reason: ret.reason,
            creditNoteNo: ret.creditNoteNo,
            items: ret.items?.map((item: any) => ({
                id: item.id,
                supplierReturnId: item.supplierReturnId,
                productId: item.productId,
                product: item.product ? {
                    id: item.product.id,
                    name: item.product.name,
                    sku: item.product.sku,
                } : undefined,
                quantity: item.quantity,
                cost: item.cost,
                total: item.total,
                batchNo: item.batchNo,
                expiryDate: item.expiryDate?.toISOString(),
            })) ?? [],
            subtotal: ret.subtotal,
            total: ret.total,
            status: ret.status,
            createdAt: ret.createdAt.toISOString(),
            updatedAt: ret.updatedAt.toISOString(),
        }
    }

    static async create(data: CreateSupplierReturnInput): Promise<ApiResponse<SupplierReturn>> {
        try {
            const prisma = getPrismaClient()
            const currentUser = AuthService.getCurrentUser()

            if (!currentUser) {
                return { success: false, error: 'User not authenticated' }
            }

            // Verify supplier exists
            const supplier = await prisma.supplier.findFirst({
                where: { id: data.supplierId, deletedAt: null }
            })

            if (!supplier) {
                return { success: false, error: 'Supplier not found' }
            }

            const ret = await prisma.$transaction(async (tx) => {
                // Pre-validate stock and batches
                const inventoryMap = new Map<string, any>()
                const batchMap = new Map<string, any>()

                for (const item of data.items) {
                    const inventory = await tx.inventory.findFirst({
                        where: { productId: item.productId, deletedAt: null },
                        include: { product: true }
                    })
                    if (!inventory) {
                        throw new Error(`Inventory not found for product ${item.productId}`)
                    }
                    if (inventory.quantity < item.quantity) {
                        throw new Error(`Insufficient stock for product ${inventory.product?.name || item.productId}. Available: ${inventory.quantity}, Requested: ${item.quantity}`)
                    }
                    inventoryMap.set(item.productId, inventory)

                    if (item.batchNo) {
                        const batch = await tx.inventoryBatch.findFirst({
                            where: {
                                inventoryId: inventory.id,
                                batchNo: item.batchNo,
                                deletedAt: null,
                            }
                        })
                        if (!batch) {
                            throw new Error(`Batch ${item.batchNo} not found`)
                        }
                        if (batch.quantity < item.quantity) {
                            throw new Error(`Insufficient stock in batch ${item.batchNo}. Available: ${batch.quantity}, Requested: ${item.quantity}`)
                        }
                        batchMap.set(`${inventory.id}_${item.batchNo}`, batch)
                    }
                }

                // Calculate totals
                let subtotal = 0
                const returnItems = data.items.map((item) => {
                    const itemTotal = item.cost * item.quantity
                    subtotal += itemTotal
                    return {
                        id: randomUUID(),
                        productId: item.productId,
                        quantity: item.quantity,
                        cost: item.cost,
                        total: itemTotal,
                        batchNo: item.batchNo,
                        expiryDate: item.expiryDate ? new Date(item.expiryDate) : undefined,
                    }
                })

                // Create supplier return with items
                const createdReturn = await tx.supplierReturn.create({
                    data: {
                        returnNumber: this.generateReturnNumber(),
                        supplierId: data.supplierId,
                        userId: currentUser.id,
                        reason: data.reason,
                        creditNoteNo: data.creditNoteNo,
                        subtotal,
                        total: subtotal, // No tax for supplier returns
                        status: 'COMPLETED',
                        items: {
                            create: returnItems,
                        },
                    },
                    include: {
                        supplier: true,
                        items: {
                            include: { product: true },
                        },
                    },
                })

                // REDUCE inventory and batches for returned items (going back to supplier)
                for (const item of data.items) {
                    const inventory = inventoryMap.get(item.productId)!
                    const newQuantity = Math.max(0, inventory.quantity - item.quantity)
                    await tx.inventory.update({
                        where: { id: inventory.id },
                        data: { quantity: newQuantity },
                    })

                    if (item.batchNo) {
                        const batch = batchMap.get(`${inventory.id}_${item.batchNo}`)
                        if (batch) {
                            const newBatchQty = Math.max(0, batch.quantity - item.quantity)
                            await tx.inventoryBatch.update({
                                where: { id: batch.id },
                                data: {
                                    quantity: newBatchQty,
                                    status: newBatchQty === 0 ? 'OUT_OF_STOCK' : batch.status,
                                },
                            })
                        }
                    }
                }

                return createdReturn
            })

            return { success: true, data: this.mapSupplierReturn(ret) }
        } catch (error) {
            console.error('Create supplier return error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to create supplier return',
            }
        }
    }

    static async getAll(): Promise<ApiResponse<SupplierReturn[]>> {
        try {
            const prisma = getPrismaClient()
            const returns = await prisma.supplierReturn.findMany({
                include: {
                    supplier: true,
                    items: {
                        include: { product: true },
                    },
                },
                orderBy: { createdAt: 'desc' },
            })

            return { success: true, data: returns.map(this.mapSupplierReturn) }
        } catch (error) {
            console.error('Get all supplier returns error:', error)
            return { success: false, error: 'Failed to fetch supplier returns' }
        }
    }

    static async getBySupplierId(supplierId: string): Promise<ApiResponse<SupplierReturn[]>> {
        try {
            const prisma = getPrismaClient()
            const returns = await prisma.supplierReturn.findMany({
                where: { supplierId },
                include: {
                    supplier: true,
                    items: {
                        include: { product: true },
                    },
                },
                orderBy: { createdAt: 'desc' },
            })

            return { success: true, data: returns.map(this.mapSupplierReturn) }
        } catch (error) {
            console.error('Get supplier returns by supplier error:', error)
            return { success: false, error: 'Failed to fetch supplier returns' }
        }
    }
}
