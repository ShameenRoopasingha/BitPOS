// Real-time event channels for push notifications
export const REALTIME_EVENTS = {
    // Notification events
    NOTIFICATION_NEW: 'realtime:notification:new',
    NOTIFICATION_COUNT_UPDATE: 'realtime:notification:count',

    // Inventory events
    INVENTORY_LOW_STOCK: 'realtime:inventory:lowStock',
    INVENTORY_OUT_OF_STOCK: 'realtime:inventory:outOfStock',
    INVENTORY_EXPIRING: 'realtime:inventory:expiring',
    INVENTORY_EXPIRED: 'realtime:inventory:expired',
    INVENTORY_UPDATE: 'realtime:inventory:update',

    // Sale events
    SALE_CREATED: 'realtime:sale:created',
    SALE_VOIDED: 'realtime:sale:voided',

    // Data refresh events
    PRODUCTS_UPDATED: 'realtime:products:updated',
    CUSTOMERS_UPDATED: 'realtime:customers:updated',
    SUPPLIERS_UPDATED: 'realtime:suppliers:updated',
} as const

export type RealtimeEvent = typeof REALTIME_EVENTS[keyof typeof REALTIME_EVENTS]
