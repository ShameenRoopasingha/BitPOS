// Inventory Service
import { getPrismaClient } from '../database'
import type { Inventory, InventoryBatch, UpdateStockInput, ApiResponse } from '../../shared/types'
import { NotificationService } from './notification.service'
import { EXPIRY_WARNING_DAYS, EXPIRY_CRITICAL_DAYS } from '../../shared/constants'
import { AuthService } from './auth.service'

export class InventoryService {
    private static mapInventory(inv: any): Inventory {
        return {
            id: inv.id,
            productId: inv.productId,
            product: inv.product ? {
                id: inv.product.id,
                sku: inv.product.sku,
                name: inv.product.name,
                description: inv.product.description,
                price: inv.product.price,
                cost: inv.product.cost,
                categoryId: inv.product.categoryId,
                sellType: inv.product.sellType,
                unitOfMeasure: inv.product.unitOfMeasure,
                isActive: inv.product.isActive,
                createdAt: inv.product.createdAt.toISOString(),
                updatedAt: inv.product.updatedAt.toISOString(),
            } : undefined,
            quantity: inv.quantity,
            minStock: inv.minStock,
            location: inv.location,
            batches: inv.batches?.map((b: any) => ({
                id: b.id,
                inventoryId: b.inventoryId,
                batchNo: b.batchNo,
                quantity: b.quantity,
                expiryDate: b.expiryDate?.toISOString(),
                status: b.status,
                receivedAt: b.receivedAt.toISOString(),
                createdAt: b.createdAt.toISOString(),
                updatedAt: b.updatedAt.toISOString(),
            })),
            createdAt: inv.createdAt.toISOString(),
            updatedAt: inv.updatedAt.toISOString(),
        }
    }

    static async getStock(productId: string): Promise<ApiResponse<Inventory>> {
        try {
            const prisma = getPrismaClient()
            const inventory = await prisma.inventory.findUnique({
                where: { productId },
                include: {
                    product: true,
                    batches: true,
                },
            })

            if (!inventory) {
                return { success: false, error: 'Inventory not found' }
            }

            return { success: true, data: this.mapInventory(inventory) }
        } catch (error) {
            console.error('Get stock error:', error)
            return { success: false, error: 'Failed to fetch inventory' }
        }
    }

    static async updateStock(
        productId: string,
        quantity: number,
        batchData?: UpdateStockInput
    ): Promise<ApiResponse<Inventory>> {
        try {
            const prisma = getPrismaClient()
            let alertEvent: { productId: string; newQuantity: number; minStock: number } | null = null

            const updated = await prisma.$transaction(async (tx) => {
                // Find or create inventory
                let inventory = await tx.inventory.findUnique({
                    where: { productId },
                })

                if (!inventory) {
                    inventory = await tx.inventory.create({
                        data: { productId, quantity: 0 },
                    })
                }

                // If batch data is provided, create the batch record
                if (batchData?.batchNo) {
                    await tx.inventoryBatch.create({
                        data: {
                            inventoryId: inventory.id,
                            batchNo: batchData.batchNo,
                            quantity: quantity,
                            expiryDate: batchData.expiryDate ? new Date(batchData.expiryDate) : null,
                            status: batchData.status ?? 'GOOD',
                        },
                    })
                } else {
                    // Non-batch stock update: update inventory quantity directly
                    const newQuantity = Math.max(0, inventory.quantity + quantity)
                    await tx.inventory.update({
                        where: { id: inventory.id },
                        data: { quantity: newQuantity },
                    })
                }

                // Recalculate accurately based on batches (or preserve non-batch quantity)
                await this.recalculateTotalQuantity(inventory.id, tx)

                // Fetch the truly updated record
                const result = await tx.inventory.findUnique({
                    where: { id: inventory.id },
                    include: {
                        product: true,
                        batches: {
                            where: { deletedAt: null },
                        },
                    },
                })

                if (result) {
                    alertEvent = {
                        productId: result.productId,
                        newQuantity: result.quantity,
                        minStock: result.minStock,
                    }
                }

                return result
            })

            if (!updated) return { success: false, error: 'Failed to fetch updated inventory' }

            if (alertEvent) {
                const alert = alertEvent as { productId: string; newQuantity: number; minStock: number }
                try {
                    await NotificationService.resolveStockAlerts(alert.productId, alert.newQuantity, alert.minStock)
                    if (alert.newQuantity <= alert.minStock && alert.newQuantity > 0) {
                        await NotificationService.createLowStockAlert(alert.productId, alert.newQuantity, alert.minStock)
                    } else if (alert.newQuantity <= 0) {
                        await NotificationService.createOutOfStockAlert(alert.productId)
                    }
                } catch (notifErr) {
                    console.warn('Post-stock-update notification warning:', notifErr)
                }
            }

            return { success: true, data: this.mapInventory(updated) }
        } catch (error) {
            console.error('Update stock error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to update stock',
            }
        }
    }

