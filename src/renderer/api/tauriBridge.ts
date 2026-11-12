/**
 * src/renderer/api/tauriBridge.ts
 * Drop-in Tauri IPC Bridge implementing window.electronAPI (ElectronAPI).
 * Guarantees 100% interface compatibility with existing React UI components.
 */

import type {
    ElectronAPI,
    ApiResponse,
    AuthResponse,
    User,
    CreateUserInput,
    UpdateUserInput,
    Product,
    CreateProductInput,
    UpdateProductInput,
    Category,
    CreateCategoryInput,
    Inventory,
    UpdateStockInput,
    InventoryBatch,
    Sale,
    CreateSaleInput,
    Customer,
    CreateCustomerInput,
    UpdateCustomerInput,
    Supplier,
    CreateSupplierInput,
    UpdateSupplierInput,
    Notification,
    DashboardStats,
    Alert,
    Return,
    CreateReturnInput,
    ReturnItem,
    SupplierReturn,
    CreateSupplierReturnInput,
    Discount,
    CreateDiscountInput,
    ValidateDiscountResult,
    PurchaseOrder,
    CreatePurchaseOrderInput,
    SyncStatusInfo,
    SyncResult,
    LicenseStatus,
} from '../../shared/types/api'

const BACKEND_URL = 'http://127.0.0.1:32100/api/ipc'

/**
 * Checks if running inside Tauri runtime environment.
 */
export function isTauriEnvironment(): boolean {
    return (
        typeof window !== 'undefined' &&
        ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
    )
}

/**
 * Dispatches IPC request via HTTP daemon on port 32100 with fallback to native Tauri command.
 */
async function invokeIpc<T>(channel: string, ...args: any[]): Promise<T> {
    try {
        const response = await fetch(BACKEND_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ channel, args })
        })
        if (response.ok) {
            return await response.json()
        }
    } catch {
        // Fallback to native Tauri dispatch_ipc command if fetch fails
    }

    try {
        if (isTauriEnvironment()) {
            const { invoke } = await import('@tauri-apps/api/core')
            return await invoke<T>('dispatch_ipc', { channel, args })
        }
    } catch (err: any) {
        console.error(`[TauriBridge] Native dispatch error for '${channel}':`, err)
    }

    return {
        success: false,
        error: `Failed to dispatch IPC request for channel: ${channel}`
    } as unknown as T
}

type Listener = (data: any) => void
const eventListeners = new Map<string, Set<Listener>>()
let sharedEventSource: EventSource | null = null

function ensureEventSource() {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return
    if (sharedEventSource && sharedEventSource.readyState !== EventSource.CLOSED) return

    try {
        sharedEventSource = new EventSource('http://127.0.0.1:32100/api/events')
        
        sharedEventSource.onerror = () => {
            // EventSource automatically handles reconnection
        }
    } catch (e) {
        console.warn('[TauriBridge] EventSource connection error:', e)
    }
}

function subscribeEvent<T>(eventType: string, callback: (data: T) => void): () => void {
    ensureEventSource()

    if (!eventListeners.has(eventType)) {
        eventListeners.set(eventType, new Set())
        if (sharedEventSource) {
            sharedEventSource.addEventListener(eventType, (event: MessageEvent) => {
                try {
                    const data = JSON.parse(event.data)
                    const listeners = eventListeners.get(eventType)
                    if (listeners) {
                        listeners.forEach(cb => cb(data))
                    }
                } catch (e) {
                    console.error(`[TauriBridge] Failed to parse event '${eventType}':`, e)
                }
            })
        }
    }

    const listeners = eventListeners.get(eventType)!
    listeners.add(callback as Listener)

    return () => {
        listeners.delete(callback as Listener)
    }
}

