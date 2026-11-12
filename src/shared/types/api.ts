// Shared Types for Electron API

// User Types
export type Role = 'SHOP_OWNER' | 'SALES_ADMIN' | 'CASHIER' | 'SELLER'

export interface User {
    id: string
    email: string
    name: string
    role: Role
    isActive: boolean
    createdAt: string
    updatedAt: string
}

export interface CreateUserInput {
    email: string
    password: string
    name: string
    role: Role
}

export interface UpdateUserInput {
    email?: string
    password?: string
    name?: string
    role?: Role
    isActive?: boolean
}

// Product Types
export type SellType = 'PACKAGED' | 'LOOSE'
export type UnitOfMeasure = 'pcs' | 'kg' | 'g' | 'L' | 'mL'
export interface Product {
    id: string
    sku: string
    barcode?: string  // For barcode scanner
    name: string
    description?: string
    price: number
    cost: number
    categoryId: string
    category?: Category
    supplierId?: string
    supplier?: Supplier
    sellType: SellType
    unitOfMeasure: UnitOfMeasure
    isActive: boolean
    inventory?: Inventory
    createdAt: string
    updatedAt: string
}

export interface CreateProductInput {
    sku: string
    barcode?: string | null
    name: string
    description?: string | null
    price: number
    cost: number
    categoryId: string
    supplierId?: string | null
    sellType?: SellType
    unitOfMeasure?: UnitOfMeasure | string
    initialStock?: number
    minStock?: number
}

export interface UpdateProductInput {
    sku?: string
    barcode?: string | null
    name?: string
    description?: string | null
    price?: number
    cost?: number
    categoryId?: string
    supplierId?: string | null
    sellType?: SellType
    unitOfMeasure?: UnitOfMeasure | string
    isActive?: boolean
}

// Category Types
export interface Category {
    id: string
    name: string
    createdAt: string
    updatedAt: string
}

export interface CreateCategoryInput {
    name: string
}

// Inventory Types
export type BatchStatus = 'GOOD' | 'EXPIRING_SOON' | 'EXPIRED' | 'DEFECTIVE' | 'OUT_OF_STOCK'

export interface Inventory {
    id: string
    productId: string
    product?: Product
    quantity: number
    minStock: number
    location?: string
    batches?: InventoryBatch[]
    createdAt: string
    updatedAt: string
}

export interface InventoryBatch {
    id: string
    inventoryId: string
    batchNo: string
    quantity: number
    expiryDate?: string
    status: BatchStatus
    receivedAt: string
    createdAt: string
    updatedAt: string
}

export interface UpdateStockInput {
    quantity: number
    batchNo?: string
    expiryDate?: string
    status?: BatchStatus
}

// Sale Types
export type PaymentType = 'CASH' | 'CARD' | 'MOBILE'
export type SaleStatus = 'COMPLETED' | 'VOIDED' | 'PENDING' | 'PARTIALLY_RETURNED'

export interface Sale {
    id: string
    saleNumber: string
    userId: string
    user?: User
    customerId?: string
    customer?: Customer
    items: SaleItem[]
    subtotal: number
    tax: number
    discount: number
    total: number
    paymentType: PaymentType
    status: SaleStatus
    createdAt: string
    updatedAt: string
}

export interface SaleItem {
    id: string
    saleId: string
    productId: string
    product?: Partial<Product> & { id: string; name: string; sku: string }
    quantity: number
    price: number
    discount: number
    total: number
}

export interface CreateSaleInput {
    customerId?: string | null
    items: {
        productId: string
        quantity: number
        price: number
        discount?: number
    }[]
    tax: number
    taxInclusive?: boolean
    discount?: number
    discountCode?: string | null
    paymentType: PaymentType
}

// Return Types
export interface Return {
    id: string
    returnNumber: string
    saleId: string
    sale?: Sale
    userId: string
    reason?: string
    items: ReturnItem[]
    subtotal: number
    tax: number
    total: number
    status: 'COMPLETED' | 'PENDING'
    createdAt: string
    updatedAt: string
}

export interface ReturnItem {
    id: string
    returnId: string
    productId: string
    product?: Partial<Product> & { id: string; name: string; sku: string }
    quantity: number
    price: number
    total: number
    reviewStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'NOT_APPLICABLE'
    reviewedAt?: string
    reviewNotes?: string
}