    static async getLowStock(): Promise<ApiResponse<Inventory[]>> {
        try {
            const prisma = getPrismaClient()
            const inventories = await prisma.inventory.findMany({
                where: {
                    deletedAt: null,
                    product: {
                        deletedAt: null,
                        isActive: true,
                    },
                },
                include: {
                    product: true,
                    batches: true,
                },
                orderBy: {
                    quantity: 'asc',
                },
            })

            const filtered = inventories.filter((inv) => (inv.quantity ?? 0) <= (inv.minStock ?? 10))

            return { success: true, data: filtered.map((inv) => this.mapInventory(inv)) }
        } catch (error) {
            console.error('Get low stock error:', error)
            return { success: false, error: 'Failed to fetch low stock items' }
        }
    }

    static async getExpiring(days: number = EXPIRY_WARNING_DAYS): Promise<ApiResponse<InventoryBatch[]>> {
        try {
            const prisma = getPrismaClient()
            const futureDate = new Date()
            futureDate.setDate(futureDate.getDate() + days)

            const batches = await prisma.inventoryBatch.findMany({
                where: {
                    expiryDate: {
                        lte: futureDate,
                        gte: new Date(),
                    },
                    quantity: { gt: 0 },
                },
                include: {
                    inventory: {
                        include: { product: true },
                    },
                },
                orderBy: { expiryDate: 'asc' },
            })

            return {
                success: true,
                data: batches.map((b) => ({
                    id: b.id,
                    inventoryId: b.inventoryId,
                    batchNo: b.batchNo,
                    quantity: b.quantity,
                    expiryDate: b.expiryDate?.toISOString(),
                    status: b.status as InventoryBatch['status'],
                    receivedAt: b.receivedAt.toISOString(),
                    createdAt: b.createdAt.toISOString(),
                    updatedAt: b.updatedAt.toISOString(),
                })),
            }
        } catch (error) {
            console.error('Get expiring error:', error)
            return { success: false, error: 'Failed to fetch expiring items' }
        }
    }

    static async getDefective(): Promise<ApiResponse<InventoryBatch[]>> {
        try {
            const prisma = getPrismaClient()
            const batches = await prisma.inventoryBatch.findMany({
                where: { status: 'DEFECTIVE' },
                include: {
                    inventory: {
                        include: { product: true },
                    },
                },
            })

            return {
                success: true,
                data: batches.map((b) => ({
                    id: b.id,
                    inventoryId: b.inventoryId,
                    batchNo: b.batchNo,
                    quantity: b.quantity,
                    expiryDate: b.expiryDate?.toISOString(),
                    status: b.status as InventoryBatch['status'],
                    receivedAt: b.receivedAt.toISOString(),
                    createdAt: b.createdAt.toISOString(),
                    updatedAt: b.updatedAt.toISOString(),
                })),
            }
        } catch (error) {
            console.error('Get defective error:', error)
            return { success: false, error: 'Failed to fetch defective items' }
        }
    }

