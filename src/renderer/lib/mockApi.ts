
import type { ElectronAPI, User, Role, Product, Inventory, Sale, Customer, Supplier, Notification, Category, SaleItem, InventoryBatch } from '../../shared/types/api'

// ========================================
// MOCK DATA FOR VERCEL DEMO
// ========================================

const MOCK_USER: User = {
    id: 'demo-user',
    email: 'demo@pos.local',
    name: 'Demo User',
    role: 'SHOP_OWNER' as Role,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
}

const MOCK_CATEGORIES: Category[] = [
    { id: 'cat-1', name: 'Beverages', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'cat-2', name: 'Snacks', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'cat-3', name: 'Dairy', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'cat-4', name: 'Bakery', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'cat-5', name: 'Household', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
]

const MOCK_SUPPLIERS: Supplier[] = [
    { id: 'sup-1', name: 'Fresh Foods Ltd', company: 'Fresh Foods Ltd', contactName: 'John Smith', email: 'john@freshfoods.com', phone: '+1234567890', address: '123 Main St', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'sup-2', name: 'Dairy Direct', company: 'Dairy Direct Inc', contactName: 'Jane Doe', email: 'jane@dairydirect.com', phone: '+0987654321', address: '456 Oak Ave', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'sup-3', name: 'Snack World', company: 'Snack World Corp', contactName: 'Bob Wilson', email: 'bob@snackworld.com', phone: '+1122334455', address: '789 Pine Rd', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
]

const MOCK_PRODUCTS: Product[] = [
    { id: 'prod-1', sku: 'BEV001', name: 'Coca Cola 500ml', description: 'Classic cola drink', price: 2.50, cost: 1.50, categoryId: 'cat-1', sellType: 'PACKAGED', unitOfMeasure: 'pcs', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'prod-2', sku: 'BEV002', name: 'Pepsi 500ml', description: 'Refreshing cola', price: 2.50, cost: 1.45, categoryId: 'cat-1', sellType: 'PACKAGED', unitOfMeasure: 'pcs', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'prod-3', sku: 'BEV003', name: 'Orange Juice 1L', description: 'Fresh squeezed OJ', price: 4.99, cost: 3.20, categoryId: 'cat-1', sellType: 'PACKAGED', unitOfMeasure: 'pcs', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'prod-4', sku: 'SNK001', name: 'Potato Chips Classic', description: 'Crispy potato chips', price: 3.99, cost: 2.50, categoryId: 'cat-2', sellType: 'PACKAGED', unitOfMeasure: 'pcs', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'prod-5', sku: 'SNK002', name: 'Chocolate Bar', description: 'Milk chocolate', price: 1.99, cost: 1.00, categoryId: 'cat-2', sellType: 'PACKAGED', unitOfMeasure: 'pcs', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'prod-6', sku: 'DRY001', name: 'Fresh Milk 1L', description: 'Whole milk', price: 3.49, cost: 2.20, categoryId: 'cat-3', sellType: 'PACKAGED', unitOfMeasure: 'pcs', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'prod-7', sku: 'DRY002', name: 'Greek Yogurt', description: 'Plain greek yogurt', price: 5.99, cost: 3.80, categoryId: 'cat-3', sellType: 'PACKAGED', unitOfMeasure: 'pcs', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'prod-8', sku: 'BKY001', name: 'White Bread Loaf', description: 'Sliced white bread', price: 2.99, cost: 1.80, categoryId: 'cat-4', sellType: 'PACKAGED', unitOfMeasure: 'pcs', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'prod-9', sku: 'BKY002', name: 'Croissant', description: 'Butter croissant', price: 2.49, cost: 1.20, categoryId: 'cat-4', sellType: 'PACKAGED', unitOfMeasure: 'pcs', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'prod-10', sku: 'HSE001', name: 'Paper Towels', description: '6-pack paper towels', price: 8.99, cost: 5.50, categoryId: 'cat-5', sellType: 'PACKAGED', unitOfMeasure: 'pcs', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
]

const MOCK_CUSTOMERS: Customer[] = [
    { id: 'cust-1', name: 'Alice Johnson', email: 'alice@email.com', phone: '+1111111111', address: '100 First St', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'cust-2', name: 'Bob Brown', email: 'bob@email.com', phone: '+2222222222', address: '200 Second St', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'cust-3', name: 'Carol White', email: 'carol@email.com', phone: '+3333333333', address: '300 Third St', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'cust-4', name: 'David Lee', email: 'david@email.com', phone: '+4444444444', address: '400 Fourth St', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    { id: 'cust-5', name: 'Eva Martinez', email: 'eva@email.com', phone: '+5555555555', address: '500 Fifth St', isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
]

const generateInventory = (): Inventory[] => {
    return MOCK_PRODUCTS.map((product, index) => ({
        id: `inv-${index + 1}`,
        productId: product.id,
        product: product,
        quantity: Math.floor(Math.random() * 100) + 10,
        minStock: 10,
        location: `Aisle ${Math.floor(index / 3) + 1}`,
        batches: [{
            id: `batch-${index + 1}`,
            inventoryId: `inv-${index + 1}`,
            batchNo: `B${String(index + 1).padStart(4, '0')}`,
            quantity: Math.floor(Math.random() * 50) + 10,
            expiryDate: new Date(Date.now() + (Math.random() * 90 + 30) * 24 * 60 * 60 * 1000).toISOString(),
            status: 'GOOD' as const,
            receivedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        }],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    }))
}

const generateSales = (): Sale[] => {
    const sales: Sale[] = []
    const today = new Date()

    for (let i = 0; i < 15; i++) {
        const saleDate = new Date(today)
        saleDate.setDate(today.getDate() - Math.floor(Math.random() * 7))

        const itemCount = Math.floor(Math.random() * 3) + 1
        const items: SaleItem[] = []
        let subtotal = 0

        for (let j = 0; j < itemCount; j++) {
            const product = MOCK_PRODUCTS[Math.floor(Math.random() * MOCK_PRODUCTS.length)]
            const qty = Math.floor(Math.random() * 3) + 1
            const itemTotal = product.price * qty
            subtotal += itemTotal

            items.push({
                id: `sale-item-${i}-${j}`,
                saleId: `sale-${i + 1}`,
                productId: product.id,
                product: { id: product.id, name: product.name, sku: product.sku },
                quantity: qty,
                price: product.price,
                discount: 0,
                total: itemTotal,
            })
        }

        const tax = subtotal * 0.1
        const total = subtotal + tax

        sales.push({
            id: `sale-${i + 1}`,
            saleNumber: `S${String(i + 1).padStart(6, '0')}`,
            userId: MOCK_USER.id,
            user: MOCK_USER,
            customerId: MOCK_CUSTOMERS[Math.floor(Math.random() * MOCK_CUSTOMERS.length)]?.id,
            items,
            subtotal,
            tax,
            discount: 0,
            total,
            paymentType: ['CASH', 'CARD', 'MOBILE'][Math.floor(Math.random() * 3)] as 'CASH' | 'CARD' | 'MOBILE',
            status: 'COMPLETED',
            createdAt: saleDate.toISOString(),
            updatedAt: saleDate.toISOString(),
        })
    }

    return sales
}

const MOCK_INVENTORY = generateInventory()
const MOCK_SALES = generateSales()

// Calculate totals for dashboard
const todayStart = new Date()
todayStart.setHours(0, 0, 0, 0)
const todaySales = MOCK_SALES.filter(s => new Date(s.createdAt) >= todayStart)

// Mock Implementation
export const mockApi: ElectronAPI = {
    auth: {
        login: async (email, password) => {
            console.log('MOCK API: Login', email, password)
            return { success: true, token: 'mock-token', user: MOCK_USER }
        },
        logout: async () => ({ success: true }),
        verify: async (token) => {
            console.log('MOCK API: Verify', token)
            return { success: true, user: MOCK_USER, token }
        },
        getCurrentUser: async () => ({ success: true, data: MOCK_USER }),
        checkSetupRequired: async () => ({ required: false })
    },
    users: {
        create: async () => ({ success: true, data: MOCK_USER }),
        getAll: async () => ({ success: true, data: [MOCK_USER] }),
        getById: async () => ({ success: true, data: MOCK_USER }),
        update: async () => ({ success: true, data: MOCK_USER }),
        delete: async () => ({ success: true, data: true })
    },
    products: {
        create: async () => ({ success: true }),
        getAll: async () => ({ success: true, data: MOCK_PRODUCTS }),
        getById: async (id) => ({ success: true, data: MOCK_PRODUCTS.find(p => p.id === id) }),
        update: async () => ({ success: true }),
        delete: async () => ({ success: true }),
        search: async (query) => ({
            success: true,
            data: MOCK_PRODUCTS.filter(p =>
                p.name.toLowerCase().includes(query.toLowerCase()) ||
                p.sku.toLowerCase().includes(query.toLowerCase())
            )
        })
    },
    categories: {
        create: async () => ({ success: true }),
        getAll: async () => ({ success: true, data: MOCK_CATEGORIES }),
        update: async () => ({ success: true }),
        delete: async () => ({ success: true })
    },
    inventory: {
        getStock: async (productId) => ({
            success: true,
            data: MOCK_INVENTORY.find(i => i.productId === productId)
        }),
        updateStock: async () => ({ success: true }),
        getLowStock: async () => ({
            success: true,
            data: MOCK_INVENTORY.filter(i => i.quantity <= i.minStock)
        }),
        getExpiring: async () => ({ success: true, data: [] }),
        getDefective: async () => ({ success: true, data: [] }),
        getAllWithDetails: async () => ({ success: true, data: MOCK_INVENTORY }),
        updateBatch: async () => ({ success: true }),
        deleteBatch: async () => ({ success: true }),
        processBatchDefect: async () => ({ success: true, data: true })
    },
    sales: {
        create: async () => ({ success: true }),
        getAll: async () => ({ success: true, data: MOCK_SALES }),
        getById: async (id) => ({ success: true, data: MOCK_SALES.find(s => s.id === id) }),
        void: async () => ({ success: true }),
        getByDateRange: async () => ({ success: true, data: MOCK_SALES })
    },
    customers: {
        create: async () => ({ success: true }),
        getAll: async () => ({ success: true, data: MOCK_CUSTOMERS }),
        getById: async (id) => ({ success: true, data: MOCK_CUSTOMERS.find(c => c.id === id) }),
        update: async () => ({ success: true }),
        delete: async () => ({ success: true }),
        search: async (query) => ({
            success: true,
            data: MOCK_CUSTOMERS.filter(c =>
                c.name.toLowerCase().includes(query.toLowerCase())
            )
        })
    },
    suppliers: {
        create: async () => ({ success: true }),
        getAll: async () => ({ success: true, data: MOCK_SUPPLIERS }),
        getById: async (id) => ({ success: true, data: MOCK_SUPPLIERS.find(s => s.id === id) }),
        update: async () => ({ success: true }),
        delete: async () => ({ success: true })
    },
    notifications: {
        getAll: async () => ({ success: true, data: [] }),
        getUnread: async () => ({ success: true, data: [] }),
        markAsRead: async () => ({ success: true }),
        markAllAsRead: async () => ({ success: true }),
        getUnreadCount: async () => ({ success: true, data: 0 }),
        onReceived: () => () => { }
    },
    dashboard: {
        getStats: async () => ({
            success: true, data: {
                totalSales: MOCK_SALES.reduce((sum, s) => sum + s.total, 0),
                todaySales: todaySales.reduce((sum, s) => sum + s.total, 0),
                todaySalesCount: todaySales.length,
                totalProducts: MOCK_PRODUCTS.length,
                lowStockCount: MOCK_INVENTORY.filter(i => i.quantity <= i.minStock).length,
                expiringCount: 2,
                expiredCount: 0,
                totalCustomers: MOCK_CUSTOMERS.length
            }
        }),
        getRecentSales: async (limit) => ({ success: true, data: MOCK_SALES.slice(0, limit) }),
        getAlerts: async () => ({ success: true, data: [] })
    },
    print: {
        receipt: async () => ({ success: true, data: true })
    },
    returns: {
        create: async () => ({ success: true }),
        getAll: async () => ({ success: true, data: [] }),
        getBySale: async () => ({ success: true, data: [] }),
        getPendingReviews: async () => ({ success: true, data: [] }),
        approveItem: async () => ({ success: true }),
        rejectItem: async () => ({ success: true }),
        getApprovedItems: async () => ({ success: true, data: [] })
    },
    supplierReturns: {
        create: async () => ({ success: true }),
        getAll: async () => ({ success: true, data: [] }),
        getBySupplier: async () => ({ success: true, data: [] })
    },
    discounts: {
        create: async () => ({ success: true }),
        getAll: async () => ({ success: true, data: [] }),
        validate: async () => ({ valid: false, error: 'Discounts not available in demo mode' }),
        delete: async () => ({ success: true, data: true })
    },
    purchaseOrders: {
        create: async () => ({ success: true }),
        getAll: async () => ({ success: true, data: [] }),
        getById: async () => ({ success: true }),
        updateStatus: async () => ({ success: true }),
        receiveItems: async () => ({ success: true }),
        delete: async () => ({ success: true, data: true })
    },
    sync: {
        getStatus: async () => ({
            status: 'idle' as const,
            lastSyncAt: null,
            pendingChanges: 0,
            isOnline: true,
            syncInProgress: false,
            pendingCount: 0
        }),
        triggerSync: async () => ({
            success: true,
            syncedAt: new Date().toISOString(),
            pushedCount: 0,
            pulledCount: 0,
            errors: [],
            duration: 0
        }),
        onStatusChange: () => () => { }
    },
    license: {
        activate: async (email, password) => {
            if (email !== 'demo@pos.local' || password !== 'demo123') {
                return { success: false, error: 'Invalid mock email or password' }
            }
            return { success: true, status: { isActive: true, tier: 'PRO', cycle: 'MONTHLY', expiresAt: null, email: 'demo@pos.local' } }
        },
        getStatus: async () => ({ isActive: true, tier: 'PRO', cycle: 'MONTHLY', expiresAt: null, email: 'demo@pos.local' }),
        deactivate: async () => {},
        getUsageSummary: async () => ({
            products: { current: 10, limit: 500 },
            users: { current: 2, limit: 5 },
            customers: { current: 5, limit: 500 },
            suppliers: { current: 3, limit: 50 },
            tier: 'PRO',
            isActive: true
        }),
    },
    updater: {
        checkForUpdates: async () => {},
        installUpdate: () => {},
        onUpdateAvailable: () => () => {},
        onUpdateDownloaded: () => () => {},
        onDownloadProgress: () => () => {},
        onError: () => () => {}
    }
}