export interface CreateReturnInput {
    saleId: string
    reason?: string | null
    items: {
        productId: string
        quantity: number
        price: number
    }[]
    tax: number
}

// Supplier Return Types
export interface SupplierReturn {
    id: string
    returnNumber: string
    supplierId: string
    supplier?: Supplier
    userId: string
    reason: string
    creditNoteNo?: string
    items: SupplierReturnItem[]
    subtotal: number
    total: number
    status: 'COMPLETED' | 'PENDING' | 'CREDITED'
    createdAt: string
    updatedAt: string
}

export interface SupplierReturnItem {
    id: string
    supplierReturnId: string
    productId: string
    product?: Partial<Product> & { id: string; name: string; sku: string }
    quantity: number
    cost: number
    total: number
    batchNo?: string
    expiryDate?: string
}

export interface CreateSupplierReturnInput {
    supplierId: string
    reason: string
    creditNoteNo?: string | null
    items: {
        productId: string
        quantity: number
        cost: number
        batchNo?: string | null
        expiryDate?: string | null
    }[]
}

// Customer Types
export interface Customer {
    id: string
    name: string
    email?: string
    phone?: string
    address?: string
    notes?: string
    nid?: string
    isActive: boolean
    createdAt: string
    updatedAt: string
}

export interface CreateCustomerInput {
    name: string
    email?: string | null
    phone?: string | null
    address?: string | null
    notes?: string | null
    nid?: string | null
    isActive?: boolean
}

export interface UpdateCustomerInput {
    name?: string
    email?: string | null
    phone?: string | null
    address?: string | null
    notes?: string | null
    nid?: string | null
    isActive?: boolean
}

// Supplier Types
export interface Supplier {
    id: string
    name: string
    company?: string
    contactName?: string
    email?: string
    phone?: string
    address?: string
    notes?: string
    isActive: boolean
    createdAt: string
    updatedAt: string
}

export interface CreateSupplierInput {
    name: string
    company?: string | null
    contactName?: string | null
    email?: string | null
    phone?: string | null
    address?: string | null
    notes?: string | null
}

export interface UpdateSupplierInput {
    name?: string
    company?: string | null
    contactName?: string | null
    email?: string | null
    phone?: string | null
    address?: string | null
    notes?: string | null
    isActive?: boolean
}

// Notification Types
export type NotificationType = 'LOW_STOCK' | 'OUT_OF_STOCK' | 'EXPIRING_SOON' | 'EXPIRED' | 'DEFECTIVE' | 'SUBSCRIPTION_EXPIRY'

export interface Notification {
    id: string
    type: NotificationType
    title: string
    message: string
    data?: string
    isRead: boolean
    createdAt: string
}

// Dashboard Types
export interface DashboardStats {
    totalSales: number
    todaySales: number
    todaySalesCount: number
    totalProducts: number
    lowStockCount: number
    expiringCount: number
    expiredCount: number
    totalCustomers: number
}

export interface Alert {
    type: NotificationType
    title: string
    message: string
    count: number
}

// Auth Types
export interface AuthResponse {
    success: boolean
    token?: string
    user?: User
    error?: string
}

// ============================================
// DISCOUNT TYPES
// ============================================

export type DiscountType = 'PERCENTAGE' | 'FIXED'

export interface Discount {
    id: string
    code: string
    name: string
    type: DiscountType
    value: number
    minPurchase?: number
    maxDiscount?: number
    startDate?: string
    endDate?: string
    isActive: boolean
    usageLimit?: number
    usageCount: number
    createdAt: string
    updatedAt: string
}

export interface CreateDiscountInput {
    code: string
    name: string
    type: DiscountType
    value: number
    minPurchase?: number | null
    maxDiscount?: number | null
    startDate?: string | null
    endDate?: string | null
    usageLimit?: number | null
}

export interface ValidateDiscountResult {
    valid: boolean
    error?: string
    discount?: Discount
    discountAmount?: number
}

// ============================================
// PURCHASE ORDER TYPES
// ============================================

export type POStatus = 'DRAFT' | 'ORDERED' | 'RECEIVED' | 'CANCELLED'

export interface PurchaseOrder {
    id: string
    poNumber: string
    supplierId: string
    supplier?: Supplier
    items: PurchaseOrderItem[]
    subtotal: number
    tax: number
    total: number
    status: POStatus
    notes?: string
    orderedAt?: string
    receivedAt?: string
    createdAt: string
    updatedAt: string
}

