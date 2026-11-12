// Dashboard Service
import { getPrismaClient } from '../database'
import type { DashboardStats, Alert, Sale, Role, ApiResponse } from '../../shared/types'
import { EXPIRY_WARNING_DAYS } from '../../shared/constants'

export class DashboardService {
    static async getStats(): Promise<ApiResponse<DashboardStats>> {
        try {
            const prisma = getPrismaClient()

            // Get today's date range
            const today = new Date()
            today.setHours(0, 0, 0, 0)
            const tomorrow = new Date(today)
            tomorrow.setDate(tomorrow.getDate() + 1)

            // Total sales amount (Gross)
            const allSales = await prisma.sale.aggregate({
                _sum: { total: true },
                where: { status: { in: ['COMPLETED', 'PARTIALLY_RETURNED'] } },
            })

            // Total returns amount
            const allReturns = await prisma.return.aggregate({
                _sum: { total: true },
                where: { status: 'COMPLETED' },
            })

            // Today's sales (Gross)
            const todaySales = await prisma.sale.aggregate({
                _sum: { total: true },
                _count: { id: true },
                where: {
                    status: { in: ['COMPLETED', 'PARTIALLY_RETURNED'] },
                    createdAt: {
                        gte: today,
                        lt: tomorrow,
                    },
                },
            })

            // Today's returns
            const todayReturns = await prisma.return.aggregate({
                _sum: { total: true },
                where: {
                    status: 'COMPLETED',
                    createdAt: {
                        gte: today,
                        lt: tomorrow,
                    },
                },
            })

            // Total products
            const totalProducts = await prisma.product.count({
                where: { isActive: true },
            })

            // Low stock count
            const inventories = await prisma.inventory.findMany()
            const lowStockCount = inventories.filter((inv) => inv.quantity <= inv.minStock).length

            // Expiring soon count
            const futureDate = new Date()
            futureDate.setDate(futureDate.getDate() + EXPIRY_WARNING_DAYS)
            const expiringCount = await prisma.inventoryBatch.count({
                where: {
                    expiryDate: {
                        lte: futureDate,
                        gte: new Date(),
                    },
                    quantity: { gt: 0 },
                },
            })

            // Expired count
            const expiredCount = await prisma.inventoryBatch.count({
                where: {
                    expiryDate: { lt: new Date() },
                    quantity: { gt: 0 },
                },
            })

            // Total customers
            const totalCustomers = await prisma.customer.count({
                where: { isActive: true },
            })

            return {
                success: true,
                data: {
                    totalSales: (allSales._sum.total ?? 0) - (allReturns._sum.total ?? 0),
                    todaySales: (todaySales._sum.total ?? 0) - (todayReturns._sum.total ?? 0),
                    todaySalesCount: todaySales._count.id ?? 0,
                    totalProducts,
                    lowStockCount,
                    expiringCount,
                    expiredCount,
                    totalCustomers,
                },
            }
        } catch (error) {
            console.error('Get dashboard stats error:', error)
            return { success: false, error: 'Failed to fetch dashboard stats' }
        }
    }

