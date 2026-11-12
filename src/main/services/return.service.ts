// Return Service
import { getPrismaClient } from '../database'
import { randomUUID } from 'crypto'
import type { Return, ReturnItem, CreateReturnInput, ApiResponse } from '../../shared/types'
import { AuthService } from './auth.service'

const RETURN_NUMBER_PREFIX = 'RET'

export class ReturnService {
    private static generateReturnNumber(): string {
        const date = new Date()
        const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '')
        const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0')
        return `${RETURN_NUMBER_PREFIX}-${dateStr}-${random}`
    }

    private static mapReturn(ret: any): Return {
        return {
            id: ret.id,
            returnNumber: ret.returnNumber,
            saleId: ret.saleId,
            sale: ret.sale ? {
                id: ret.sale.id,
                saleNumber: ret.sale.saleNumber,
                userId: ret.sale.userId,
                customerId: ret.sale.customerId,
                items: [],
                subtotal: ret.sale.subtotal,
                tax: ret.sale.tax,
                discount: ret.sale.discount,
                total: ret.sale.total,
                paymentType: ret.sale.paymentType,
                status: ret.sale.status,
                createdAt: ret.sale.createdAt.toISOString(),
                updatedAt: ret.sale.updatedAt.toISOString(),
            } : undefined,
            userId: ret.userId,
            reason: ret.reason,
            items: ret.items?.map((item: any) => ({
                id: item.id,
                returnId: item.returnId,
                productId: item.productId,
                product: item.product ? {
                    id: item.product.id,
                    name: item.product.name,
                    sku: item.product.sku,
                } : undefined,
                quantity: item.quantity,
                price: item.price,
                total: item.total,
                reviewStatus: item.reviewStatus,
                reviewedAt: item.reviewedAt?.toISOString(),
                reviewNotes: item.reviewNotes,
            })) ?? [],
            subtotal: ret.subtotal,
            tax: ret.tax,
            total: ret.total,
            status: ret.status,
            createdAt: ret.createdAt.toISOString(),
            updatedAt: ret.updatedAt.toISOString(),
        }
    }

    static async create(data: CreateReturnInput): Promise<ApiResponse<Return>> {
        try {
            const prisma = getPrismaClient()
            const currentUser = AuthService.getCurrentUser()

            if (!currentUser) {
                return { success: false, error: 'User not authenticated' }
            }

            if (!data.items || data.items.length === 0) {
                return { success: false, error: 'Return must contain at least one item' }
            }

            const alertEvents: Array<{ productId: string; newQuantity: number; minStock: number }> = []

            const ret = await prisma.$transaction(async (tx) => {
                // 1. Verify sale exists and retrieve items and prior returns
                const sale = await tx.sale.findUnique({
                    where: { id: data.saleId },
                    include: {
                        items: true,
                        returns: {
                            include: { items: true },
                        },
                    },
                })

                if (!sale) {
                    throw new Error('Sale not found')
                }

                // 2. Validate sale is not voided
                if (sale.status === 'VOIDED') {
                    throw new Error('Cannot return items from a voided sale')
                }

                // 3. Aggregate requested return quantities by productId
                const requestedReturnMap = new Map<string, number>()
                for (const item of data.items) {
                    if (item.quantity <= 0 || !Number.isFinite(item.quantity)) {
                        throw new Error(`Invalid return quantity: ${item.quantity}`)
                    }
                    if (item.price < 0 || !Number.isFinite(item.price)) {
                        throw new Error(`Invalid item price: ${item.price}`)
                    }
                    const current = requestedReturnMap.get(item.productId) ?? 0
                    requestedReturnMap.set(item.productId, current + item.quantity)
                }

                // 4. Map original sold items by productId
                const soldQtyMap = new Map<string, number>()
                for (const saleItem of sale.items) {
                    const current = soldQtyMap.get(saleItem.productId) ?? 0
                    soldQtyMap.set(saleItem.productId, current + saleItem.quantity)
                }

                // 5. Verify returned items belong to original sale
                for (const [productId] of requestedReturnMap) {
                    if (!soldQtyMap.has(productId)) {
                        throw new Error('Returned item was not part of the original sale')
                    }
                }

                // 6. Calculate prior returned quantities per productId (excluding rejected returns)
                const priorReturnedQtyMap = new Map<string, number>()
                if (sale.returns) {
                    for (const priorReturn of sale.returns) {
                        if (priorReturn.status === 'REJECTED') continue
                        for (const priorItem of priorReturn.items) {
                            const current = priorReturnedQtyMap.get(priorItem.productId) ?? 0
                            priorReturnedQtyMap.set(priorItem.productId, current + priorItem.quantity)
                        }
                    }
                }

                // 7. Validate requested return quantity <= (sold - priorReturned)
                for (const [productId, reqQty] of requestedReturnMap) {
                    const originalSold = soldQtyMap.get(productId) ?? 0
                    const priorReturned = priorReturnedQtyMap.get(productId) ?? 0
                    if (priorReturned + reqQty > originalSold) {
                        throw new Error('Return quantity exceeds purchased quantity')
                    }
                }

                // 8. Determine review status (phrase-aware matching for defective keywords)
                const reasonLower = (data.reason || '').toLowerCase().trim()
                const needsReview = Boolean(
                    data.reason && ['defective', 'expired', 'damaged', 'quality'].some((kw) => reasonLower.includes(kw))
                )

                // 9. Calculate totals
                let subtotal = 0
                const returnItems = data.items.map((item) => {
                    const itemTotal = item.price * item.quantity
                    subtotal += itemTotal
                    return {
                        id: randomUUID(),
                        productId: item.productId,
                        quantity: item.quantity,
                        price: item.price,
                        total: itemTotal,
                        reviewStatus: needsReview ? 'PENDING' : 'NOT_APPLICABLE',
                    }
                })

                const taxAmount = subtotal * data.tax
                const total = subtotal + taxAmount

                // 10. Create return record with items
                const createdReturn = await tx.return.create({
                    data: {
                        returnNumber: this.generateReturnNumber(),
                        saleId: data.saleId,
                        userId: currentUser.id,
                        reason: data.reason,
                        subtotal,
                        tax: taxAmount,
                        total,
                        status: 'COMPLETED',
                        items: {
                            create: returnItems,
                        },
                    },
                    include: {
                        sale: true,
                        items: {
                            include: { product: true },
                        },
                    },
                })

                // 11. Restock inventory for non-defective items
                if (!needsReview) {
                    for (const [productId, reqQty] of requestedReturnMap) {
                        const inventory = await tx.inventory.findUnique({
                            where: { productId },
                        })
                        if (inventory) {
                            const newQuantity = inventory.quantity + reqQty
                            await tx.inventory.update({
                                where: { id: inventory.id },
                                data: { quantity: newQuantity },
                            })
                            alertEvents.push({
                                productId,
                                newQuantity,
                                minStock: inventory.minStock,
                            })
                        }
                    }
                }

                // 12. Transition sale status to PARTIALLY_RETURNED
                await tx.sale.update({
                    where: { id: data.saleId },
                    data: { status: 'PARTIALLY_RETURNED' },
                })

                return createdReturn
            })

            // 13. Decouple post-transaction notifications
            if (alertEvents.length > 0) {
                const { NotificationService } = await import('./notification.service')
                for (const alert of alertEvents) {
                    try {
                        await NotificationService.resolveStockAlerts(alert.productId, alert.newQuantity, alert.minStock)
                    } catch (notifErr) {
                        console.warn('Post-return notification warning:', notifErr)
                    }
                }
            }

            return { success: true, data: this.mapReturn(ret) }
        } catch (error) {
            console.error('Create return error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to create return',
            }
        }
    }

    static async getAll(): Promise<ApiResponse<Return[]>> {
        try {
            const prisma = getPrismaClient()
            const returns = await prisma.return.findMany({
                include: {
                    sale: true,
                    items: {
                        include: { product: true },
                    },
                },
                orderBy: { createdAt: 'desc' },
            })

            return { success: true, data: returns.map(this.mapReturn) }
        } catch (error) {
            console.error('Get all returns error:', error)
            return { success: false, error: 'Failed to fetch returns' }
        }
    }

    static async getBySaleId(saleId: string): Promise<ApiResponse<Return[]>> {
        try {
            const prisma = getPrismaClient()
            const returns = await prisma.return.findMany({
                where: { saleId },
                include: {
                    sale: true,
                    items: {
                        include: { product: true },
                    },
                },
                orderBy: { createdAt: 'desc' },
            })

            return { success: true, data: returns.map(this.mapReturn) }
        } catch (error) {
            console.error('Get returns by sale error:', error)
            return { success: false, error: 'Failed to fetch returns for sale' }
        }
    }

    // Get items pending review
    static async getPendingReviews(): Promise<ApiResponse<ReturnItem[]>> {
        try {
            const prisma = getPrismaClient()
            const items = await prisma.returnItem.findMany({
                where: { reviewStatus: 'PENDING' },
                include: {
                    product: true,
                    return: {
                        include: { sale: true }
                    }
                },
                orderBy: { createdAt: 'desc' }
            })

            return {
                success: true,
                data: items.map((item: any) => ({
                    id: item.id,
                    returnId: item.returnId,
                    productId: item.productId,
                    product: item.product ? {
                        id: item.product.id,
                        name: item.product.name,
                        sku: item.product.sku,
                    } : undefined,
                    quantity: item.quantity,
                    price: item.price,
                    total: item.total,
                    reviewStatus: item.reviewStatus,
                    reviewedAt: item.reviewedAt?.toISOString(),
                    reviewNotes: item.reviewNotes,
                    return: item.return ? {
                        returnNumber: item.return.returnNumber,
                        reason: item.return.reason,
                        saleNumber: item.return.sale?.saleNumber,
                    } : undefined,
                }))
            }
        } catch (error) {
            console.error('Get pending reviews error:', error)
            return { success: false, error: 'Failed to fetch pending reviews' }
        }
    }

    // Approve item as defective/expired - mark for supplier return
    static async approveItem(itemId: string, notes?: string): Promise<ApiResponse<ReturnItem>> {
        try {
            const prisma = getPrismaClient()

            const existingItem = await prisma.returnItem.findUnique({
                where: { id: itemId }
            })

            if (!existingItem) {
                return { success: false, error: 'Item not found' }
            }

            if (existingItem.reviewStatus !== 'PENDING') {
                return { success: false, error: 'Item has already been reviewed' }
            }

            const item = await prisma.returnItem.update({
                where: { id: itemId },
                data: {
                    reviewStatus: 'APPROVED',
                    reviewedAt: new Date(),
                    reviewNotes: notes,
                },
                include: { product: true }
            })

            return {
                success: true,
                data: {
                    id: item.id,
                    returnId: item.returnId,
                    productId: item.productId,
                    product: item.product ? {
                        id: item.product.id,
                        name: item.product.name,
                        sku: item.product.sku,
                    } : undefined,
                    quantity: item.quantity,
                    price: item.price,
                    total: item.total,
                    reviewStatus: item.reviewStatus as any,
                    reviewedAt: item.reviewedAt?.toISOString(),
                    reviewNotes: item.reviewNotes || undefined,
                }
            }
        } catch (error) {
            console.error('Approve item error:', error)
            return { success: false, error: 'Failed to approve item' }
        }
    }

    // Reject item - restore to inventory
    static async rejectItem(itemId: string, notes?: string): Promise<ApiResponse<ReturnItem>> {
        try {
            const prisma = getPrismaClient()

            const { item, alertEvent } = await prisma.$transaction(async (tx) => {
                // Get item first
                const existingItem = await tx.returnItem.findUnique({
                    where: { id: itemId }
                })

                if (!existingItem) {
                    throw new Error('Item not found')
                }

                if (existingItem.reviewStatus !== 'PENDING') {
                    throw new Error('Item has already been reviewed')
                }

                // Update item status
                const updatedItem = await tx.returnItem.update({
                    where: { id: itemId },
                    data: {
                        reviewStatus: 'REJECTED',
                        reviewedAt: new Date(),
                        reviewNotes: notes,
                    },
                    include: { product: true }
                })

                let event: { productId: string; newQuantity: number; minStock: number } | null = null

                // Restore inventory (customer was wrong, item is fine)
                const inventory = await tx.inventory.findUnique({
                    where: { productId: existingItem.productId }
                })
                if (inventory) {
                    const newQuantity = inventory.quantity + existingItem.quantity
                    await tx.inventory.update({
                        where: { id: inventory.id },
                        data: { quantity: newQuantity }
                    })
                    event = {
                        productId: existingItem.productId,
                        newQuantity,
                        minStock: inventory.minStock,
                    }
                }

                return { item: updatedItem, alertEvent: event }
            })

            // Resolve alerts post-transaction
            if (alertEvent) {
                try {
                    const { NotificationService } = await import('./notification.service')
                    await NotificationService.resolveStockAlerts(alertEvent.productId, alertEvent.newQuantity, alertEvent.minStock)
                } catch (notifErr) {
                    console.warn('Post-reject notification warning:', notifErr)
                }
            }

            return {
                success: true,
                data: {
                    id: item.id,
                    returnId: item.returnId,
                    productId: item.productId,
                    product: item.product ? {
                        id: item.product.id,
                        name: item.product.name,
                        sku: item.product.sku,
                    } : undefined,
                    quantity: item.quantity,
                    price: item.price,
                    total: item.total,
                    reviewStatus: item.reviewStatus as any,
                    reviewedAt: item.reviewedAt?.toISOString(),
                    reviewNotes: item.reviewNotes || undefined,
                }
            }
        } catch (error) {
            console.error('Reject item error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to reject item'
            }
        }
    }

    // Get approved items ready for supplier return
    static async getApprovedItems(): Promise<ApiResponse<ReturnItem[]>> {
        try {
            const prisma = getPrismaClient()
            const items = await prisma.returnItem.findMany({
                where: { reviewStatus: 'APPROVED' },
                include: {
                    product: {
                        include: { supplier: true }
                    },
                    return: true
                },
                orderBy: { createdAt: 'desc' }
            })

            return {
                success: true,
                data: items.map((item: any) => ({
                    id: item.id,
                    returnId: item.returnId,
                    productId: item.productId,
                    product: item.product ? {
                        id: item.product.id,
                        name: item.product.name,
                        sku: item.product.sku,
                        supplierId: item.product.supplierId,
                        supplier: item.product.supplier,
                    } : undefined,
                    quantity: item.quantity,
                    price: item.price,
                    total: item.total,
                    reviewStatus: item.reviewStatus,
                    reviewedAt: item.reviewedAt?.toISOString(),
                    reviewNotes: item.reviewNotes,
                }))
            }
        } catch (error) {
            console.error('Get approved items error:', error)
            return { success: false, error: 'Failed to fetch approved items' }
        }
    }
}