export interface PurchaseOrderItem {
    id: string
    purchaseOrderId: string
    productId: string
    product?: Product
    quantity: number
    unitCost: number
    receivedQty: number
    total: number
}

export interface CreatePurchaseOrderInput {
    supplierId: string
    items: Array<{
        productId: string
        quantity: number
        unitCost: number
    }>
    tax?: number
    notes?: string | null
}

// ============================================
// PAYMENT METHOD TYPE
// ============================================

export type PaymentMethod = 'CASH' | 'CARD' | 'MOBILE' | 'OTHER'

// API Response Types
export interface ApiResponse<T> {
    success: boolean
    data?: T
    error?: string
}

// Sync Types
export interface SyncStatusInfo {
    isOnline: boolean
    lastSyncAt: Date | null
    syncInProgress: boolean
    pendingCount: number
}

export interface SyncResult {
    success: boolean
    pushedCount: number
    pulledCount: number
    errors: string[]
    duration: number
}

// License Types
export type LicenseTier = 'STARTER' | 'PRO' | 'ENTERPRISE' | 'NONE'
export type BillingCycle = 'MONTHLY' | 'ANNUALLY' | null

export interface LicenseStatus {
    isActive: boolean
    tier: LicenseTier
    cycle?: BillingCycle
    expiresAt: string | null
    email?: string | null
    limits?: any // TierLimits imported locally or just any
    serverTime?: string | null
}

