// Notification Service
import { getPrismaClient } from '../database'
import type { Notification, NotificationType, ApiResponse } from '../../shared/types'

export class NotificationService {
    private static onNotificationReceived: ((notification: Notification) => void) | null = null

    static setNotificationSender(sender: (notification: Notification) => void) {
        this.onNotificationReceived = sender
    }

    private static mapNotification(n: any): Notification {
        return {
            id: n.id,
            type: n.type as NotificationType,
            title: n.title,
            message: n.message,
            data: n.data,
            isRead: n.isRead,
            createdAt: n.createdAt.toISOString(),
        }
    }

    static async create(
        type: NotificationType,
        title: string,
        message: string,
        data?: Record<string, unknown>
    ): Promise<ApiResponse<Notification>> {
        try {
            const prisma = getPrismaClient()

            const notification = await prisma.notification.create({
                data: {
                    type,
                    title,
                    message,
                    data: data ? JSON.stringify(data) : null,
                },
            })

            const mapped = this.mapNotification(notification)
            if (this.onNotificationReceived) {
                this.onNotificationReceived(mapped)
            }

            return { success: true, data: mapped }
        } catch (error) {
            console.error('Create notification error:', error)
            return { success: false, error: 'Failed to create notification' }
        }
    }

    static async getAll(): Promise<ApiResponse<Notification[]>> {
        try {
            const prisma = getPrismaClient()
            const notifications = await prisma.notification.findMany({
                orderBy: { createdAt: 'desc' },
                take: 100,
            })

            return { success: true, data: notifications.map(this.mapNotification) }
        } catch (error) {
            console.error('Get all notifications error:', error)
            return { success: false, error: 'Failed to fetch notifications' }
        }
    }

    static async getUnread(): Promise<ApiResponse<Notification[]>> {
        try {
            const prisma = getPrismaClient()
            const notifications = await prisma.notification.findMany({
                where: { isRead: false },
                orderBy: { createdAt: 'desc' },
            })

            return { success: true, data: notifications.map(this.mapNotification) }
        } catch (error) {
            console.error('Get unread notifications error:', error)
            return { success: false, error: 'Failed to fetch notifications' }
        }
    }

    static async markAsRead(id: string): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()
            await prisma.notification.update({
                where: { id },
                data: { isRead: true },
            })

