// IPC Channel definitions
export const IPC_CHANNELS = {
    // Auth
    AUTH_LOGIN: 'auth:login',
    AUTH_LOGOUT: 'auth:logout',
    AUTH_VERIFY: 'auth:verify',
    AUTH_GET_CURRENT_USER: 'auth:getCurrentUser',

    // Users
    USERS_CREATE: 'users:create',
    USERS_GET_ALL: 'users:getAll',
    USERS_GET_BY_ID: 'users:getById',
    USERS_UPDATE: 'users:update',
    USERS_DELETE: 'users:delete',

    // Products
    PRODUCTS_CREATE: 'products:create',
    PRODUCTS_GET_ALL: 'products:getAll',
    PRODUCTS_GET_BY_ID: 'products:getById',
    PRODUCTS_UPDATE: 'products:update',
    PRODUCTS_DELETE: 'products:delete',
    PRODUCTS_SEARCH: 'products:search',

    // Categories
    CATEGORIES_CREATE: 'categories:create',
    CATEGORIES_GET_ALL: 'categories:getAll',
    CATEGORIES_UPDATE: 'categories:update',
    CATEGORIES_DELETE: 'categories:delete',

    // Inventory
    INVENTORY_GET_STOCK: 'inventory:getStock',
    INVENTORY_UPDATE_STOCK: 'inventory:updateStock',
    INVENTORY_GET_LOW_STOCK: 'inventory:getLowStock',
    INVENTORY_GET_EXPIRING: 'inventory:getExpiring',
    INVENTORY_GET_DEFECTIVE: 'inventory:getDefective',
    INVENTORY_GET_ALL_WITH_DETAILS: 'inventory:getAllWithDetails',
    INVENTORY_UPDATE_BATCH: 'inventory:updateBatch',
    INVENTORY_DELETE_BATCH: 'inventory:deleteBatch',
    INVENTORY_PROCESS_BATCH_DEFECT: 'inventory:processBatchDefect',

    // Sales
    SALES_CREATE: 'sales:create',
    SALES_GET_ALL: 'sales:getAll',
    SALES_GET_BY_ID: 'sales:getById',
    SALES_VOID: 'sales:void',
    SALES_GET_BY_DATE_RANGE: 'sales:getByDateRange',

    // Customers
    CUSTOMERS_CREATE: 'customers:create',
    CUSTOMERS_GET_ALL: 'customers:getAll',
    CUSTOMERS_GET_BY_ID: 'customers:getById',
    CUSTOMERS_UPDATE: 'customers:update',
    CUSTOMERS_DELETE: 'customers:delete',
    CUSTOMERS_SEARCH: 'customers:search',

    // Suppliers
    SUPPLIERS_CREATE: 'suppliers:create',
    SUPPLIERS_GET_ALL: 'suppliers:getAll',
    SUPPLIERS_GET_BY_ID: 'suppliers:getById',
    SUPPLIERS_UPDATE: 'suppliers:update',
    SUPPLIERS_DELETE: 'suppliers:delete',

    // Notifications
    NOTIFICATIONS_GET_ALL: 'notifications:getAll',
    NOTIFICATIONS_GET_UNREAD: 'notifications:getUnread',
    NOTIFICATIONS_MARK_AS_READ: 'notifications:markAsRead',
    NOTIFICATIONS_MARK_ALL_AS_READ: 'notifications:markAllAsRead',
    NOTIFICATIONS_GET_UNREAD_COUNT: 'notifications:getUnreadCount',

    // Dashboard
    DASHBOARD_GET_STATS: 'dashboard:getStats',
    DASHBOARD_GET_RECENT_SALES: 'dashboard:getRecentSales',
    DASHBOARD_GET_ALERTS: 'dashboard:getAlerts',

    // Print
    PRINT_RECEIPT: 'print:receipt',

    // Returns
    RETURNS_CREATE: 'returns:create',
    RETURNS_GET_ALL: 'returns:getAll',
    RETURNS_GET_BY_SALE: 'returns:getBySale',
    RETURNS_GET_PENDING_REVIEWS: 'returns:getPendingReviews',
    RETURNS_APPROVE_ITEM: 'returns:approveItem',
    RETURNS_REJECT_ITEM: 'returns:rejectItem',
    RETURNS_GET_APPROVED_ITEMS: 'returns:getApprovedItems',

    // Supplier Returns
    SUPPLIER_RETURNS_CREATE: 'supplierReturns:create',
    SUPPLIER_RETURNS_GET_ALL: 'supplierReturns:getAll',
    SUPPLIER_RETURNS_GET_BY_SUPPLIER: 'supplierReturns:getBySupplier',
} as const

export type IPCChannel = typeof IPC_CHANNELS[keyof typeof IPC_CHANNELS]