    static async getAllWithDetails(): Promise<ApiResponse<Inventory[]>> {
        try {
            const prisma = getPrismaClient()
            const inventories = await prisma.inventory.findMany({
                include: {
                    product: {
                        include: {
                            category: true,
                            supplier: true,
                        },
                    },
                    batches: true,
                },
                orderBy: { product: { name: 'asc' } },
            })

            return { success: true, data: inventories.map(this.mapInventory) }
        } catch (error) {
            console.error('Get all inventory error:', error)
            return { success: false, error: 'Failed to fetch inventory' }
        }
    }

    // Check expiring items and create notifications
    static async checkExpiringItems(): Promise<void> {
        try {
            const prisma = getPrismaClient()
            const warningDate = new Date()
            warningDate.setDate(warningDate.getDate() + EXPIRY_WARNING_DAYS)

            const criticalDate = new Date()
            criticalDate.setDate(criticalDate.getDate() + EXPIRY_CRITICAL_DAYS)

            // Find items expiring within warning period
            const expiringBatches = await prisma.inventoryBatch.findMany({
                where: {
                    expiryDate: {
                        lte: warningDate,
                        gte: new Date(),
                    },
                    status: 'GOOD',
                    quantity: { gt: 0 },
                },
                include: {
                    inventory: {
                        include: { product: true },
                    },
                },
            })

            for (const batch of expiringBatches) {
                const daysUntilExpiry = Math.ceil(
                    (batch.expiryDate!.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
                )

                if (daysUntilExpiry <= EXPIRY_CRITICAL_DAYS) {
                    await prisma.inventoryBatch.update({
                        where: { id: batch.id },
                        data: { status: 'EXPIRING_SOON' },
                    })
                    await this.recalculateTotalQuantity(batch.inventoryId)
                    await NotificationService.createExpiringAlert(
                        batch.inventory.product?.name ?? 'Unknown',
                        batch.batchNo,
                        daysUntilExpiry
                    )
                }
            }

            // Find expired items
            const expiredBatches = await prisma.inventoryBatch.findMany({
                where: {
                    expiryDate: { lt: new Date() },
                    status: { not: 'EXPIRED' },
                    quantity: { gt: 0 },
                },
                include: {
                    inventory: {
                        include: { product: true },
                    },
                },
            })

            for (const batch of expiredBatches) {
                await prisma.inventoryBatch.update({
                    where: { id: batch.id },
                    data: { status: 'EXPIRED' },
                })
                await this.recalculateTotalQuantity(batch.inventoryId)
                await NotificationService.createExpiredAlert(
                    batch.inventory.product?.name ?? 'Unknown',
                    batch.batchNo
                )
            }
        } catch (error) {
            console.error('Check expiring items error:', error)
        }
    }

    static async updateBatch(batchId: string, data: Partial<InventoryBatch>): Promise<ApiResponse<InventoryBatch>> {
        try {
            const prisma = getPrismaClient()
            const updated = await prisma.inventoryBatch.update({
                where: { id: batchId },
                data: {
                    batchNo: data.batchNo,
                    quantity: data.quantity,
                    expiryDate: data.expiryDate ? new Date(data.expiryDate) : undefined,
                    status: data.status,
                },
                include: { inventory: true }
            })

            // Recalculate total quantity for the inventory
            await this.recalculateTotalQuantity(updated.inventoryId)

            // Trigger defective alert if status is DEFECTIVE
            if (data.status === 'DEFECTIVE') {
                const prisma = getPrismaClient()
                const product = await prisma.product.findUnique({
                    where: { id: updated.inventory.productId }
                })
                if (product) {
                    await NotificationService.createDefectiveAlert(
                        product.id,
                        product.name,
                        updated.batchNo,
                        updated.quantity
                    )
                }
            } else {
                // If status is NOT defective, ensure any defective alert for this batch is resolved
                await NotificationService.resolveDefectiveAlert(updated.inventory.productId, updated.batchNo)
            }

            return {
                success: true,
                data: {
                    ...updated,
                    expiryDate: updated.expiryDate?.toISOString(),
                    status: updated.status as InventoryBatch['status'],
                    receivedAt: updated.receivedAt.toISOString(),
                    createdAt: updated.createdAt.toISOString(),
                    updatedAt: updated.updatedAt.toISOString(),
                } as any // Cast for simplicity since mapInventory handles full mapping usually
            }
        } catch (error) {
            console.error('Update batch error:', error)
            return { success: false, error: 'Failed to update batch' }
        }
    }

    static async deleteBatch(batchId: string): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()
            const batch = await prisma.inventoryBatch.findUnique({
                where: { id: batchId },
                include: { inventory: true }
            })

            if (!batch) {
                return { success: false, error: 'Batch not found' }
            }

            await prisma.inventoryBatch.delete({
                where: { id: batchId },
                include: { inventory: true }
            })

            // Resolve defective alert if it exists
            await NotificationService.resolveDefectiveAlert(batch.inventory.productId, batch.batchNo)

            // Recalculate total quantity for the inventory
            await this.recalculateTotalQuantity(batch.inventoryId)

            return { success: true, data: true }
        } catch (error) {
            console.error('Delete batch error:', error)
            return { success: false, error: 'Failed to delete batch' }
        }
    }

    static async processBatchDefect(
        batchId: string,
        action: 'DUMP' | 'RETURN',
        quantity: number,
        reason: string
    ): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()

            // 1. Pre-validate before any writes
            const batch = await prisma.inventoryBatch.findFirst({
                where: { id: batchId, deletedAt: null },
                include: { 
                    inventory: {
                        include: { product: true }
                    } 
                }
            })

            if (!batch) return { success: false, error: 'Batch not found' }
            if (quantity <= 0) return { success: false, error: 'Quantity must be greater than zero' }
            if (batch.quantity < quantity) return { success: false, error: 'Cannot process more than batch quantity' }
            if (action !== 'DUMP' && action !== 'RETURN') return { success: false, error: 'Invalid defect action' }

            let user: any = null
            if (action === 'RETURN') {
                const product = batch.inventory?.product
                if (!product?.supplierId) {
                    return { success: false, error: 'Cannot return product with no active supplier assigned' }
                }

                // Verify supplier exists in database
                const supplier = await prisma.supplier.findFirst({
                    where: { id: product.supplierId, deletedAt: null }
                })
                if (!supplier) {
                    return { success: false, error: 'Cannot return product with no active supplier assigned' }
                }

                const currentUser = AuthService.getCurrentUser()
                user = currentUser?.id 
                    ? currentUser 
                    : await prisma.user.findFirst({ where: { deletedAt: null, isActive: true } })

                if (!user) {
                    return { success: false, error: 'No active user found to record return' }
                }
            }

            const newQuantity = batch.quantity - quantity
            const newStatus = newQuantity === 0 ? 'OUT_OF_STOCK' : batch.status

            // 2. Wrap mutations in prisma.$transaction
            await prisma.$transaction(async (tx) => {
                // Decrement batch quantity and update status (OUT_OF_STOCK if quantity reaches 0)
                await tx.inventoryBatch.update({
                    where: { id: batchId },
                    data: { quantity: newQuantity, status: newStatus }
                })

                // If action is RETURN, create supplier return record with SRT- prefix
                if (action === 'RETURN') {
                    const product = batch.inventory.product
                    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '')
                    const randomStr = Math.floor(Math.random() * 10000).toString().padStart(4, '0')
                    const returnNumber = `SRT-${dateStr}-${randomStr}`
                    const lineCost = (product.cost ?? 0) * quantity

                    await tx.supplierReturn.create({
                        data: {
                            returnNumber,
                            supplierId: product.supplierId!,
                            userId: user.id,
                            reason: reason || 'DEFECTIVE',
                            subtotal: lineCost,
                            total: lineCost,
                            status: 'COMPLETED',
                            items: {
                                create: {
                                    productId: product.id,
                                    quantity,
                                    cost: product.cost ?? 0,
                                    total: lineCost,
                                    batchNo: batch.batchNo,
                                    expiryDate: batch.expiryDate
                                }
                            }
                        }
                    })
                }

                // Decrement parent inventory quantity
                const newInvQty = Math.max(0, batch.inventory.quantity - quantity)
                await tx.inventory.update({
                    where: { id: batch.inventoryId },
                    data: { quantity: newInvQty }
                })
            })

            // 3. Decouple notification calls outside the transaction
            const newInvQty = Math.max(0, batch.inventory.quantity - quantity)
            if (newQuantity === 0) {
                try {
                    await NotificationService.resolveDefectiveAlert(batch.inventory.productId, batch.batchNo)
                    const notifications = await prisma.notification.findMany({
                        where: {
                            type: { in: ['EXPIRED', 'EXPIRING_SOON'] },
                            data: { contains: `"batchNo":"${batch.batchNo}"` }
                        }
                    })
                    const toDelete = notifications.filter(n => {
                        try {
                            const d = JSON.parse(n.data || '{}')
                            return d.productId === batch.inventory.productId && d.batchNo === batch.batchNo
                        } catch { return false }
                    }).map(n => n.id)
                    if (toDelete.length > 0) {
                        await prisma.notification.deleteMany({ where: { id: { in: toDelete } } })
                    }
                } catch (notifErr) {
                    console.warn('Post-defect notification cleanup warning:', notifErr)
                }
            }

            try {
                await NotificationService.resolveStockAlerts(batch.inventory.productId, newInvQty, batch.inventory.minStock)
                if (newInvQty <= batch.inventory.minStock && newInvQty > 0) {
                    await NotificationService.createLowStockAlert(batch.inventory.productId, newInvQty, batch.inventory.minStock)
                } else if (newInvQty <= 0) {
                    await NotificationService.createOutOfStockAlert(batch.inventory.productId)
                }
            } catch (alertErr) {
                console.warn('Post-defect stock alert warning:', alertErr)
            }

            return { success: true, data: true }
        } catch (error) {
            console.error('Process batch defect error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to process batch defect'
            }
        }
    }

    static async recalculateTotalQuantity(inventoryId: string, txClient?: any): Promise<number> {
        const client = txClient || getPrismaClient()
        const inventory = await client.inventory.findFirst({
            where: {
                OR: [{ id: inventoryId }, { productId: inventoryId }],
                deletedAt: null
            },
            include: { product: true }
        })

        if (!inventory) return 0

        const totalBatchCount = await client.inventoryBatch.count({
            where: { inventoryId: inventory.id, deletedAt: null }
        })

        let totalQuantity = inventory.quantity

        if (totalBatchCount > 0) {
            const batches = await client.inventoryBatch.findMany({
                where: {
                    inventoryId: inventory.id,
                    deletedAt: null,
                    status: { in: ['GOOD', 'EXPIRING_SOON'] }
                }
            })

            totalQuantity = batches.reduce((sum: number, b: any) => sum + (b.quantity ?? 0), 0)

            await client.inventory.update({
                where: { id: inventory.id },
                data: { quantity: totalQuantity }
            })
        }

        // Resolve/Create alerts outside interactive transactions to prevent SQLite connection deadlocks
        if (!txClient) {
            try {
                await NotificationService.resolveStockAlerts(inventory.productId, totalQuantity, inventory.minStock)
                if (totalQuantity <= inventory.minStock && totalQuantity > 0) {
                    await NotificationService.createLowStockAlert(inventory.productId, totalQuantity, inventory.minStock)
                } else if (totalQuantity <= 0) {
                    await NotificationService.createOutOfStockAlert(inventory.productId)
                }
            } catch (alertErr) {
                console.warn('Recalculate stock alert warning:', alertErr)
            }
        }

        return totalQuantity
    }
}