            return { success: true, data: true }
        } catch (error) {
            console.error('Mark as read error:', error)
            return { success: false, error: 'Failed to mark notification as read' }
        }
    }

    static async markAllAsRead(): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()
            await prisma.notification.updateMany({
                where: { isRead: false },
                data: { isRead: true },
            })

            return { success: true, data: true }
        } catch (error) {
            console.error('Mark all as read error:', error)
            return { success: false, error: 'Failed to mark all as read' }
        }
    }

    static async getUnreadCount(): Promise<ApiResponse<number>> {
        try {
            const prisma = getPrismaClient()
            const count = await prisma.notification.count({
                where: { isRead: false },
            })

            return { success: true, data: count }
        } catch (error) {
            console.error('Get unread count error:', error)
            return { success: false, error: 'Failed to get count' }
        }
    }

    static async deleteByProductId(productId: string): Promise<void> {
        try {
            const prisma = getPrismaClient()
            // Notifications store data as JSON string
            const notifications = await prisma.notification.findMany({
                where: {
                    data: {
                        contains: `"productId":"${productId}"`
                    }
                }
            })

            if (notifications.length > 0) {
                await prisma.notification.deleteMany({
                    where: {
                        id: { in: notifications.map(n => n.id) }
                    }
                })
                console.log(`Deleted ${notifications.length} notifications for product ${productId}`)
            }
        } catch (error) {
            console.error('Delete notifications by product error:', error)
        }
    }

    static async resolveStockAlerts(productId: string, currentStock: number, minStock: number): Promise<void> {
        try {
            const prisma = getPrismaClient()

            // Find existing stock alerts for this product
            const notifications = await prisma.notification.findMany({
                where: {
                    type: { in: ['LOW_STOCK', 'OUT_OF_STOCK'] },
                    data: {
                        contains: `"productId":"${productId}"`
                    }
                }
            })

            const toDelete: string[] = []

            if (currentStock > minStock) {
                // If stock is good, resolve all stock alerts
                toDelete.push(...notifications.map(n => n.id))
            } else if (currentStock > 0) {
                // If low stock but not out, resolve OUT_OF_STOCK alerts
                toDelete.push(...notifications.filter(n => n.type === 'OUT_OF_STOCK').map(n => n.id))
            } else {
                // If out of stock, resolve LOW_STOCK alerts (replaced by OUT_OF_STOCK)
                toDelete.push(...notifications.filter(n => n.type === 'LOW_STOCK').map(n => n.id))
            }

            if (toDelete.length > 0) {
                await prisma.notification.deleteMany({
                    where: { id: { in: toDelete } }
                })
                console.log(`Resolved ${toDelete.length} stock alerts for product ${productId}`)
            }
        } catch (error) {
            console.error('Resolve stock alerts error:', error)
        }
    }

    static async resolveDefectiveAlert(productId: string, batchNo: string): Promise<void> {
        try {
            const prisma = getPrismaClient()
            const notifications = await prisma.notification.findMany({
                where: {
                    type: 'DEFECTIVE',
                    data: {
                        contains: `"batchNo":"${batchNo}"`
                    }
                }
            })

            const toDelete: string[] = []
            for (const n of notifications) {
                if (n.data) {
                    try {
                        const data = JSON.parse(n.data)
                        if (data.productId === productId && data.batchNo === batchNo) {
                            toDelete.push(n.id)
                        }
                    } catch (e) { }
                }
            }

            if (toDelete.length > 0) {
                await prisma.notification.deleteMany({
                    where: { id: { in: toDelete } }
                })
                console.log(`Resolved ${toDelete.length} defective alerts for batch ${batchNo}`)
            }
        } catch (error) {
            console.error('Resolve defective alerts error:', error)
        }
    }

    static async cleanupOrphanedNotifications(): Promise<void> {
        try {
            const prisma = getPrismaClient()
            const notifications = await prisma.notification.findMany()
            const toDelete: string[] = []

            for (const n of notifications) {
                if (n.data) {
                    try {
                        const data = JSON.parse(n.data)
                        if (data.productId) {
                            const product = await prisma.product.findUnique({
                                where: { id: data.productId },
                                include: { inventory: true }
                            })

                            if (!product) {
                                toDelete.push(n.id)
                                continue
                            }

                            // Validate stock alerts
                            if (n.type === 'LOW_STOCK' || n.type === 'OUT_OF_STOCK') {
                                const inv = product.inventory
                                if (inv) {
                                    if (n.type === 'LOW_STOCK') {
                                        // Delete if stock is actually fine or if it's actually OUT of stock
                                        if (inv.quantity > inv.minStock || inv.quantity <= 0) {
                                            toDelete.push(n.id)
                                        }
                                    } else if (n.type === 'OUT_OF_STOCK') {
                                        // Delete if stock is actually available
                                        if (inv.quantity > 0) {
                                            toDelete.push(n.id)
                                        }
                                    }
                                }
                            }

                            // Validate defective alerts (if the product is deleted, it's already caught by the !product check)
                            // But maybe we check if any defective batches still exist?
                            if (n.type === 'DEFECTIVE') {
                                const prisma = getPrismaClient()
                                const data = JSON.parse(n.data!)
                                const batch = await prisma.inventoryBatch.findFirst({
                                    where: {
                                        inventory: { productId: data.productId },
                                        batchNo: data.batchNo,
                                        status: 'DEFECTIVE'
                                    }
                                })
                                if (!batch) {
                                    toDelete.push(n.id)
                                }
                            }
                        }
                    } catch (e) { }
                }

                // Aggressive cleanup for known problematic seeded strings if they don't have metadata
                const problematicNames = ['Milk 1L', 'Greek Yogurt', 'USB-C', 'Mouse']
                if (!n.data || !n.data.includes('productId')) {
                    if (problematicNames.some(name => n.message.includes(name) || n.title.includes(name))) {
                        toDelete.push(n.id)
                    }
                }
            }

            if (toDelete.length > 0) {
                await prisma.notification.deleteMany({
                    where: { id: { in: toDelete } }
                })
                console.log(`Cleaned up ${toDelete.length} orphaned or invalid notifications.`)
            }
        } catch (error) {
            console.error('Cleanup orphaned notifications error:', error)
        }
    }

    // Helper methods for creating specific notifications
    static async createLowStockAlert(productId: string, currentStock: number, minStock: number): Promise<void> {
        const prisma = getPrismaClient()

        // Deduplication: Check for existing unread low stock alert for this product
        const existing = await prisma.notification.findFirst({
            where: {
                type: 'LOW_STOCK',
                isRead: false,
                data: { contains: `"productId":"${productId}"` }
            }
        })
        if (existing) return

        const product = await prisma.product.findUnique({ where: { id: productId } })
        if (product) {
            await this.create(
                'LOW_STOCK',
                'Low Stock Alert',
                `${product.name} is running low. Current: ${currentStock}, Minimum: ${minStock}`,
                { productId }
            )
        }
    }

    static async createOutOfStockAlert(productId: string): Promise<void> {
        const prisma = getPrismaClient()

        // Deduplication: Check for existing unread out of stock alert for this product
        const existing = await prisma.notification.findFirst({
            where: {
                type: 'OUT_OF_STOCK',
                isRead: false,
                data: { contains: `"productId":"${productId}"` }
            }
        })
        if (existing) return

        const product = await prisma.product.findUnique({ where: { id: productId } })
        if (product) {
            await this.create(
                'OUT_OF_STOCK',
                'Out of Stock!',
                `${product.name} is out of stock!`,
                { productId }
            )
        }
    }

    static async createExpiringAlert(productName: string, batchNo: string, daysLeft: number): Promise<void> {
        const prisma = getPrismaClient()
        const existing = await prisma.notification.findFirst({
            where: {
                type: 'EXPIRING_SOON',
                isRead: false,
                data: { contains: `"batchNo":"${batchNo}"` }
            }
        })
        if (existing) return

        await this.create(
            'EXPIRING_SOON',
            'Expiring Soon',
            `${productName} (Batch: ${batchNo}) expires in ${daysLeft} days`,
            { productName, batchNo }
        )
    }

    static async createExpiredAlert(productName: string, batchNo: string): Promise<void> {
        const prisma = getPrismaClient()
        const existing = await prisma.notification.findFirst({
            where: {
                type: 'EXPIRED',
                isRead: false,
                data: { contains: `"batchNo":"${batchNo}"` }
            }
        })
        if (existing) return

        await this.create(
            'EXPIRED',
            'Item Expired',
            `${productName} (Batch: ${batchNo}) has expired!`,
            { productName, batchNo }
        )
    }

    static async createDefectiveAlert(productId: string, productName: string, batchNo: string, quantity: number): Promise<void> {
        const prisma = getPrismaClient()
        const existing = await prisma.notification.findFirst({
            where: {
                type: 'DEFECTIVE',
                isRead: false,
                data: { contains: `"batchNo":"${batchNo}"` }
            }
        })

        // If an unread alert for this batch already exists, don't create a new one
        if (existing) {
            const data = JSON.parse(existing.data!)
            if (data.productId === productId) return
        }

        await this.create(
            'DEFECTIVE',
            'Defective Items Reported',
            `${quantity} units of ${productName} (Batch: ${batchNo}) marked as defective`,
            { productId, productName, batchNo, quantity }
        )
    }

    static async createSubscriptionExpiryAlert(daysLeft: number): Promise<void> {
        const prisma = getPrismaClient()
        
        // Resolve older expiry alerts if any
        const existing = await prisma.notification.findMany({
            where: {
                type: 'SUBSCRIPTION_EXPIRY'
            }
        })
        
        if (existing.length > 0) {
            await prisma.notification.deleteMany({
                where: { id: { in: existing.map(n => n.id) } }
            })
        }

        if (daysLeft > 0) {
            await this.create(
                'SUBSCRIPTION_EXPIRY',
                'Subscription Expiring Soon',
                `Your subscription will expire in ${daysLeft} day${daysLeft > 1 ? 's' : ''}. Please renew to avoid service interruption.`
            )
        } else {
            await this.create(
                'SUBSCRIPTION_EXPIRY',
                'Subscription Expired',
                `Your subscription has expired. Please renew immediately to restore access.`
            )
        }
    }
}