export const tauriBridge: ElectronAPI = {
    // Auth (5 methods)
    auth: {
        login: (email: string, password: string): Promise<AuthResponse> =>
            invokeIpc<AuthResponse>('auth:login', email, password),
        logout: (): Promise<{ success: boolean }> =>
            invokeIpc<{ success: boolean }>('auth:logout'),
        verify: (token: string): Promise<AuthResponse> =>
            invokeIpc<AuthResponse>('auth:verify', token),
        getCurrentUser: (): Promise<ApiResponse<User>> =>
            invokeIpc<ApiResponse<User>>('auth:getCurrentUser'),
        checkSetupRequired: (): Promise<{ required: boolean }> =>
            invokeIpc<{ required: boolean }>('auth:checkSetupRequired'),
    },

    // Users (5 methods)
    users: {
        create: (data: CreateUserInput): Promise<ApiResponse<User>> =>
            invokeIpc<ApiResponse<User>>('users:create', data),
        getAll: (): Promise<ApiResponse<User[]>> =>
            invokeIpc<ApiResponse<User[]>>('users:getAll'),
        getById: (id: string): Promise<ApiResponse<User>> =>
            invokeIpc<ApiResponse<User>>('users:getById', id),
        update: (id: string, data: UpdateUserInput): Promise<ApiResponse<User>> =>
            invokeIpc<ApiResponse<User>>('users:update', id, data),
        delete: (id: string): Promise<ApiResponse<boolean>> =>
            invokeIpc<ApiResponse<boolean>>('users:delete', id),
    },

    // Products (6 methods)
    products: {
        create: (data: CreateProductInput): Promise<ApiResponse<Product>> =>
            invokeIpc<ApiResponse<Product>>('products:create', data),
        getAll: (): Promise<ApiResponse<Product[]>> =>
            invokeIpc<ApiResponse<Product[]>>('products:getAll'),
        getById: (id: string): Promise<ApiResponse<Product>> =>
            invokeIpc<ApiResponse<Product>>('products:getById', id),
        update: (id: string, data: UpdateProductInput): Promise<ApiResponse<Product>> =>
            invokeIpc<ApiResponse<Product>>('products:update', id, data),
        delete: (id: string): Promise<ApiResponse<boolean>> =>
            invokeIpc<ApiResponse<boolean>>('products:delete', id),
        search: (query: string): Promise<ApiResponse<Product[]>> =>
            invokeIpc<ApiResponse<Product[]>>('products:search', query),
    },

    // Categories (4 methods)
    categories: {
        create: (data: CreateCategoryInput): Promise<ApiResponse<Category>> =>
            invokeIpc<ApiResponse<Category>>('categories:create', data),
        getAll: (): Promise<ApiResponse<Category[]>> =>
            invokeIpc<ApiResponse<Category[]>>('categories:getAll'),
        update: (id: string, data: Partial<CreateCategoryInput>): Promise<ApiResponse<Category>> =>
            invokeIpc<ApiResponse<Category>>('categories:update', id, data),
        delete: (id: string): Promise<ApiResponse<boolean>> =>
            invokeIpc<ApiResponse<boolean>>('categories:delete', id),
    },

    // Inventory (9 methods)
    inventory: {
        getStock: (productId: string): Promise<ApiResponse<Inventory>> =>
            invokeIpc<ApiResponse<Inventory>>('inventory:getStock', productId),
        updateStock: (productId: string, quantity: number, batchData?: UpdateStockInput): Promise<ApiResponse<Inventory>> =>
            invokeIpc<ApiResponse<Inventory>>('inventory:updateStock', productId, quantity, batchData),
        getLowStock: (): Promise<ApiResponse<Inventory[]>> =>
            invokeIpc<ApiResponse<Inventory[]>>('inventory:getLowStock'),
        getExpiring: (days: number): Promise<ApiResponse<InventoryBatch[]>> =>
            invokeIpc<ApiResponse<InventoryBatch[]>>('inventory:getExpiring', days),
        getDefective: (): Promise<ApiResponse<InventoryBatch[]>> =>
            invokeIpc<ApiResponse<InventoryBatch[]>>('inventory:getDefective'),
        getAllWithDetails: (): Promise<ApiResponse<Inventory[]>> =>
            invokeIpc<ApiResponse<Inventory[]>>('inventory:getAllWithDetails'),
        updateBatch: (batchId: string, data: Partial<InventoryBatch>): Promise<ApiResponse<InventoryBatch>> =>
            invokeIpc<ApiResponse<InventoryBatch>>('inventory:updateBatch', batchId, data),
        deleteBatch: (batchId: string): Promise<ApiResponse<boolean>> =>
            invokeIpc<ApiResponse<boolean>>('inventory:deleteBatch', batchId),
        processBatchDefect: (batchId: string, action: 'DUMP' | 'RETURN', quantity: number, reason: string): Promise<ApiResponse<boolean>> =>
            invokeIpc<ApiResponse<boolean>>('inventory:processBatchDefect', batchId, action, quantity, reason),
    },

    // Sales (5 methods)
    sales: {
        create: (data: CreateSaleInput): Promise<ApiResponse<Sale>> =>
            invokeIpc<ApiResponse<Sale>>('sales:create', data),
        getAll: (): Promise<ApiResponse<Sale[]>> =>
            invokeIpc<ApiResponse<Sale[]>>('sales:getAll'),
        getById: (id: string): Promise<ApiResponse<Sale>> =>
            invokeIpc<ApiResponse<Sale>>('sales:getById', id),
        void: (id: string): Promise<ApiResponse<Sale>> =>
            invokeIpc<ApiResponse<Sale>>('sales:void', id),
        getByDateRange: (startDate: string, endDate: string): Promise<ApiResponse<Sale[]>> =>
            invokeIpc<ApiResponse<Sale[]>>('sales:getByDateRange', startDate, endDate),
    },

    // Customers (6 methods)
    customers: {
        create: (data: CreateCustomerInput): Promise<ApiResponse<Customer>> =>
            invokeIpc<ApiResponse<Customer>>('customers:create', data),
        getAll: (): Promise<ApiResponse<Customer[]>> =>
            invokeIpc<ApiResponse<Customer[]>>('customers:getAll'),
        getById: (id: string): Promise<ApiResponse<Customer>> =>
            invokeIpc<ApiResponse<Customer>>('customers:getById', id),
        update: (id: string, data: UpdateCustomerInput): Promise<ApiResponse<Customer>> =>
            invokeIpc<ApiResponse<Customer>>('customers:update', id, data),
        delete: (id: string): Promise<ApiResponse<boolean>> =>
            invokeIpc<ApiResponse<boolean>>('customers:delete', id),
        search: (query: string): Promise<ApiResponse<Customer[]>> =>
            invokeIpc<ApiResponse<Customer[]>>('customers:search', query),
    },

    // Suppliers (5 methods)
    suppliers: {
        create: (data: CreateSupplierInput): Promise<ApiResponse<Supplier>> =>
            invokeIpc<ApiResponse<Supplier>>('suppliers:create', data),
        getAll: (): Promise<ApiResponse<Supplier[]>> =>
            invokeIpc<ApiResponse<Supplier[]>>('suppliers:getAll'),
        getById: (id: string): Promise<ApiResponse<Supplier>> =>
            invokeIpc<ApiResponse<Supplier>>('suppliers:getById', id),
        update: (id: string, data: UpdateSupplierInput): Promise<ApiResponse<Supplier>> =>
            invokeIpc<ApiResponse<Supplier>>('suppliers:update', id, data),
        delete: (id: string): Promise<ApiResponse<boolean>> =>
            invokeIpc<ApiResponse<boolean>>('suppliers:delete', id),
    },

    // Notifications (6 methods)
    notifications: {
        getAll: (): Promise<ApiResponse<Notification[]>> =>
            invokeIpc<ApiResponse<Notification[]>>('notifications:getAll'),
        getUnread: (): Promise<ApiResponse<Notification[]>> =>
            invokeIpc<ApiResponse<Notification[]>>('notifications:getUnread'),
        markAsRead: (id: string): Promise<ApiResponse<boolean>> =>
            invokeIpc<ApiResponse<boolean>>('notifications:markAsRead', id),
        markAllAsRead: (): Promise<ApiResponse<boolean>> =>
            invokeIpc<ApiResponse<boolean>>('notifications:markAllAsRead'),
        getUnreadCount: (): Promise<ApiResponse<number>> =>
            invokeIpc<ApiResponse<number>>('notifications:getUnreadCount'),
        onReceived: (callback: (notification: Notification) => void): (() => void) =>
            subscribeEvent<Notification>('notification:received', callback),
    },

    // Dashboard (3 methods)
    dashboard: {
        getStats: (): Promise<ApiResponse<DashboardStats>> =>
            invokeIpc<ApiResponse<DashboardStats>>('dashboard:getStats'),
        getRecentSales: (limit: number): Promise<ApiResponse<Sale[]>> =>
            invokeIpc<ApiResponse<Sale[]>>('dashboard:getRecentSales', limit),
        getAlerts: (): Promise<ApiResponse<Alert[]>> =>
            invokeIpc<ApiResponse<Alert[]>>('dashboard:getAlerts'),
    },

    // Print (1 method)
    print: {
        receipt: async (receiptHtml: string): Promise<ApiResponse<boolean>> => {
            invokeIpc('print:receipt', receiptHtml).catch(() => {})

            if (typeof document === 'undefined') {
                return { success: true, data: true }
            }

            try {
                const printIframe = document.createElement('iframe')
                printIframe.style.position = 'fixed'
                printIframe.style.top = '-9999px'
                printIframe.style.left = '-9999px'
                printIframe.style.width = '80mm'
                printIframe.style.height = '1000px'
                printIframe.style.border = 'none'
                document.body.appendChild(printIframe)

                const doc = printIframe.contentWindow?.document
                if (!doc) throw new Error('Failed to access print iframe document')

                doc.open()
                doc.write(receiptHtml)
                doc.close()

                await new Promise((resolve) => setTimeout(resolve, 300))
                printIframe.contentWindow?.focus()
                printIframe.contentWindow?.print()

                setTimeout(() => {
                    if (document.body.contains(printIframe)) {
                        document.body.removeChild(printIframe)
                    }
                }, 1000)

                return { success: true, data: true }
            } catch (err: any) {
                return { success: false, error: err?.message || 'Print failed' }
            }
        },
    },

    // Returns (7 methods)
    returns: {
        create: (data: CreateReturnInput): Promise<ApiResponse<Return>> =>
            invokeIpc<ApiResponse<Return>>('returns:create', data),
        getAll: (): Promise<ApiResponse<Return[]>> =>
            invokeIpc<ApiResponse<Return[]>>('returns:getAll'),
        getBySale: (saleId: string): Promise<ApiResponse<Return[]>> =>
            invokeIpc<ApiResponse<Return[]>>('returns:getBySale', saleId),
        getPendingReviews: (): Promise<ApiResponse<ReturnItem[]>> =>
            invokeIpc<ApiResponse<ReturnItem[]>>('returns:getPendingReviews'),
        approveItem: (itemId: string, notes?: string): Promise<ApiResponse<ReturnItem>> =>
            invokeIpc<ApiResponse<ReturnItem>>('returns:approveItem', itemId, notes),
        rejectItem: (itemId: string, notes?: string): Promise<ApiResponse<ReturnItem>> =>
            invokeIpc<ApiResponse<ReturnItem>>('returns:rejectItem', itemId, notes),
        getApprovedItems: (): Promise<ApiResponse<ReturnItem[]>> =>
            invokeIpc<ApiResponse<ReturnItem[]>>('returns:getApprovedItems'),
    },

    // Supplier Returns (3 methods)
    supplierReturns: {
        create: (data: CreateSupplierReturnInput): Promise<ApiResponse<SupplierReturn>> =>
            invokeIpc<ApiResponse<SupplierReturn>>('supplierReturns:create', data),
        getAll: (): Promise<ApiResponse<SupplierReturn[]>> =>
            invokeIpc<ApiResponse<SupplierReturn[]>>('supplierReturns:getAll'),
        getBySupplier: (supplierId: string): Promise<ApiResponse<SupplierReturn[]>> =>
            invokeIpc<ApiResponse<SupplierReturn[]>>('supplierReturns:getBySupplier', supplierId),
    },

    // Discounts (4 methods)
    discounts: {
        create: (data: CreateDiscountInput): Promise<ApiResponse<Discount>> =>
            invokeIpc<ApiResponse<Discount>>('discounts:create', data),
        getAll: (): Promise<ApiResponse<Discount[]>> =>
            invokeIpc<ApiResponse<Discount[]>>('discounts:getAll'),
        validate: (code: string, cartTotal: number): Promise<ValidateDiscountResult> =>
            invokeIpc<ValidateDiscountResult>('discounts:validate', code, cartTotal),
        delete: (id: string): Promise<ApiResponse<boolean>> =>
            invokeIpc<ApiResponse<boolean>>('discounts:delete', id),
    },

    // Purchase Orders (6 methods)
    purchaseOrders: {
        create: (data: CreatePurchaseOrderInput): Promise<ApiResponse<PurchaseOrder>> =>
            invokeIpc<ApiResponse<PurchaseOrder>>('purchaseOrders:create', data),
        getAll: (): Promise<ApiResponse<PurchaseOrder[]>> =>
            invokeIpc<ApiResponse<PurchaseOrder[]>>('purchaseOrders:getAll'),
        getById: (id: string): Promise<ApiResponse<PurchaseOrder>> =>
            invokeIpc<ApiResponse<PurchaseOrder>>('purchaseOrders:getById', id),
        updateStatus: (id: string, status: string): Promise<ApiResponse<PurchaseOrder>> =>
            invokeIpc<ApiResponse<PurchaseOrder>>('purchaseOrders:updateStatus', id, status),
        receiveItems: (id: string, items: Array<{ itemId: string; quantity: number }>): Promise<ApiResponse<PurchaseOrder>> =>
            invokeIpc<ApiResponse<PurchaseOrder>>('purchaseOrders:receiveItems', id, items),
        delete: (id: string): Promise<ApiResponse<boolean>> =>
            invokeIpc<ApiResponse<boolean>>('purchaseOrders:delete', id),
    },

    // Sync (3 methods)
    sync: {
        getStatus: (): Promise<SyncStatusInfo> =>
            invokeIpc<SyncStatusInfo>('sync:getStatus'),
        triggerSync: (): Promise<SyncResult> =>
            invokeIpc<SyncResult>('sync:triggerSync'),
        onStatusChange: (callback: (status: SyncStatusInfo) => void): (() => void) =>
            subscribeEvent<SyncStatusInfo>('sync:statusChange', callback),
    },

    // License (4 methods)
    license: {
        activate: (email: string, password: string): Promise<{ success: boolean; error?: string; status?: LicenseStatus }> =>
            invokeIpc<{ success: boolean; error?: string; status?: LicenseStatus }>('license:activate', email, password),
        getStatus: (): Promise<LicenseStatus> =>
            invokeIpc<LicenseStatus>('license:getStatus'),
        deactivate: (): Promise<void> =>
            invokeIpc<void>('license:deactivate'),
        getUsageSummary: (): Promise<any> =>
            invokeIpc<any>('license:getUsageSummary'),
    },

    // Updater (6 methods)
    updater: {
        checkForUpdates: (): Promise<any> =>
            invokeIpc<any>('updater:checkForUpdates'),
        installUpdate: (): void => {
            invokeIpc<void>('updater:installUpdate').catch(console.error)
        },
        onUpdateAvailable: (callback: (info: any) => void): (() => void) =>
            subscribeEvent<any>('updater:update-available', callback),
        onUpdateDownloaded: (callback: (info: any) => void): (() => void) =>
            subscribeEvent<any>('updater:update-downloaded', callback),
        onDownloadProgress: (callback: (progressObj: any) => void): (() => void) =>
            subscribeEvent<any>('updater:download-progress', callback),
        onError: (callback: (err: string) => void): (() => void) =>
            subscribeEvent<string>('updater:error', callback),
    },
}
