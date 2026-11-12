// Sale Service
import { getPrismaClient } from '../database'
import { randomUUID } from 'crypto'
import type { Sale, CreateSaleInput, ApiResponse } from '../../shared/types'
import { SALE_NUMBER_PREFIX } from '../../shared/constants'
import { AuthService } from './auth.service'
import { DiscountService } from './discount.service'

export class SaleService {
    private static mapSale(sale: any): Sale {
        return {
            id: sale.id,
            saleNumber: sale.saleNumber,
            userId: sale.userId,
            user: sale.user ? {
                id: sale.user.id,
                email: sale.user.email,
                name: sale.user.name,
                role: sale.user.role,
                isActive: sale.user.isActive,
                createdAt: sale.user.createdAt.toISOString(),
                updatedAt: sale.user.updatedAt.toISOString(),
            } : undefined,
            customerId: sale.customerId,
            customer: sale.customer ? {
                id: sale.customer.id,
                name: sale.customer.name,
                email: sale.customer.email,
                phone: sale.customer.phone,
                address: sale.customer.address,
                notes: sale.customer.notes,
                isActive: sale.customer.isActive,
                createdAt: sale.customer.createdAt.toISOString(),
                updatedAt: sale.customer.updatedAt.toISOString(),
            } : undefined,
            items: sale.items?.map((item: any) => ({
                id: item.id,
                saleId: item.saleId,
                productId: item.productId,
                product: item.product ? {
                    id: item.product.id,
                    sku: item.product.sku,
                    name: item.product.name,
                    price: item.product.price,
                    cost: item.product.cost,
                    categoryId: item.product.categoryId,
                    isActive: item.product.isActive,
                    createdAt: item.product.createdAt.toISOString(),
                    updatedAt: item.product.updatedAt.toISOString(),
                } : undefined,
                quantity: item.quantity,
                price: item.price,
                discount: item.discount,
                total: item.total,
            })) ?? [],
            subtotal: sale.subtotal,
            tax: sale.tax,
            discount: sale.discount,
            total: sale.total,
            paymentType: sale.paymentType,
            status: sale.status,
            createdAt: sale.createdAt.toISOString(),
            updatedAt: sale.updatedAt.toISOString(),
        }
    }

    private static generateSaleNumber(): string {
        const now = new Date()
        const date = now.toISOString().slice(0, 10).replace(/-/g, '') // YYYYMMDD
        const time = now.getTime().toString().slice(-4) // Last 4 digits of timestamp
        const random = Math.random().toString(36).substring(2, 4).toUpperCase() // 2 random chars
        return `${SALE_NUMBER_PREFIX}-${date}-${time}${random}`
    }

