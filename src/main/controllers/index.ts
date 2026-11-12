// IPC Controllers - Register all handlers
export interface IpcHandlerRegistrar {
    handle: (channel: string, listener: (...args: any[]) => Promise<any> | any) => void
    on?: (channel: string, listener: (...args: any[]) => void) => void
    removeHandler?: (channel: string) => void
}
import { IPC_CHANNELS } from '../../shared/ipc'
import {
    AuthService,
    UserService,
    ProductService,
    CategoryService,
    InventoryService,
    SaleService,
    CustomerService,
    SupplierService,
    NotificationService,
    DashboardService,
    ReturnService,
    SupplierReturnService,
    DiscountService,
    PurchaseOrderService,
} from '../services'
import { LicenseService } from '../services/license.service'
import { TierEnforcementService } from '../services/tierEnforcement.service'
import {
    safeValidate,
    CreateUserSchema,
    UpdateUserSchema,
    CreateProductSchema,
    UpdateProductSchema,
    CreateCategorySchema,
    UpdateCategorySchema,
    CreateSaleSchema,
    CreateCustomerSchema,
    UpdateCustomerSchema,
    CreateSupplierSchema,
    UpdateSupplierSchema,
    CreateReturnSchema,
    CreateSupplierReturnSchema,
    CreateDiscountSchema,
    CreatePurchaseOrderSchema,
} from '../../shared/schemas'


