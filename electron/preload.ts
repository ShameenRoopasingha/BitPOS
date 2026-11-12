import { contextBridge, ipcRenderer } from 'electron'
import type { ElectronAPI } from '../src/shared/types/api'

const api: ElectronAPI = {
    // Auth
    auth: {
        login: (email: string, password: string) =>
            ipcRenderer.invoke('auth:login', email, password),
        logout: () =>
            ipcRenderer.invoke('auth:logout'),
        verify: (token: string) =>
            ipcRenderer.invoke('auth:verify', token),
        getCurrentUser: () =>
            ipcRenderer.invoke('auth:getCurrentUser'),
        checkSetupRequired: () =>
            ipcRenderer.invoke('auth:checkSetupRequired'),
    },

    // Users
    users: {
        create: (data) => ipcRenderer.invoke('users:create', data),
        getAll: () => ipcRenderer.invoke('users:getAll'),
        getById: (id: string) => ipcRenderer.invoke('users:getById', id),
        update: (id: string, data) => ipcRenderer.invoke('users:update', id, data),
        delete: (id: string) => ipcRenderer.invoke('users:delete', id),
    },

    // Products
    products: {
        create: (data) => ipcRenderer.invoke('products:create', data),
        getAll: () => ipcRenderer.invoke('products:getAll'),
        getById: (id: string) => ipcRenderer.invoke('products:getById', id),
        update: (id: string, data) => ipcRenderer.invoke('products:update', id, data),
        delete: (id: string) => ipcRenderer.invoke('products:delete', id),
        search: (query: string) => ipcRenderer.invoke('products:search', query),
    },

    // Categories
    categories: {
        create: (data) => ipcRenderer.invoke('categories:create', data),
        getAll: () => ipcRenderer.invoke('categories:getAll'),
        update: (id: string, data) => ipcRenderer.invoke('categories:update', id, data),
        delete: (id: string) => ipcRenderer.invoke('categories:delete', id),
    },

    // Inventory
    inventory: {
        getStock: (productId: string) => ipcRenderer.invoke('inventory:getStock', productId),
        updateStock: (productId: string, quantity: number, batchData?: any) =>
            ipcRenderer.invoke('inventory:updateStock', productId, quantity, batchData),
        getLowStock: () => ipcRenderer.invoke('inventory:getLowStock'),
        getExpiring: (days: number) => ipcRenderer.invoke('inventory:getExpiring', days),
        getDefective: () => ipcRenderer.invoke('inventory:getDefective'),
        getAllWithDetails: () => ipcRenderer.invoke('inventory:getAllWithDetails'),
        updateBatch: (batchId: string, data: any) => ipcRenderer.invoke('inventory:updateBatch', batchId, data),
        deleteBatch: (batchId: string) => ipcRenderer.invoke('inventory:deleteBatch', batchId),
        processBatchDefect: (batchId: string, action: 'DUMP' | 'RETURN', quantity: number, reason: string) => ipcRenderer.invoke('inventory:processBatchDefect', batchId, action, quantity, reason),
    },

    // Sales
    sales: {
        create: (data) => ipcRenderer.invoke('sales:create', data),
        getAll: () => ipcRenderer.invoke('sales:getAll'),
        getById: (id: string) => ipcRenderer.invoke('sales:getById', id),
        void: (id: string) => ipcRenderer.invoke('sales:void', id),
        getByDateRange: (startDate: string, endDate: string) =>
            ipcRenderer.invoke('sales:getByDateRange', startDate, endDate),
    },

    // Customers
    customers: {
        create: (data) => ipcRenderer.invoke('customers:create', data),
        getAll: () => ipcRenderer.invoke('customers:getAll'),
        getById: (id: string) => ipcRenderer.invoke('customers:getById', id),
        update: (id: string, data) => ipcRenderer.invoke('customers:update', id, data),
        delete: (id: string) => ipcRenderer.invoke('customers:delete', id),
        search: (query: string) => ipcRenderer.invoke('customers:search', query),
    },

    // Suppliers
    suppliers: {
        create: (data) => ipcRenderer.invoke('suppliers:create', data),
        getAll: () => ipcRenderer.invoke('suppliers:getAll'),
        getById: (id: string) => ipcRenderer.invoke('suppliers:getById', id),
        update: (id: string, data) => ipcRenderer.invoke('suppliers:update', id, data),
        delete: (id: string) => ipcRenderer.invoke('suppliers:delete', id),
    },

    // Notifications
    notifications: {
        getAll: () => ipcRenderer.invoke('notifications:getAll'),
        getUnread: () => ipcRenderer.invoke('notifications:getUnread'),
        markAsRead: (id: string) => ipcRenderer.invoke('notifications:markAsRead', id),
        markAllAsRead: () => ipcRenderer.invoke('notifications:markAllAsRead'),
        getUnreadCount: () => ipcRenderer.invoke('notifications:getUnreadCount'),
        onReceived: (callback: (notification: any) => void) => {
            const listener = (_event: any, notification: any) => callback(notification)
            ipcRenderer.on('notification:received', listener)
            return () => ipcRenderer.removeListener('notification:received', listener)
        },
    },

    // Dashboard
    dashboard: {
        getStats: () => ipcRenderer.invoke('dashboard:getStats'),
        getRecentSales: (limit: number) => ipcRenderer.invoke('dashboard:getRecentSales', limit),
        getAlerts: () => ipcRenderer.invoke('dashboard:getAlerts'),
    },

    // Print
    print: {
        receipt: (receiptHtml: string) => ipcRenderer.invoke('print:receipt', receiptHtml),
    },

    // Returns
    returns: {
        create: (data: any) => ipcRenderer.invoke('returns:create', data),
        getAll: () => ipcRenderer.invoke('returns:getAll'),
        getBySale: (saleId: string) => ipcRenderer.invoke('returns:getBySale', saleId),
        getPendingReviews: () => ipcRenderer.invoke('returns:getPendingReviews'),
        approveItem: (itemId: string, notes?: string) => ipcRenderer.invoke('returns:approveItem', itemId, notes),
        rejectItem: (itemId: string, notes?: string) => ipcRenderer.invoke('returns:rejectItem', itemId, notes),
        getApprovedItems: () => ipcRenderer.invoke('returns:getApprovedItems'),
    },

    // Supplier Returns
    supplierReturns: {
        create: (data: any) => ipcRenderer.invoke('supplierReturns:create', data),
        getAll: () => ipcRenderer.invoke('supplierReturns:getAll'),
        getBySupplier: (supplierId: string) => ipcRenderer.invoke('supplierReturns:getBySupplier', supplierId),
    },

    // Discounts
    discounts: {
        create: (data: any) => ipcRenderer.invoke('discounts:create', data),
        getAll: () => ipcRenderer.invoke('discounts:getAll'),
        validate: (code: string, cartTotal: number) => ipcRenderer.invoke('discounts:validate', code, cartTotal),
        delete: (id: string) => ipcRenderer.invoke('discounts:delete', id),
    },

    // Purchase Orders
    purchaseOrders: {
        create: (data: any) => ipcRenderer.invoke('purchaseOrders:create', data),
        getAll: () => ipcRenderer.invoke('purchaseOrders:getAll'),
        getById: (id: string) => ipcRenderer.invoke('purchaseOrders:getById', id),
        updateStatus: (id: string, status: string) => ipcRenderer.invoke('purchaseOrders:updateStatus', id, status),
        receiveItems: (id: string, items: any) => ipcRenderer.invoke('purchaseOrders:receiveItems', id, items),
        delete: (id: string) => ipcRenderer.invoke('purchaseOrders:delete', id),
    },

    // Sync
    sync: {
        getStatus: () => ipcRenderer.invoke('sync:getStatus'),
        triggerSync: () => ipcRenderer.invoke('sync:triggerSync'),
        onStatusChange: (callback: (status: any) => void) => {
            const listener = (_event: any, status: any) => callback(status)
            ipcRenderer.on('sync:statusChange', listener)
            return () => ipcRenderer.removeListener('sync:statusChange', listener)
        },
    },

    // License / Activation
    license: {
        activate: (email: string, password: string) => ipcRenderer.invoke('license:activate', email, password),
        getStatus: () => ipcRenderer.invoke('license:getStatus'),
        deactivate: () => ipcRenderer.invoke('license:deactivate'),
        getUsageSummary: () => ipcRenderer.invoke('license:getUsageSummary'),
    },

    // Updater
    updater: {
        checkForUpdates: () => ipcRenderer.invoke('updater:checkForUpdates'),
        installUpdate: () => ipcRenderer.invoke('updater:installUpdate'),
        onUpdateAvailable: (callback: (info: any) => void) => {
            const listener = (_event: any, info: any) => callback(info)
            ipcRenderer.on('updater:update-available', listener)
            return () => ipcRenderer.removeListener('updater:update-available', listener)
        },
        onUpdateDownloaded: (callback: (info: any) => void) => {
            const listener = (_event: any, info: any) => callback(info)
            ipcRenderer.on('updater:update-downloaded', listener)
            return () => ipcRenderer.removeListener('updater:update-downloaded', listener)
        },
        onDownloadProgress: (callback: (progressObj: any) => void) => {
            const listener = (_event: any, progressObj: any) => callback(progressObj)
            ipcRenderer.on('updater:download-progress', listener)
            return () => ipcRenderer.removeListener('updater:download-progress', listener)
        },
        onError: (callback: (err: string) => void) => {
            const listener = (_event: any, err: string) => callback(err)
            ipcRenderer.on('updater:error', listener)
            return () => ipcRenderer.removeListener('updater:error', listener)
        },
    },
}

contextBridge.exposeInMainWorld('electronAPI', api)