    static async getRecentSales(limit: number = 10): Promise<ApiResponse<Sale[]>> {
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
                take: limit,
            })

            return {
                success: true,
                data: sales.map((sale) => ({
                    id: sale.id,
                    saleNumber: sale.saleNumber,
                    userId: sale.userId,
                    user: sale.user ? {
                        id: sale.user.id,
                        email: sale.user.email,
                        name: sale.user.name,
                        role: sale.user.role as Role,
                        isActive: sale.user.isActive,
                        createdAt: sale.user.createdAt.toISOString(),
                        updatedAt: sale.user.updatedAt.toISOString(),
                    } : undefined,
                    customerId: sale.customerId ?? undefined,
                    customer: sale.customer ? {
                        id: sale.customer.id,
                        name: sale.customer.name,
                        email: sale.customer.email ?? undefined,
                        phone: sale.customer.phone ?? undefined,
                        address: sale.customer.address ?? undefined,
                        notes: sale.customer.notes ?? undefined,
                        isActive: sale.customer.isActive,
                        createdAt: sale.customer.createdAt.toISOString(),
                        updatedAt: sale.customer.updatedAt.toISOString(),
                    } : undefined,
                    items: sale.items.map((item) => ({
                        id: item.id,
                        saleId: item.saleId,
                        productId: item.productId,
                        product: item.product ? {
                            id: item.product.id,
                            name: item.product.name,
                            sku: item.product.sku,
                        } : undefined,
                        quantity: item.quantity,
                        price: item.price,
                        discount: item.discount,
                        total: item.total,
                    })),
                    subtotal: sale.subtotal,
                    tax: sale.tax,
                    discount: sale.discount,
                    total: sale.total,
                    paymentType: sale.paymentType as Sale['paymentType'],
                    status: sale.status as Sale['status'],
                    createdAt: sale.createdAt.toISOString(),
                    updatedAt: sale.updatedAt.toISOString(),
                })),
            }
        } catch (error) {
            console.error('Get recent sales error:', error)
            return { success: false, error: 'Failed to fetch recent sales' }
        }
    }

    static async getAlerts(): Promise<ApiResponse<Alert[]>> {
        try {
            const prisma = getPrismaClient()
            const alerts: Alert[] = []

            // Check low stock
            const inventories = await prisma.inventory.findMany({
                include: { product: true },
            })
            const lowStockItems = inventories.filter((inv) => inv.quantity <= inv.minStock && inv.quantity > 0)
            if (lowStockItems.length > 0) {
                alerts.push({
                    type: 'LOW_STOCK',
                    title: 'Low Stock Alert',
                    message: `${lowStockItems.length} item(s) running low on stock`,
                    count: lowStockItems.length,
                })
            }

            // Check out of stock
            const outOfStock = inventories.filter((inv) => inv.quantity <= 0)
            if (outOfStock.length > 0) {
                alerts.push({
                    type: 'OUT_OF_STOCK',
                    title: 'Out of Stock',
                    message: `${outOfStock.length} item(s) are out of stock`,
                    count: outOfStock.length,
                })
            }

            // Check expiring
            const futureDate = new Date()
            futureDate.setDate(futureDate.getDate() + EXPIRY_WARNING_DAYS)
            const expiringBatches = await prisma.inventoryBatch.count({
                where: {
                    expiryDate: {
                        lte: futureDate,
                        gte: new Date(),
                    },
                    quantity: { gt: 0 },
                    status: { not: 'EXPIRED' },
                },
            })
            if (expiringBatches > 0) {
                alerts.push({
                    type: 'EXPIRING_SOON',
                    title: 'Expiring Soon',
                    message: `${expiringBatches} batch(es) expiring within ${EXPIRY_WARNING_DAYS} days`,
                    count: expiringBatches,
                })
            }

            // Check expired
            const expiredBatches = await prisma.inventoryBatch.count({
                where: {
                    expiryDate: { lt: new Date() },
                    quantity: { gt: 0 },
                },
            })
            if (expiredBatches > 0) {
                alerts.push({
                    type: 'EXPIRED',
                    title: 'Expired Items',
                    message: `${expiredBatches} batch(es) have expired`,
                    count: expiredBatches,
                })
            }

            // Check defective
            const defectiveBatches = await prisma.inventoryBatch.count({
                where: {
                    status: 'DEFECTIVE',
                    quantity: { gt: 0 },
                },
            })
            if (defectiveBatches > 0) {
                alerts.push({
                    type: 'DEFECTIVE',
                    title: 'Defective Items',
                    message: `${defectiveBatches} batch(es) marked as defective`,
                    count: defectiveBatches,
                })
            }

            return { success: true, data: alerts }
        } catch (error) {
            console.error('Get alerts error:', error)
            return { success: false, error: 'Failed to fetch alerts' }
        }
    }
}