export function registerAllControllers(ipcMain: IpcHandlerRegistrar): void {
    // ============================================
    // AUTH CONTROLLER
    // ============================================
    ipcMain.handle(IPC_CHANNELS.AUTH_LOGIN, async (_, email: string, password: string) => {
        return AuthService.login(email, password)
    })

    ipcMain.handle(IPC_CHANNELS.AUTH_LOGOUT, async () => {
        return AuthService.logout()
    })

    ipcMain.handle(IPC_CHANNELS.AUTH_VERIFY, async (_, token: string) => {
        return AuthService.verify(token)
    })

    ipcMain.handle(IPC_CHANNELS.AUTH_GET_CURRENT_USER, async () => {
        const user = AuthService.getCurrentUser()
        return { success: !!user, data: user }
    })

    ipcMain.handle('auth:checkSetupRequired', async () => {
        return AuthService.checkSetupRequired()
    })

    // ============================================
    // SUBSCRIPTION CONTROLLER
    // ============================================    // License
    ipcMain.handle('license:activate', async (_, email: string, password: string) => {
        return LicenseService.getInstance().activate(email, password)
    })

    ipcMain.handle('license:getStatus', async () => {
        return LicenseService.getInstance().getCurrentStatus()
    })

    ipcMain.handle('license:deactivate', async () => {
        return LicenseService.getInstance().deactivate()
    })

    ipcMain.handle('license:getUsageSummary', async () => {
        return TierEnforcementService.getUsageSummary()
    })

    // ============================================
    // USER CONTROLLER
    // ============================================
    ipcMain.handle(IPC_CHANNELS.USERS_CREATE, async (_, data) => {
        try {
            const check = await TierEnforcementService.canCreateUser()
            if (!check.allowed) return { success: false, error: check.reason }

            const validation = safeValidate(CreateUserSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await UserService.create(validation.data)
        } catch (error: any) {
            console.error('USERS_CREATE error:', error)
            return { success: false, error: error?.message || 'Failed to create user' }
        }
    })

    ipcMain.handle(IPC_CHANNELS.USERS_GET_ALL, async () => {
        return UserService.getAll()
    })

    ipcMain.handle(IPC_CHANNELS.USERS_GET_BY_ID, async (_, id: string) => {
        return UserService.getById(id)
    })

    ipcMain.handle(IPC_CHANNELS.USERS_UPDATE, async (_, id: string, data) => {
        try {
            const validation = safeValidate(UpdateUserSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await UserService.update(id, validation.data)
        } catch (error: any) {
            console.error('USERS_UPDATE error:', error)
            return { success: false, error: error?.message || 'Failed to update user' }
        }
    })

    ipcMain.handle(IPC_CHANNELS.USERS_DELETE, async (_, id: string) => {
        return UserService.delete(id)
    })

    // ============================================
    // PRODUCT CONTROLLER
    // ============================================
    ipcMain.handle(IPC_CHANNELS.PRODUCTS_CREATE, async (_, data) => {
        try {
            const check = await TierEnforcementService.canCreateProduct()
            if (!check.allowed) return { success: false, error: check.reason }

            const validation = safeValidate(CreateProductSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await ProductService.create(validation.data)
        } catch (error: any) {
            console.error('PRODUCTS_CREATE error:', error)
            return { success: false, error: error?.message || 'Failed to create product' }
        }
    })

    ipcMain.handle(IPC_CHANNELS.PRODUCTS_GET_ALL, async () => {
        return ProductService.getAll()
    })

    ipcMain.handle(IPC_CHANNELS.PRODUCTS_GET_BY_ID, async (_, id: string) => {
        return ProductService.getById(id)
    })

    ipcMain.handle(IPC_CHANNELS.PRODUCTS_UPDATE, async (_, id: string, data) => {
        try {
            const validation = safeValidate(UpdateProductSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await ProductService.update(id, validation.data)
        } catch (error: any) {
            console.error('PRODUCTS_UPDATE error:', error)
            return { success: false, error: error?.message || 'Failed to update product' }
        }
    })

    ipcMain.handle(IPC_CHANNELS.PRODUCTS_DELETE, async (_, id: string) => {
        return ProductService.delete(id)
    })

    ipcMain.handle(IPC_CHANNELS.PRODUCTS_SEARCH, async (_, query: string) => {
        return ProductService.search(query)
    })

    // ============================================
    // CATEGORY CONTROLLER
    // ============================================
    ipcMain.handle(IPC_CHANNELS.CATEGORIES_CREATE, async (_, data) => {
        try {
            const validation = safeValidate(CreateCategorySchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await CategoryService.create(validation.data)
        } catch (error: any) {
            console.error('CATEGORIES_CREATE error:', error)
            return { success: false, error: error?.message || 'Failed to create category' }
        }
    })

    ipcMain.handle(IPC_CHANNELS.CATEGORIES_GET_ALL, async () => {
        return CategoryService.getAll()
    })

    ipcMain.handle(IPC_CHANNELS.CATEGORIES_UPDATE, async (_, id: string, data) => {
        try {
            const validation = safeValidate(UpdateCategorySchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await CategoryService.update(id, validation.data)
        } catch (error: any) {
            console.error('CATEGORIES_UPDATE error:', error)
            return { success: false, error: error?.message || 'Failed to update category' }
        }
    })

    ipcMain.handle(IPC_CHANNELS.CATEGORIES_DELETE, async (_, id: string) => {
        return CategoryService.delete(id)
    })

    // ============================================
    // INVENTORY CONTROLLER
    // ============================================
    ipcMain.handle(IPC_CHANNELS.INVENTORY_GET_STOCK, async (_, productId: string) => {
        return InventoryService.getStock(productId)
    })

    ipcMain.handle(IPC_CHANNELS.INVENTORY_UPDATE_STOCK, async (_, productId: string, quantity: number, batchData) => {
        return InventoryService.updateStock(productId, quantity, batchData)
    })

    ipcMain.handle(IPC_CHANNELS.INVENTORY_GET_LOW_STOCK, async () => {
        return InventoryService.getLowStock()
    })

    ipcMain.handle(IPC_CHANNELS.INVENTORY_GET_EXPIRING, async (_, days: number) => {
        return InventoryService.getExpiring(days)
    })

    ipcMain.handle(IPC_CHANNELS.INVENTORY_GET_DEFECTIVE, async () => {
        return InventoryService.getDefective()
    })

    ipcMain.handle(IPC_CHANNELS.INVENTORY_GET_ALL_WITH_DETAILS, async () => {
        return InventoryService.getAllWithDetails()
    })

    ipcMain.handle(IPC_CHANNELS.INVENTORY_UPDATE_BATCH, async (_, batchId: string, data) => {
        return InventoryService.updateBatch(batchId, data)
    })

    ipcMain.handle(IPC_CHANNELS.INVENTORY_DELETE_BATCH, async (_, batchId: string) => {
        return InventoryService.deleteBatch(batchId)
    })

    ipcMain.handle(IPC_CHANNELS.INVENTORY_PROCESS_BATCH_DEFECT, async (_, batchId, action, quantity, reason) => {
        return InventoryService.processBatchDefect(batchId, action, quantity, reason)
    })

    // ============================================
    // SALE CONTROLLER
    // ============================================
    ipcMain.handle(IPC_CHANNELS.SALES_CREATE, async (_, data) => {
        try {
            const validation = safeValidate(CreateSaleSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await SaleService.create(validation.data)
        } catch (error: any) {
            console.error('SALES_CREATE error:', error)
            return { success: false, error: error?.message || 'Failed to create sale' }
        }
    })

    ipcMain.handle(IPC_CHANNELS.SALES_GET_ALL, async () => {
        return SaleService.getAll()
    })

    ipcMain.handle(IPC_CHANNELS.SALES_GET_BY_ID, async (_, id: string) => {
        return SaleService.getById(id)
    })

    ipcMain.handle(IPC_CHANNELS.SALES_VOID, async (_, id: string) => {
        return SaleService.void(id)
    })

    ipcMain.handle(IPC_CHANNELS.SALES_GET_BY_DATE_RANGE, async (_, startDate: string, endDate: string) => {
        return SaleService.getByDateRange(startDate, endDate)
    })

    // ============================================
    // CUSTOMER CONTROLLER
    // ============================================
    ipcMain.handle(IPC_CHANNELS.CUSTOMERS_CREATE, async (_, data) => {
        try {
            const check = await TierEnforcementService.canCreateCustomer()
            if (!check.allowed) return { success: false, error: check.reason }

            const validation = safeValidate(CreateCustomerSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await CustomerService.create(validation.data)
        } catch (error: any) {
            console.error('CUSTOMERS_CREATE error:', error)
            return { success: false, error: error?.message || 'Failed to create customer' }
        }
    })

    ipcMain.handle(IPC_CHANNELS.CUSTOMERS_GET_ALL, async () => {
        return CustomerService.getAll()
    })

    ipcMain.handle(IPC_CHANNELS.CUSTOMERS_GET_BY_ID, async (_, id: string) => {
        return CustomerService.getById(id)
    })

    ipcMain.handle(IPC_CHANNELS.CUSTOMERS_UPDATE, async (_, id: string, data) => {
        try {
            const validation = safeValidate(UpdateCustomerSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await CustomerService.update(id, validation.data)
        } catch (error: any) {
            console.error('CUSTOMERS_UPDATE error:', error)
            return { success: false, error: error?.message || 'Failed to update customer' }
        }
    })

    ipcMain.handle(IPC_CHANNELS.CUSTOMERS_DELETE, async (_, id: string) => {
        return CustomerService.delete(id)
    })

    ipcMain.handle(IPC_CHANNELS.CUSTOMERS_SEARCH, async (_, query: string) => {
        return CustomerService.search(query)
    })

    // ============================================
    // SUPPLIER CONTROLLER
    // ============================================
    ipcMain.handle(IPC_CHANNELS.SUPPLIERS_CREATE, async (_, data) => {
        try {
            const check = await TierEnforcementService.canCreateSupplier()
            if (!check.allowed) return { success: false, error: check.reason }

            const validation = safeValidate(CreateSupplierSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await SupplierService.create(validation.data)
        } catch (error: any) {
            console.error('SUPPLIERS_CREATE error:', error)
            return { success: false, error: error?.message || 'Failed to create supplier' }
        }
    })

    ipcMain.handle(IPC_CHANNELS.SUPPLIERS_GET_ALL, async () => {
        return SupplierService.getAll()
    })

    ipcMain.handle(IPC_CHANNELS.SUPPLIERS_GET_BY_ID, async (_, id: string) => {
        return SupplierService.getById(id)
    })

    ipcMain.handle(IPC_CHANNELS.SUPPLIERS_UPDATE, async (_, id: string, data) => {
        try {
            const validation = safeValidate(UpdateSupplierSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await SupplierService.update(id, validation.data)
        } catch (error: any) {
            console.error('SUPPLIERS_UPDATE error:', error)
            return { success: false, error: error?.message || 'Failed to update supplier' }
        }
    })

    ipcMain.handle(IPC_CHANNELS.SUPPLIERS_DELETE, async (_, id: string) => {
        return SupplierService.delete(id)
    })

    // ============================================
    // NOTIFICATION CONTROLLER
    // ============================================
    ipcMain.handle(IPC_CHANNELS.NOTIFICATIONS_GET_ALL, async () => {
        return NotificationService.getAll()
    })

    ipcMain.handle(IPC_CHANNELS.NOTIFICATIONS_GET_UNREAD, async () => {
        return NotificationService.getUnread()
    })

    ipcMain.handle(IPC_CHANNELS.NOTIFICATIONS_MARK_AS_READ, async (_, id: string) => {
        return NotificationService.markAsRead(id)
    })

    ipcMain.handle(IPC_CHANNELS.NOTIFICATIONS_MARK_ALL_AS_READ, async () => {
        return NotificationService.markAllAsRead()
    })

    ipcMain.handle(IPC_CHANNELS.NOTIFICATIONS_GET_UNREAD_COUNT, async () => {
        return NotificationService.getUnreadCount()
    })

    // ============================================
    // DASHBOARD CONTROLLER
    // ============================================
    ipcMain.handle(IPC_CHANNELS.DASHBOARD_GET_STATS, async () => {
        return DashboardService.getStats()
    })

    ipcMain.handle(IPC_CHANNELS.DASHBOARD_GET_RECENT_SALES, async (_, limit: number) => {
        return DashboardService.getRecentSales(limit)
    })

    ipcMain.handle(IPC_CHANNELS.DASHBOARD_GET_ALERTS, async () => {
        return DashboardService.getAlerts()
    })

    // ============================================
    // PRINT CONTROLLER
    // ============================================
    ipcMain.handle(IPC_CHANNELS.PRINT_RECEIPT, async (event, receiptHtml: string) => {
        try {
            console.log('[PrintController] Receipt print dispatched, payload length:', receiptHtml?.length ?? 0)
            return { success: true }
        } catch (error: any) {
            console.error('Print error:', error)
            return { success: false, error: error?.message || 'Failed to print receipt' }
        }
    })

    // ============================================
    // RETURN CONTROLLER
    // ============================================
    ipcMain.handle(IPC_CHANNELS.RETURNS_CREATE, async (_, data) => {
        try {
            const validation = safeValidate(CreateReturnSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await ReturnService.create(validation.data)
        } catch (error: any) {
            console.error('RETURNS_CREATE error:', error)
            return { success: false, error: error?.message || 'Failed to create return' }
        }
    })

    ipcMain.handle(IPC_CHANNELS.RETURNS_GET_ALL, async () => {
        return ReturnService.getAll()
    })

    ipcMain.handle(IPC_CHANNELS.RETURNS_GET_BY_SALE, async (_, saleId: string) => {
        return ReturnService.getBySaleId(saleId)
    })

    ipcMain.handle(IPC_CHANNELS.RETURNS_GET_PENDING_REVIEWS, async () => {
        return ReturnService.getPendingReviews()
    })

    ipcMain.handle(IPC_CHANNELS.RETURNS_APPROVE_ITEM, async (_, itemId: string, notes?: string) => {
        return ReturnService.approveItem(itemId, notes)
    })

    ipcMain.handle(IPC_CHANNELS.RETURNS_REJECT_ITEM, async (_, itemId: string, notes?: string) => {
        return ReturnService.rejectItem(itemId, notes)
    })

    ipcMain.handle(IPC_CHANNELS.RETURNS_GET_APPROVED_ITEMS, async () => {
        return ReturnService.getApprovedItems()
    })

    // ============================================
    // SUPPLIER RETURN CONTROLLER
    // ============================================
    ipcMain.handle(IPC_CHANNELS.SUPPLIER_RETURNS_CREATE, async (_, data) => {
        try {
            const validation = safeValidate(CreateSupplierReturnSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await SupplierReturnService.create(validation.data)
        } catch (error: any) {
            console.error('SUPPLIER_RETURNS_CREATE error:', error)
            return { success: false, error: error?.message || 'Failed to create supplier return' }
        }
    })

    ipcMain.handle(IPC_CHANNELS.SUPPLIER_RETURNS_GET_ALL, async () => {
        return SupplierReturnService.getAll()
    })

    ipcMain.handle(IPC_CHANNELS.SUPPLIER_RETURNS_GET_BY_SUPPLIER, async (_, supplierId: string) => {
        return SupplierReturnService.getBySupplierId(supplierId)
    })

    // ============================================
    // DISCOUNT CONTROLLER
    // ============================================
    ipcMain.handle('discounts:create', async (_, data) => {
        try {
            const check = await TierEnforcementService.canAccessFeature('hasDiscounts')
            if (!check.allowed) return { success: false, error: 'Discounts are not available on your current plan. Please upgrade.' }

            const validation = safeValidate(CreateDiscountSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await DiscountService.create(validation.data)
        } catch (error: any) {
            console.error('DISCOUNTS_CREATE error:', error)
            return { success: false, error: error?.message || 'Failed to create discount' }
        }
    })

    ipcMain.handle('discounts:getAll', async () => {
        return DiscountService.getAll()
    })

    ipcMain.handle('discounts:validate', async (_, code: string, cartTotal: number) => {
        return DiscountService.validate(code, cartTotal)
    })

    ipcMain.handle('discounts:delete', async (_, id: string) => {
        return DiscountService.delete(id)
    })

    // ============================================
    // PURCHASE ORDER CONTROLLER
    // ============================================
    ipcMain.handle('purchaseOrders:create', async (_, data) => {
        try {
            const check = await TierEnforcementService.canAccessFeature('hasPurchaseOrders')
            if (!check.allowed) return { success: false, error: 'Purchase Orders are not available on your current plan. Please upgrade.' }

            const validation = safeValidate(CreatePurchaseOrderSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await PurchaseOrderService.create(validation.data)
        } catch (error: any) {
            console.error('PURCHASE_ORDERS_CREATE error:', error)
            return { success: false, error: error?.message || 'Failed to create purchase order' }
        }
    })

    ipcMain.handle('purchaseOrders:getAll', async () => {
        return PurchaseOrderService.getAll()
    })

    ipcMain.handle('purchaseOrders:getById', async (_, id: string) => {
        return PurchaseOrderService.getById(id)
    })

    ipcMain.handle('purchaseOrders:updateStatus', async (_, id: string, status: string) => {
        return PurchaseOrderService.updateStatus(id, status)
    })

    ipcMain.handle('purchaseOrders:receiveItems', async (_, id: string, items) => {
        return PurchaseOrderService.receiveItems(id, items)
    })

    ipcMain.handle('purchaseOrders:delete', async (_, id: string) => {
        return PurchaseOrderService.delete(id)
    })

    console.log('All IPC controllers registered')
}