// Electron API Interface
export interface ElectronAPI {
    auth: {
        login: (email: string, password: string) => Promise<AuthResponse>
        logout: () => Promise<{ success: boolean }>
        verify: (token: string) => Promise<AuthResponse>
        getCurrentUser: () => Promise<ApiResponse<User>>
        checkSetupRequired: () => Promise<{ required: boolean }>
    }
    users: {
        create: (data: CreateUserInput) => Promise<ApiResponse<User>>
        getAll: () => Promise<ApiResponse<User[]>>
        getById: (id: string) => Promise<ApiResponse<User>>
        update: (id: string, data: UpdateUserInput) => Promise<ApiResponse<User>>
        delete: (id: string) => Promise<ApiResponse<boolean>>
    }
    products: {
        create: (data: CreateProductInput) => Promise<ApiResponse<Product>>
        getAll: () => Promise<ApiResponse<Product[]>>
        getById: (id: string) => Promise<ApiResponse<Product>>
        update: (id: string, data: UpdateProductInput) => Promise<ApiResponse<Product>>
        delete: (id: string) => Promise<ApiResponse<boolean>>
        search: (query: string) => Promise<ApiResponse<Product[]>>
    }
    categories: {
        create: (data: CreateCategoryInput) => Promise<ApiResponse<Category>>
        getAll: () => Promise<ApiResponse<Category[]>>
        update: (id: string, data: Partial<CreateCategoryInput>) => Promise<ApiResponse<Category>>
        delete: (id: string) => Promise<ApiResponse<boolean>>
    }
    inventory: {
        getStock: (productId: string) => Promise<ApiResponse<Inventory>>
        updateStock: (productId: string, quantity: number, batchData?: UpdateStockInput) => Promise<ApiResponse<Inventory>>
        getLowStock: () => Promise<ApiResponse<Inventory[]>>
        getExpiring: (days: number) => Promise<ApiResponse<InventoryBatch[]>>
        getDefective: () => Promise<ApiResponse<InventoryBatch[]>>
        getAllWithDetails: () => Promise<ApiResponse<Inventory[]>>
        updateBatch: (batchId: string, data: Partial<InventoryBatch>) => Promise<ApiResponse<InventoryBatch>>
        deleteBatch: (batchId: string) => Promise<ApiResponse<boolean>>
        processBatchDefect: (batchId: string, action: 'DUMP' | 'RETURN', quantity: number, reason: string) => Promise<ApiResponse<boolean>>
    }
    sales: {
        create: (data: CreateSaleInput) => Promise<ApiResponse<Sale>>
        getAll: () => Promise<ApiResponse<Sale[]>>
        getById: (id: string) => Promise<ApiResponse<Sale>>
        void: (id: string) => Promise<ApiResponse<Sale>>
        getByDateRange: (startDate: string, endDate: string) => Promise<ApiResponse<Sale[]>>
    }
    customers: {
        create: (data: CreateCustomerInput) => Promise<ApiResponse<Customer>>
        getAll: () => Promise<ApiResponse<Customer[]>>
        getById: (id: string) => Promise<ApiResponse<Customer>>
        update: (id: string, data: UpdateCustomerInput) => Promise<ApiResponse<Customer>>
        delete: (id: string) => Promise<ApiResponse<boolean>>
        search: (query: string) => Promise<ApiResponse<Customer[]>>
    }
    suppliers: {
        create: (data: CreateSupplierInput) => Promise<ApiResponse<Supplier>>
        getAll: () => Promise<ApiResponse<Supplier[]>>
        getById: (id: string) => Promise<ApiResponse<Supplier>>
        update: (id: string, data: UpdateSupplierInput) => Promise<ApiResponse<Supplier>>
        delete: (id: string) => Promise<ApiResponse<boolean>>
    }
    notifications: {
        getAll: () => Promise<ApiResponse<Notification[]>>
        getUnread: () => Promise<ApiResponse<Notification[]>>
        markAsRead: (id: string) => Promise<ApiResponse<boolean>>
        markAllAsRead: () => Promise<ApiResponse<boolean>>
        getUnreadCount: () => Promise<ApiResponse<number>>
        onReceived: (callback: (notification: Notification) => void) => () => void
    }
    dashboard: {
        getStats: () => Promise<ApiResponse<DashboardStats>>
        getRecentSales: (limit: number) => Promise<ApiResponse<Sale[]>>
        getAlerts: () => Promise<ApiResponse<Alert[]>>
    }
    print: {
        receipt: (receiptHtml: string) => Promise<ApiResponse<boolean>>
    }
    returns: {
        create: (data: CreateReturnInput) => Promise<ApiResponse<Return>>
        getAll: () => Promise<ApiResponse<Return[]>>
        getBySale: (saleId: string) => Promise<ApiResponse<Return[]>>
        getPendingReviews: () => Promise<ApiResponse<ReturnItem[]>>
        approveItem: (itemId: string, notes?: string) => Promise<ApiResponse<ReturnItem>>
        rejectItem: (itemId: string, notes?: string) => Promise<ApiResponse<ReturnItem>>
        getApprovedItems: () => Promise<ApiResponse<ReturnItem[]>>
    }
    supplierReturns: {
        create: (data: CreateSupplierReturnInput) => Promise<ApiResponse<SupplierReturn>>
        getAll: () => Promise<ApiResponse<SupplierReturn[]>>
        getBySupplier: (supplierId: string) => Promise<ApiResponse<SupplierReturn[]>>
    }
    discounts: {
        create: (data: CreateDiscountInput) => Promise<ApiResponse<Discount>>
        getAll: () => Promise<ApiResponse<Discount[]>>
        validate: (code: string, cartTotal: number) => Promise<ValidateDiscountResult>
        delete: (id: string) => Promise<ApiResponse<boolean>>
    }
    purchaseOrders: {
        create: (data: CreatePurchaseOrderInput) => Promise<ApiResponse<PurchaseOrder>>
        getAll: () => Promise<ApiResponse<PurchaseOrder[]>>
        getById: (id: string) => Promise<ApiResponse<PurchaseOrder>>
        updateStatus: (id: string, status: string) => Promise<ApiResponse<PurchaseOrder>>
        receiveItems: (id: string, items: Array<{ itemId: string; quantity: number }>) => Promise<ApiResponse<PurchaseOrder>>
        delete: (id: string) => Promise<ApiResponse<boolean>>
    }
    sync: {
        getStatus: () => Promise<SyncStatusInfo>
        triggerSync: () => Promise<SyncResult>
        onStatusChange: (callback: (status: SyncStatusInfo) => void) => () => void
    }
    license: {
        activate: (email: string, password: string) => Promise<{ success: boolean; error?: string; status?: LicenseStatus }>
        getStatus: () => Promise<LicenseStatus>
        deactivate: () => Promise<void>
        getUsageSummary: () => Promise<any>
    }
    updater: {
        checkForUpdates: () => Promise<any>
        installUpdate: () => void
        onUpdateAvailable: (callback: (info: any) => void) => () => void
        onUpdateDownloaded: (callback: (info: any) => void) => () => void
        onDownloadProgress: (callback: (progressObj: any) => void) => () => void
        onError: (callback: (err: string) => void) => () => void
    }
}

declare global {
    interface Window {
        electronAPI: ElectronAPI
    }
}