    static async create(data: CreateSaleInput): Promise<ApiResponse<Sale>> {
        try {
            const prisma = getPrismaClient()
            const currentUser = AuthService.getCurrentUser()

            if (!currentUser) {
                return { success: false, error: 'User not authenticated' }
            }

            // Collect stock alert triggers inside transaction, fire after transaction commits
            const alertEvents: Array<{ productId: string; newQuantity: number; minStock: number }> = []

            const sale = await prisma.$transaction(async (tx) => {
                // 1. Verify customer if specified
                if (data.customerId) {
                    const customer = await tx.customer.findFirst({
                        where: { id: data.customerId, deletedAt: null },
                    })
                    if (!customer) {
                        throw new Error('Customer not found')
                    }
                }

                // 2. Pre-aggregate requested quantities by productId (guards multi-line items)
                const requestedMap = new Map<string, number>()
                for (const item of data.items) {
                    if (item.quantity <= 0 || !Number.isFinite(item.quantity)) {
                        throw new Error(`Invalid item quantity: ${item.quantity}`)
                    }
                    const current = requestedMap.get(item.productId) ?? 0
                    requestedMap.set(item.productId, current + item.quantity)
                }

                // 3. Feature 14: Overselling Guard - Validate stock availability BEFORE mutations
                const inventoryMap = new Map<string, any>()
                for (const [productId, requestedQty] of requestedMap.entries()) {
                    const inv = await tx.inventory.findFirst({
                        where: { productId, deletedAt: null },
                        include: { product: true },
                    })

                    const product = inv?.product || (await tx.product.findFirst({ where: { id: productId, deletedAt: null } }))
                    if (!product) {
                        throw new Error(`Product ${productId} not found`)
                    }

                    if (!inv || inv.quantity < requestedQty) {
                        throw new Error(
                            `Insufficient stock for product ${product.name || productId}. Available: ${inv?.quantity ?? 0}, Requested: ${requestedQty}`
                        )
                    }

                    inventoryMap.set(productId, inv)
                }

                // 4. Calculate line item totals and sale financial totals
                let subtotal = 0
                const saleItems = data.items.map((item) => {
                    const lineDiscount = Math.max(0, Math.round((item.discount ?? 0) * 100) / 100)
                    const rawLineTotal = (item.price * item.quantity) - lineDiscount
                    const itemTotal = Math.max(0, Math.round(rawLineTotal * 100) / 100)
                    subtotal += itemTotal
                    return {
                        id: randomUUID(),
                        productId: item.productId,
                        quantity: item.quantity,
                        price: item.price,
                        discount: lineDiscount,
                        total: itemTotal,
                    }
                })

                subtotal = Math.round(subtotal * 100) / 100
                const discount = Math.max(0, Math.round((data.discount ?? 0) * 100) / 100)

                let taxAmount = 0
                let total = 0

                if (data.taxInclusive) {
                    if (data.tax > 0) {
                        taxAmount = Math.max(0, Math.round((subtotal * (data.tax / (1 + data.tax))) * 100) / 100)
                    }
                    total = Math.max(0, Math.round((subtotal - discount) * 100) / 100)
                } else {
                    taxAmount = Math.max(0, Math.round((subtotal * data.tax) * 100) / 100)
                    total = Math.max(0, Math.round((subtotal + taxAmount - discount) * 100) / 100)
                }

                // 5. Create Sale header and SaleItems atomically within tx.sale.create
                const createdSale = await tx.sale.create({
                    data: {
                        saleNumber: this.generateSaleNumber(),
                        userId: currentUser.id,
                        customerId: data.customerId,
                        subtotal,
                        tax: taxAmount,
                        discount,
                        total,
                        paymentType: data.paymentType,
                        status: 'COMPLETED',
                        items: {
                            create: saleItems,
                        },
                    },
                    include: {
                        user: true,
                        customer: true,
                        items: {
                            include: { product: true },
                        },
                    },
                })

                // 6. Deduct inventory and synchronize InventoryBatch
                for (const [productId, requestedQty] of requestedMap.entries()) {
                    const inv = inventoryMap.get(productId)!
                    const newQuantity = inv.quantity - requestedQty

                    // Update parent inventory
                    await tx.inventory.update({
                        where: { id: inv.id },
                        data: { quantity: newQuantity },
                    })

                    // Synchronize InventoryBatch: Query active batches FIFO/FEFO
                    const activeBatches = await tx.inventoryBatch.findMany({
                        where: {
                            inventoryId: inv.id,
                            status: { in: ['GOOD', 'EXPIRING_SOON'] },
                            quantity: { gt: 0 },
                            deletedAt: null,
                        },
                        orderBy: [
                            { expiryDate: 'asc' },
                            { receivedAt: 'asc' },
                        ],
                    })

                    if (activeBatches.length > 0) {
                        let remainingToDeduct = requestedQty
                        for (const batch of activeBatches) {
                            if (remainingToDeduct <= 0) break
                            const deduct = Math.min(batch.quantity, remainingToDeduct)
                            const newBatchQty = batch.quantity - deduct
                            const newStatus = newBatchQty === 0 ? 'OUT_OF_STOCK' : batch.status

                            await tx.inventoryBatch.update({
                                where: { id: batch.id },
                                data: {
                                    quantity: newBatchQty,
                                    status: newStatus,
                                },
                            })
                            remainingToDeduct -= deduct
                        }
                    }

                    alertEvents.push({
                        productId,
                        newQuantity,
                        minStock: inv.minStock,
                    })
                }

                return createdSale
            })

            // 7. Decouple notifications: Fire NotificationService calls AFTER prisma.$transaction successfully resolves
            const { NotificationService } = await import('./notification.service')
            for (const alert of alertEvents) {
                try {
                    await NotificationService.resolveStockAlerts(alert.productId, alert.newQuantity, alert.minStock)
                    if (alert.newQuantity <= alert.minStock && alert.newQuantity > 0) {
                        await NotificationService.createLowStockAlert(alert.productId, alert.newQuantity, alert.minStock)
                    } else if (alert.newQuantity <= 0) {
                        await NotificationService.createOutOfStockAlert(alert.productId)
                    }
                } catch (notifErr) {
                    console.warn('Post-sale notification warning:', notifErr)
                }
            }

            // Feature 23: Discount usage tracking
            if (data.discountCode) {
                try {
                    await DiscountService.incrementUsage(data.discountCode)
                } catch (discErr) {
                    console.warn('Post-sale discount increment warning:', discErr)
                }
            }

            return { success: true, data: this.mapSale(sale) }
        } catch (error) {
            console.error('Create sale error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to create sale',
            }
        }
    }

    static async getAll(): Promise<ApiResponse<Sale[]>> {
        try {
            const prisma = getPrismaClient()
            const sales = await prisma.sale.findMany({
                include: {
                    user: true,
                    customer: true,
                    items: {
                        include: { product: true },
                    },
                },
                orderBy: { createdAt: 'desc' },
            })

            return { success: true, data: sales.map(this.mapSale) }
        } catch (error) {
            console.error('Get all sales error:', error)
            return { success: false, error: 'Failed to fetch sales' }
        }
    }

    static async getById(id: string): Promise<ApiResponse<Sale>> {
        try {
            const prisma = getPrismaClient()
            const sale = await prisma.sale.findUnique({
                where: { id },
                include: {
                    user: true,
                    customer: true,
                    items: {
                        include: { product: true },
                    },
                },
            })

            if (!sale) {
                return { success: false, error: 'Sale not found' }
            }

            return { success: true, data: this.mapSale(sale) }
        } catch (error) {
            console.error('Get sale by id error:', error)
            return { success: false, error: 'Failed to fetch sale' }
        }
    }

    static async void(id: string): Promise<ApiResponse<Sale>> {
        try {
            const prisma = getPrismaClient()
            const alertEvents: Array<{ productId: string; newQuantity: number; minStock: number }> = []

            const voidedSale = await prisma.$transaction(async (tx) => {
                const existingSale = await tx.sale.findUnique({
                    where: { id },
                    include: {
                        items: true,
                        returns: {
                            include: { items: true },
                        },
                    },
                })

                if (!existingSale) {
                    throw new Error('Sale not found')
                }

                if (existingSale.status === 'VOIDED') {
                    throw new Error('Sale already voided')
                }

                // 1. Calculate cumulative returned quantity per product across all prior non-rejected returns
                const returnedQtyMap = new Map<string, number>()
                if (existingSale.returns) {
                    for (const ret of existingSale.returns) {
                        if (ret.status === 'REJECTED') continue
                        for (const retItem of ret.items) {
                            const current = returnedQtyMap.get(retItem.productId) ?? 0
                            returnedQtyMap.set(retItem.productId, current + retItem.quantity)
                        }
                    }
                }

                // 2. Aggregate sold quantity per product
                const soldQtyMap = new Map<string, number>()
                for (const item of existingSale.items) {
                    const current = soldQtyMap.get(item.productId) ?? 0
                    soldQtyMap.set(item.productId, current + item.quantity)
                }

                // 3. Restore inventory ONLY for net items remaining (sold - returned)
                for (const [productId, soldQty] of soldQtyMap.entries()) {
                    const returnedQty = returnedQtyMap.get(productId) ?? 0
                    const netQtyToRestore = Math.max(0, soldQty - returnedQty)

                    if (netQtyToRestore > 0) {
                        const inventory = await tx.inventory.findUnique({
                            where: { productId },
                        })
                        if (inventory) {
                            const newQuantity = inventory.quantity + netQtyToRestore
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

                // 4. Update sale status to VOIDED
                const updatedSale = await tx.sale.update({
                    where: { id },
                    data: { status: 'VOIDED' },
                    include: {
                        user: true,
                        customer: true,
                        items: {
                            include: { product: true },
                        },
                    },
                })

                return updatedSale
            })

            // 5. Decouple post-void notifications
            if (alertEvents.length > 0) {
                const { NotificationService } = await import('./notification.service')
                for (const alert of alertEvents) {
                    try {
                        await NotificationService.resolveStockAlerts(alert.productId, alert.newQuantity, alert.minStock)
                    } catch (notifErr) {
                        console.warn('Post-void notification warning:', notifErr)
                    }
                }
            }

            return { success: true, data: this.mapSale(voidedSale) }
        } catch (error) {
            console.error('Void sale error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to void sale',
            }
        }
    }

    static async getByDateRange(startDate: string, endDate: string): Promise<ApiResponse<Sale[]>> {
        try {
            const prisma = getPrismaClient()
            const sales = await prisma.sale.findMany({
                where: {
                    createdAt: {
                        gte: new Date(startDate),
                        lte: new Date(endDate),
                    },
                    status: { not: 'VOIDED' },
                    deletedAt: null,
                },
                include: {
                    user: true,
                    customer: true,
                    items: {
                        include: { product: true },
                    },
                },
                orderBy: { createdAt: 'desc' },
            })

            return { success: true, data: sales.map(this.mapSale) }
        } catch (error) {
            console.error('Get sales by date range error:', error)
            return { success: false, error: 'Failed to fetch sales' }
        }
    }
}
