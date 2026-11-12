# Handoff Report: Tauri IPC and API Bridge Parity Architecture (Milestone M5)

**Explorer**: `explorer_m5_2`  
**Milestone**: M5 — Tauri Desktop Migration  
**Target Path**: `E:/Bitgard/pos/.agents/teamwork/explorer_m5_2/handoff.md`  
**Date**: 2026-10-05  

---

## 1. Observation

### 1.1 Preload Bridge and Interface Contract
- **File**: `electron/preload.ts` (lines 1–199)
  - Uses Electron `contextBridge.exposeInMainWorld('electronAPI', api)` to expose an `api` object typed as `ElectronAPI` from `../src/shared/types/api`.
  - Dispatches calls via `ipcRenderer.invoke(channel, ...args)` across 18 namespaces: `auth`, `users`, `products`, `categories`, `inventory`, `sales`, `customers`, `suppliers`, `notifications`, `dashboard`, `print`, `returns`, `supplierReturns`, `discounts`, `purchaseOrders`, `sync`, `license`, `updater`.
  - Exposes 6 asynchronous event listener hooks:
    - `notifications.onReceived(callback)` (line 96) listening on `notification:received`
    - `sync.onStatusChange(callback)` (line 155) listening on `sync:statusChange`
    - `updater.onUpdateAvailable(callback)` (line 174) listening on `updater:update-available`
    - `updater.onUpdateDownloaded(callback)` (line 179) listening on `updater:update-downloaded`
    - `updater.onDownloadProgress(callback)` (line 184) listening on `updater:download-progress`
    - `updater.onError(callback)` (line 189) listening on `updater:error`
  - Each listener returns a synchronous unsubscribe function `() => void` removing the `ipcRenderer` listener.

### 1.2 TypeScript Contract Definition
- **File**: `src/shared/types/api.ts` (lines 501–633)
  - Explicitly defines `export interface ElectronAPI`:
    ```typescript
    export interface ElectronAPI {
        auth: { ... }
        users: { ... }
        products: { ... }
        categories: { ... }
        inventory: { ... }
        sales: { ... }
        customers: { ... }
        suppliers: { ... }
        notifications: { ... }
        dashboard: { ... }
        print: { ... }
        returns: { ... }
        supplierReturns: { ... }
        discounts: { ... }
        purchaseOrders: { ... }
        sync: { ... }
        license: { ... }
        updater: { ... }
    }
    declare global {
        interface Window {
            electronAPI: ElectronAPI
        }
    }
    ```
  - Standard response wrapper defined at lines 464–468:
    ```typescript
    export interface ApiResponse<T> {
        success: boolean
        data?: T
        error?: string
    }
    ```

### 1.3 IPC Controller Registration and Channels
- **File**: `src/main/controllers/index.ts` (lines 1–580)
  - Implements `registerAllControllers(ipcMain: IpcMain)` registering handlers on string channels defined in `src/shared/ipc/channels.ts`.
  - Handlers perform Zod validation using `safeValidate` from `src/shared/schemas`, enforce licensing via `TierEnforcementService`, and delegate to service layer classes (`AuthService`, `UserService`, `ProductService`, `CategoryService`, `InventoryService`, `SaleService`, `CustomerService`, `SupplierService`, `NotificationService`, `DashboardService`, `ReturnService`, `SupplierReturnService`, `DiscountService`, `PurchaseOrderService`, `LicenseService`).
- **File**: `electron/main.ts` (lines 75–134)
  - Registers auxiliary channels not in `controllers/index.ts`:
    - `sync:getStatus`, `sync:triggerSync`, with push notifications via `SyncService.setStatusNotifier(...) -> mainWindow.webContents.send('sync:statusChange', status)`
    - `updater:checkForUpdates`, `updater:installUpdate`, with push events on `updater:update-available`, `updater:update-downloaded`, `updater:download-progress`, `updater:error`.
    - `print:receipt` registered in `src/main/controllers/index.ts` (lines 408–446) creating a hidden `BrowserWindow` and running `webContents.print({ silent: true, printBackground: true })`.

### 1.4 Frontend Decoupling State
- Ripgrep scan across `src/renderer/` revealed:
  - `ipcRenderer` occurrences: **0**
  - Direct `electron` imports: **0**
  - All 27 frontend consumers access desktop functionality strictly via `window.electronAPI`:
    1. `src/renderer/App.tsx` (real-time notification & updater listeners)
    2. `src/renderer/vite-env.d.ts` (window typing)
    3. `src/renderer/main.tsx` (mock API fallback injection)
    4. `src/renderer/components/inventory/SupplierReturnsSection.tsx`
    5. `src/renderer/components/inventory/SupplierReturnHistorySection.tsx`
    6. `src/renderer/components/inventory/PendingReviewsSection.tsx`
    7. `src/renderer/components/ReceiptDialog.tsx`
    8. `src/renderer/components/SyncStatusIndicator.tsx`
    9. `src/renderer/components/sales/ReturnsSection.tsx`
    10. `src/renderer/store/slices/productsSlice.ts`
    11. `src/renderer/components/layout/AppLayout.tsx`
    12. `src/renderer/store/slices/notificationsSlice.ts`
    13. `src/renderer/store/slices/licenseSlice.ts`
    14. `src/renderer/pages/DashboardPage.tsx`
    15. `src/renderer/pages/InventoryPage.tsx`
    16. `src/renderer/store/slices/customersSlice.ts`
    17. `src/renderer/pages/ItemsPage.tsx`
    18. `src/renderer/pages/CustomersPage.tsx`
    19. `src/renderer/pages/LoginPage.tsx`
    20. `src/renderer/pages/ReportsPage.tsx`
    21. `src/renderer/pages/SalesPage.tsx`
    22. `src/renderer/store/slices/authSlice.ts`
    23. `src/renderer/pages/UsersPage.tsx`
    24. `src/renderer/pages/LockoutPage.tsx`
    25. `src/renderer/pages/SetupPage.tsx`
    26. `src/renderer/pages/SuppliersPage.tsx`
    27. `src/renderer/pages/SettingsPage.tsx`
- **File**: `src/renderer/main.tsx` (lines 9–13):
  ```typescript
  if (!window.electronAPI) {
      console.warn('⚠️ Electron API not found. Using Mock API for UI development.')
      window.electronAPI = mockApi
  }
  ```

---

## 2. Logic Chain

1. **Premise 1 (Zero-Disruption Principle)**: Rewriting 27+ frontend React files, Redux slices, custom hooks, and page components to replace `window.electronAPI` with direct Tauri calls would introduce high regression risk, merge conflicts, and code churn.
2. **Premise 2 (Pure Interface Conformance)**: Because `src/renderer` does not import `electron` directly and relies solely on `window.electronAPI: ElectronAPI`, providing an object conforming to `ElectronAPI` that delegates to Tauri's IPC (`@tauri-apps/api/core` `invoke` and `@tauri-apps/api/event` `listen`) will satisfy 100% of frontend calls with zero edits to UI components.
3. **Premise 3 (Argument Translation)**: Electron's `ipcRenderer.invoke(channel, ...args)` accepts positional arguments, whereas Tauri's `invoke(cmd, args)` expects a single JSON dictionary `{ [key: string]: any }`. The bridge must map positional parameters to named object arguments (e.g. `auth.login(email, password)` -> `invoke('auth_login', { email, password })`).
4. **Premise 4 (Event Lifecycle Parity)**: React hooks (`useEffect`) expect synchronous cleanup functions `() => void`. Tauri's `listen()` returns `Promise<UnlistenFn>`. Therefore, the bridge must wrap `listen()` with a cancellation flag and deferred unlisten invocation so that React cleanup works deterministically and without race conditions.
5. **Premise 5 (Backend Execution & Routing Model)**:
   - The POS application has 14 complex TypeScript services, Prisma SQLite transactions (`prisma.$transaction`), soft deletes, and Supabase sync logic that passed extensive M1–M4 tests (`tests/e2e/run-all.ts`).
   - In Tauri, the architecture must maintain full feature parity:
     - **Tauri IPC Command Layer**: Tauri registers commands in Rust (`src-tauri/src/main.rs`).
     - **Unified Command Dispatcher / Sidecar Bridge**: Tauri commands either execute in Rust or dispatch to the Node service daemon / local RPC process via a unified channel router (`ipc_invoke`).
     - Native desktop operations (window controls, receipt silent printing, app updates) are directly handled by Tauri's native subsystem.

---

## 3. Caveats

1. **Tauri Version Targeting**: This design is built for **Tauri v2** (`@tauri-apps/api/core` and `@tauri-apps/api/event`). If Tauri v1 is used, the imports map to `@tauri-apps/api/tauri` and `@tauri-apps/api/event`, but the bridge interface remains identical.
2. **Receipt Silent Printing**: In Electron, printing was done via a background `BrowserWindow` with `webContents.print({ silent: true })`. In Tauri, silent printing can either be executed via an invisible iframe/webview print or a native Rust command utilizing OS print APIs (`windows-rs` / `winspool` on Windows). The blueprint provides both the webview fallback and the Tauri command blueprint.
3. **Auto-Updater Plugin**: Tauri has its own updater plugin (`@tauri-apps/plugin-updater`). The bridge maps the existing updater API methods (`checkForUpdates`, `installUpdate`, and progress events) to the Tauri updater plugin so frontend components like `App.tsx` continue to receive update notifications without alteration.

---

## 4. Conclusion & Complete Blueprint

### 4.1 Exhaustive IPC Method & Channel Catalog (64 Methods, 18 Namespaces)

The table below catalogs every method on `window.electronAPI`, the Electron channel, the corresponding Tauri command name, the payload argument structure, and return types:

| # | Namespace | Method | TypeScript Signature | Electron Channel | Tauri Command Name | Tauri Invoke Payload | Return Type |
|---|---|---|---|---|---|---|---|
| 1 | `auth` | `login` | `(email: string, password: string)` | `auth:login` | `auth_login` | `{ email, password }` | `Promise<AuthResponse>` |
| 2 | `auth` | `logout` | `()` | `auth:logout` | `auth_logout` | `{}` | `Promise<{ success: boolean }>` |
| 3 | `auth` | `verify` | `(token: string)` | `auth:verify` | `auth_verify` | `{ token }` | `Promise<AuthResponse>` |
| 4 | `auth` | `getCurrentUser` | `()` | `auth:getCurrentUser` | `auth_get_current_user` | `{}` | `Promise<ApiResponse<User>>` |
| 5 | `auth` | `checkSetupRequired` | `()` | `auth:checkSetupRequired` | `auth_check_setup_required` | `{}` | `Promise<{ required: boolean }>` |
| 6 | `users` | `create` | `(data: CreateUserInput)` | `users:create` | `users_create` | `{ data }` | `Promise<ApiResponse<User>>` |
| 7 | `users` | `getAll` | `()` | `users:getAll` | `users_get_all` | `{}` | `Promise<ApiResponse<User[]>>` |
| 8 | `users` | `getById` | `(id: string)` | `users:getById` | `users_get_by_id` | `{ id }` | `Promise<ApiResponse<User>>` |
| 9 | `users` | `update` | `(id: string, data: UpdateUserInput)` | `users:update` | `users_update` | `{ id, data }` | `Promise<ApiResponse<User>>` |
| 10 | `users` | `delete` | `(id: string)` | `users:delete` | `users_delete` | `{ id }` | `Promise<ApiResponse<boolean>>` |
| 11 | `products` | `create` | `(data: CreateProductInput)` | `products:create` | `products_create` | `{ data }` | `Promise<ApiResponse<Product>>` |
| 12 | `products` | `getAll` | `()` | `products:getAll` | `products_get_all` | `{}` | `Promise<ApiResponse<Product[]>>` |
| 13 | `products` | `getById` | `(id: string)` | `products:getById` | `products_get_by_id` | `{ id }` | `Promise<ApiResponse<Product>>` |
| 14 | `products` | `update` | `(id: string, data: UpdateProductInput)` | `products:update` | `products_update` | `{ id, data }` | `Promise<ApiResponse<Product>>` |
| 15 | `products` | `delete` | `(id: string)` | `products:delete` | `products_delete` | `{ id }` | `Promise<ApiResponse<boolean>>` |
| 16 | `products` | `search` | `(query: string)` | `products:search` | `products_search` | `{ query }` | `Promise<ApiResponse<Product[]>>` |
| 17 | `categories` | `create` | `(data: CreateCategoryInput)` | `categories:create` | `categories_create` | `{ data }` | `Promise<ApiResponse<Category>>` |
| 18 | `categories` | `getAll` | `()` | `categories:getAll` | `categories_get_all` | `{}` | `Promise<ApiResponse<Category[]>>` |
| 19 | `categories` | `update` | `(id: string, data: Partial<CreateCategoryInput>)` | `categories:update` | `categories_update` | `{ id, data }` | `Promise<ApiResponse<Category>>` |
| 20 | `categories` | `delete` | `(id: string)` | `categories:delete` | `categories_delete` | `{ id }` | `Promise<ApiResponse<boolean>>` |
| 21 | `inventory` | `getStock` | `(productId: string)` | `inventory:getStock` | `inventory_get_stock` | `{ productId }` | `Promise<ApiResponse<Inventory>>` |
| 22 | `inventory` | `updateStock` | `(productId: string, quantity: number, batchData?: UpdateStockInput)` | `inventory:updateStock` | `inventory_update_stock` | `{ productId, quantity, batchData }` | `Promise<ApiResponse<Inventory>>` |
| 23 | `inventory` | `getLowStock` | `()` | `inventory:getLowStock` | `inventory_get_low_stock` | `{}` | `Promise<ApiResponse<Inventory[]>>` |
| 24 | `inventory` | `getExpiring` | `(days: number)` | `inventory:getExpiring` | `inventory_get_expiring` | `{ days }` | `Promise<ApiResponse<InventoryBatch[]>>` |
| 25 | `inventory` | `getDefective` | `()` | `inventory:getDefective` | `inventory_get_defective` | `{}` | `Promise<ApiResponse<InventoryBatch[]>>` |
| 26 | `inventory` | `getAllWithDetails` | `()` | `inventory:getAllWithDetails` | `inventory_get_all_with_details` | `{}` | `Promise<ApiResponse<Inventory[]>>` |
| 27 | `inventory` | `updateBatch` | `(batchId: string, data: Partial<InventoryBatch>)` | `inventory:updateBatch` | `inventory_update_batch` | `{ batchId, data }` | `Promise<ApiResponse<InventoryBatch>>` |
| 28 | `inventory` | `deleteBatch` | `(batchId: string)` | `inventory:deleteBatch` | `inventory_delete_batch` | `{ batchId }` | `Promise<ApiResponse<boolean>>` |
| 29 | `inventory` | `processBatchDefect` | `(batchId: string, action: 'DUMP' \| 'RETURN', quantity: number, reason: string)` | `inventory:processBatchDefect` | `inventory_process_batch_defect` | `{ batchId, action, quantity, reason }` | `Promise<ApiResponse<boolean>>` |
| 30 | `sales` | `create` | `(data: CreateSaleInput)` | `sales:create` | `sales_create` | `{ data }` | `Promise<ApiResponse<Sale>>` |
| 31 | `sales` | `getAll` | `()` | `sales:getAll` | `sales_get_all` | `{}` | `Promise<ApiResponse<Sale[]>>` |
| 32 | `sales` | `getById` | `(id: string)` | `sales:getById` | `sales_get_by_id` | `{ id }` | `Promise<ApiResponse<Sale>>` |
| 33 | `sales` | `void` | `(id: string)` | `sales:void` | `sales_void` | `{ id }` | `Promise<ApiResponse<Sale>>` |
| 34 | `sales` | `getByDateRange` | `(startDate: string, endDate: string)` | `sales:getByDateRange` | `sales_get_by_date_range` | `{ startDate, endDate }` | `Promise<ApiResponse<Sale[]>>` |
| 35 | `customers` | `create` | `(data: CreateCustomerInput)` | `customers:create` | `customers_create` | `{ data }` | `Promise<ApiResponse<Customer>>` |
| 36 | `customers` | `getAll` | `()` | `customers:getAll` | `customers_get_all` | `{}` | `Promise<ApiResponse<Customer[]>>` |
| 37 | `customers` | `getById` | `(id: string)` | `customers:getById` | `customers_get_by_id` | `{ id }` | `Promise<ApiResponse<Customer>>` |
| 38 | `customers` | `update` | `(id: string, data: UpdateCustomerInput)` | `customers:update` | `customers_update` | `{ id, data }` | `Promise<ApiResponse<Customer>>` |
| 39 | `customers` | `delete` | `(id: string)` | `customers:delete` | `customers_delete` | `{ id }` | `Promise<ApiResponse<boolean>>` |
| 40 | `customers` | `search` | `(query: string)` | `customers:search` | `customers_search` | `{ query }` | `Promise<ApiResponse<Customer[]>>` |
| 41 | `suppliers` | `create` | `(data: CreateSupplierInput)` | `suppliers:create` | `suppliers_create` | `{ data }` | `Promise<ApiResponse<Supplier>>` |
| 42 | `suppliers` | `getAll` | `()` | `suppliers:getAll` | `suppliers_get_all` | `{}` | `Promise<ApiResponse<Supplier[]>>` |
| 43 | `suppliers` | `getById` | `(id: string)` | `suppliers:getById` | `suppliers_get_by_id` | `{ id }` | `Promise<ApiResponse<Supplier>>` |
| 44 | `suppliers` | `update` | `(id: string, data: UpdateSupplierInput)` | `suppliers:update` | `suppliers_update` | `{ id, data }` | `Promise<ApiResponse<Supplier>>` |
| 45 | `suppliers` | `delete` | `(id: string)` | `suppliers:delete` | `suppliers_delete` | `{ id }` | `Promise<ApiResponse<boolean>>` |
| 46 | `notifications` | `getAll` | `()` | `notifications:getAll` | `notifications_get_all` | `{}` | `Promise<ApiResponse<Notification[]>>` |
| 47 | `notifications` | `getUnread` | `()` | `notifications:getUnread` | `notifications_get_unread` | `{}` | `Promise<ApiResponse<Notification[]>>` |
| 48 | `notifications` | `markAsRead` | `(id: string)` | `notifications:markAsRead` | `notifications_mark_as_read` | `{ id }` | `Promise<ApiResponse<boolean>>` |
| 49 | `notifications` | `markAllAsRead` | `()` | `notifications:markAllAsRead` | `notifications_mark_all_as_read` | `{}` | `Promise<ApiResponse<boolean>>` |
| 50 | `notifications` | `getUnreadCount` | `()` | `notifications:getUnreadCount` | `notifications_get_unread_count` | `{}` | `Promise<ApiResponse<number>>` |
| 51 | `notifications` | `onReceived` | `(callback: (notification: Notification) => void)` | `notification:received` (Event) | `notification:received` (Event) | `N/A` | `() => void` |
| 52 | `dashboard` | `getStats` | `()` | `dashboard:getStats` | `dashboard_get_stats` | `{}` | `Promise<ApiResponse<DashboardStats>>` |
| 53 | `dashboard` | `getRecentSales` | `(limit: number)` | `dashboard:getRecentSales` | `dashboard_get_recent_sales` | `{ limit }` | `Promise<ApiResponse<Sale[]>>` |
| 54 | `dashboard` | `getAlerts` | `()` | `dashboard:getAlerts` | `dashboard_get_alerts` | `{}` | `Promise<ApiResponse<Alert[]>>` |
| 55 | `print` | `receipt` | `(receiptHtml: string)` | `print:receipt` | `print_receipt` | `{ receiptHtml }` | `Promise<ApiResponse<boolean>>` |
| 56 | `returns` | `create` | `(data: CreateReturnInput)` | `returns:create` | `returns_create` | `{ data }` | `Promise<ApiResponse<Return>>` |
| 57 | `returns` | `getAll` | `()` | `returns:getAll` | `returns_get_all` | `{}` | `Promise<ApiResponse<Return[]>>` |
| 58 | `returns` | `getBySale` | `(saleId: string)` | `returns:getBySale` | `returns_get_by_sale` | `{ saleId }` | `Promise<ApiResponse<Return[]>>` |
| 59 | `returns` | `getPendingReviews` | `()` | `returns:getPendingReviews` | `returns_get_pending_reviews` | `{}` | `Promise<ApiResponse<ReturnItem[]>>` |
| 60 | `returns` | `approveItem` | `(itemId: string, notes?: string)` | `returns:approveItem` | `returns_approve_item` | `{ itemId, notes }` | `Promise<ApiResponse<ReturnItem>>` |
| 61 | `returns` | `rejectItem` | `(itemId: string, notes?: string)` | `returns:rejectItem` | `returns_reject_item` | `{ itemId, notes }` | `Promise<ApiResponse<ReturnItem>>` |
| 62 | `returns` | `getApprovedItems` | `()` | `returns:getApprovedItems` | `returns_get_approved_items` | `{}` | `Promise<ApiResponse<ReturnItem[]>>` |
| 63 | `supplierReturns` | `create` | `(data: CreateSupplierReturnInput)` | `supplierReturns:create` | `supplier_returns_create` | `{ data }` | `Promise<ApiResponse<SupplierReturn>>` |
| 64 | `supplierReturns` | `getAll` | `()` | `supplierReturns:getAll` | `supplier_returns_get_all` | `{}` | `Promise<ApiResponse<SupplierReturn[]>>` |
| 65 | `supplierReturns` | `getBySupplier` | `(supplierId: string)` | `supplierReturns:getBySupplier` | `supplier_returns_get_by_supplier` | `{ supplierId }` | `Promise<ApiResponse<SupplierReturn[]>>` |
| 66 | `discounts` | `create` | `(data: CreateDiscountInput)` | `discounts:create` | `discounts_create` | `{ data }` | `Promise<ApiResponse<Discount>>` |
| 67 | `discounts` | `getAll` | `()` | `discounts:getAll` | `discounts_get_all` | `{}` | `Promise<ApiResponse<Discount[]>>` |
| 68 | `discounts` | `validate` | `(code: string, cartTotal: number)` | `discounts:validate` | `discounts_validate` | `{ code, cartTotal }` | `Promise<ValidateDiscountResult>` |
| 69 | `discounts` | `delete` | `(id: string)` | `discounts:delete` | `discounts_delete` | `{ id }` | `Promise<ApiResponse<boolean>>` |
| 70 | `purchaseOrders` | `create` | `(data: CreatePurchaseOrderInput)` | `purchaseOrders:create` | `purchase_orders_create` | `{ data }` | `Promise<ApiResponse<PurchaseOrder>>` |
| 71 | `purchaseOrders` | `getAll` | `()` | `purchaseOrders:getAll` | `purchase_orders_get_all` | `{}` | `Promise<ApiResponse<PurchaseOrder[]>>` |
| 72 | `purchaseOrders` | `getById` | `(id: string)` | `purchaseOrders:getById` | `purchase_orders_get_by_id` | `{ id }` | `Promise<ApiResponse<PurchaseOrder>>` |
| 73 | `purchaseOrders` | `updateStatus` | `(id: string, status: string)` | `purchaseOrders:updateStatus` | `purchase_orders_update_status` | `{ id, status }` | `Promise<ApiResponse<PurchaseOrder>>` |
| 74 | `purchaseOrders` | `receiveItems` | `(id: string, items: Array<{ itemId: string; quantity: number }>)` | `purchaseOrders:receiveItems` | `purchase_orders_receive_items` | `{ id, items }` | `Promise<ApiResponse<PurchaseOrder>>` |
| 75 | `purchaseOrders` | `delete` | `(id: string)` | `purchaseOrders:delete` | `purchase_orders_delete` | `{ id }` | `Promise<ApiResponse<boolean>>` |
| 76 | `sync` | `getStatus` | `()` | `sync:getStatus` | `sync_get_status` | `{}` | `Promise<SyncStatusInfo>` |
| 77 | `sync` | `triggerSync` | `()` | `sync:triggerSync` | `sync_trigger_sync` | `{}` | `Promise<SyncResult>` |
| 78 | `sync` | `onStatusChange` | `(callback: (status: SyncStatusInfo) => void)` | `sync:statusChange` (Event) | `sync:statusChange` (Event) | `N/A` | `() => void` |
| 79 | `license` | `activate` | `(email: string, password: string)` | `license:activate` | `license_activate` | `{ email, password }` | `Promise<{ success: boolean; error?: string; status?: LicenseStatus }>` |
| 80 | `license` | `getStatus` | `()` | `license:getStatus` | `license_get_status` | `{}` | `Promise<LicenseStatus>` |
| 81 | `license` | `deactivate` | `()` | `license:deactivate` | `license_deactivate` | `{}` | `Promise<void>` |
| 82 | `license` | `getUsageSummary` | `()` | `license:getUsageSummary` | `license_get_usage_summary` | `{}` | `Promise<any>` |
| 83 | `updater` | `checkForUpdates` | `()` | `updater:checkForUpdates` | `updater_check_for_updates` | `{}` | `Promise<any>` |
| 84 | `updater` | `installUpdate` | `()` | `updater:installUpdate` | `updater_install_update` | `{}` | `void` |
| 85 | `updater` | `onUpdateAvailable` | `(callback: (info: any) => void)` | `updater:update-available` (Event) | `updater:update-available` (Event) | `N/A` | `() => void` |
| 86 | `updater` | `onUpdateDownloaded` | `(callback: (info: any) => void)` | `updater:update-downloaded` (Event) | `updater:update-downloaded` (Event) | `N/A` | `() => void` |
| 87 | `updater` | `onDownloadProgress` | `(callback: (progressObj: any) => void)` | `updater:download-progress` (Event) | `updater:download-progress` (Event) | `N/A` | `() => void` |
| 88 | `updater` | `onError` | `(callback: (err: string) => void)` | `updater:error` (Event) | `updater:error` (Event) | `N/A` | `() => void` |

---

### 4.2 Drop-In Tauri Bridge Implementation (`src/renderer/bridge/tauriBridge.ts`)

Here is the exact implementation for the frontend adapter. It implements `ElectronAPI` using `@tauri-apps/api/core` and `@tauri-apps/api/event`:

```typescript
/**
 * src/renderer/bridge/tauriBridge.ts
 * Drop-in Tauri IPC Bridge implementing window.electronAPI (ElectronAPI).
 * Guarantees zero code changes required in React UI components, slices, or hooks.
 */

import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { ElectronAPI, ApiResponse } from '../../shared/types/api';

/**
 * Universal invocation wrapper that catches network/IPC errors
 * and formats them into the standard { success: false, error: ... } contract.
 */
async function callTauri<T>(command: string, args: Record<string, unknown> = {}): Promise<T> {
    try {
        return await invoke<T>(command, args);
    } catch (err: any) {
        console.error(`[TauriBridge] Error invoking command '${command}':`, err);
        // If the return type is ApiResponse-compatible, normalize error
        return {
            success: false,
            error: typeof err === 'string' ? err : err?.message || 'Internal Tauri IPC Error',
        } as unknown as T;
    }
}

/**
 * Bridges Tauri's asynchronous listen() to React useEffect's synchronous cleanup function.
 */
function createEventListener<T>(
    eventName: string,
    callback: (payload: T) => void
): () => void {
    let unlistenFn: (() => void) | null = null;
    let isCancelled = false;

    listen<T>(eventName, (event) => {
        if (!isCancelled) {
            callback(event.payload);
        }
    })
        .then((unlisten) => {
            if (isCancelled) {
                unlisten();
            } else {
                unlistenFn = unlisten;
            }
        })
        .catch((err) => {
            console.error(`[TauriBridge] Failed to register listener for '${eventName}':`, err);
        });

    return () => {
        isCancelled = true;
        if (unlistenFn) {
            unlistenFn();
        }
    };
}

/**
 * Checks if the current browser window is running inside Tauri WebView.
 */
export function isTauriEnvironment(): boolean {
    return (
        typeof window !== 'undefined' &&
        ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
    );
}

/**
 * Drop-in implementation of ElectronAPI backed by Tauri.
 */
export const tauriBridge: ElectronAPI = {
    // Auth
    auth: {
        login: (email, password) => callTauri('auth_login', { email, password }),
        logout: () => callTauri('auth_logout'),
        verify: (token) => callTauri('auth_verify', { token }),
        getCurrentUser: () => callTauri('auth_get_current_user'),
        checkSetupRequired: () => callTauri('auth_check_setup_required'),
    },

    // Users
    users: {
        create: (data) => callTauri('users_create', { data }),
        getAll: () => callTauri('users_get_all'),
        getById: (id) => callTauri('users_get_by_id', { id }),
        update: (id, data) => callTauri('users_update', { id, data }),
        delete: (id) => callTauri('users_delete', { id }),
    },

    // Products
    products: {
        create: (data) => callTauri('products_create', { data }),
        getAll: () => callTauri('products_get_all'),
        getById: (id) => callTauri('products_get_by_id', { id }),
        update: (id, data) => callTauri('products_update', { id, data }),
        delete: (id) => callTauri('products_delete', { id }),
        search: (query) => callTauri('products_search', { query }),
    },

    // Categories
    categories: {
        create: (data) => callTauri('categories_create', { data }),
        getAll: () => callTauri('categories_get_all'),
        update: (id, data) => callTauri('categories_update', { id, data }),
        delete: (id) => callTauri('categories_delete', { id }),
    },

    // Inventory
    inventory: {
        getStock: (productId) => callTauri('inventory_get_stock', { productId }),
        updateStock: (productId, quantity, batchData) =>
            callTauri('inventory_update_stock', { productId, quantity, batchData }),
        getLowStock: () => callTauri('inventory_get_low_stock'),
        getExpiring: (days) => callTauri('inventory_get_expiring', { days }),
        getDefective: () => callTauri('inventory_get_defective'),
        getAllWithDetails: () => callTauri('inventory_get_all_with_details'),
        updateBatch: (batchId, data) => callTauri('inventory_update_batch', { batchId, data }),
        deleteBatch: (batchId) => callTauri('inventory_delete_batch', { batchId }),
        processBatchDefect: (batchId, action, quantity, reason) =>
            callTauri('inventory_process_batch_defect', { batchId, action, quantity, reason }),
    },

    // Sales
    sales: {
        create: (data) => callTauri('sales_create', { data }),
        getAll: () => callTauri('sales_get_all'),
        getById: (id) => callTauri('sales_get_by_id', { id }),
        void: (id) => callTauri('sales_void', { id }),
        getByDateRange: (startDate, endDate) =>
            callTauri('sales_get_by_date_range', { startDate, endDate }),
    },

    // Customers
    customers: {
        create: (data) => callTauri('customers_create', { data }),
        getAll: () => callTauri('customers_get_all'),
        getById: (id) => callTauri('customers_get_by_id', { id }),
        update: (id, data) => callTauri('customers_update', { id, data }),
        delete: (id) => callTauri('customers_delete', { id }),
        search: (query) => callTauri('customers_search', { query }),
    },

    // Suppliers
    suppliers: {
        create: (data) => callTauri('suppliers_create', { data }),
        getAll: () => callTauri('suppliers_get_all'),
        getById: (id) => callTauri('suppliers_get_by_id', { id }),
        update: (id, data) => callTauri('suppliers_update', { id, data }),
        delete: (id) => callTauri('suppliers_delete', { id }),
    },

    // Notifications
    notifications: {
        getAll: () => callTauri('notifications_get_all'),
        getUnread: () => callTauri('notifications_get_unread'),
        markAsRead: (id) => callTauri('notifications_mark_as_read', { id }),
        markAllAsRead: () => callTauri('notifications_mark_all_as_read'),
        getUnreadCount: () => callTauri('notifications_get_unread_count'),
        onReceived: (callback) => createEventListener('notification:received', callback),
    },

    // Dashboard
    dashboard: {
        getStats: () => callTauri('dashboard_get_stats'),
        getRecentSales: (limit) => callTauri('dashboard_get_recent_sales', { limit }),
        getAlerts: () => callTauri('dashboard_get_alerts'),
    },

    // Print
    print: {
        receipt: async (receiptHtml: string) => {
            try {
                // First attempt native Tauri print command
                const nativeRes = await callTauri<ApiResponse<boolean>>('print_receipt', { receiptHtml });
                if (nativeRes && nativeRes.success) return nativeRes;
            } catch {
                // Fallback to webview hidden iframe printing
            }

            try {
                const printIframe = document.createElement('iframe');
                printIframe.style.position = 'fixed';
                printIframe.style.top = '-9999px';
                printIframe.style.left = '-9999px';
                printIframe.style.width = '80mm';
                printIframe.style.height = '1000px';
                printIframe.style.border = 'none';
                document.body.appendChild(printIframe);

                const doc = printIframe.contentWindow?.document;
                if (!doc) throw new Error('Failed to access print iframe document');

                doc.open();
                doc.write(receiptHtml);
                doc.close();

                await new Promise((resolve) => setTimeout(resolve, 300));
                printIframe.contentWindow?.focus();
                printIframe.contentWindow?.print();

                setTimeout(() => {
                    document.body.removeChild(printIframe);
                }, 1000);

                return { success: true, data: true };
            } catch (err: any) {
                return { success: false, error: err?.message || 'Print failed' };
            }
        },
    },

    // Returns
    returns: {
        create: (data) => callTauri('returns_create', { data }),
        getAll: () => callTauri('returns_get_all'),
        getBySale: (saleId) => callTauri('returns_get_by_sale', { saleId }),
        getPendingReviews: () => callTauri('returns_get_pending_reviews'),
        approveItem: (itemId, notes) => callTauri('returns_approve_item', { itemId, notes }),
        rejectItem: (itemId, notes) => callTauri('returns_reject_item', { itemId, notes }),
        getApprovedItems: () => callTauri('returns_get_approved_items'),
    },

    // Supplier Returns
    supplierReturns: {
        create: (data) => callTauri('supplier_returns_create', { data }),
        getAll: () => callTauri('supplier_returns_get_all'),
        getBySupplier: (supplierId) =>
            callTauri('supplier_returns_get_by_supplier', { supplierId }),
    },

    // Discounts
    discounts: {
        create: (data) => callTauri('discounts_create', { data }),
        getAll: () => callTauri('discounts_get_all'),
        validate: (code, cartTotal) => callTauri('discounts_validate', { code, cartTotal }),
        delete: (id) => callTauri('discounts_delete', { id }),
    },

    // Purchase Orders
    purchaseOrders: {
        create: (data) => callTauri('purchase_orders_create', { data }),
        getAll: () => callTauri('purchase_orders_get_all'),
        getById: (id) => callTauri('purchase_orders_get_by_id', { id }),
        updateStatus: (id, status) => callTauri('purchase_orders_update_status', { id, status }),
        receiveItems: (id, items) => callTauri('purchase_orders_receive_items', { id, items }),
        delete: (id) => callTauri('purchase_orders_delete', { id }),
    },

    // Sync
    sync: {
        getStatus: () => callTauri('sync_get_status'),
        triggerSync: () => callTauri('sync_trigger_sync'),
        onStatusChange: (callback) => createEventListener('sync:statusChange', callback),
    },

    // License
    license: {
        activate: (email, password) => callTauri('license_activate', { email, password }),
        getStatus: () => callTauri('license_get_status'),
        deactivate: () => callTauri('license_deactivate'),
        getUsageSummary: () => callTauri('license_get_usage_summary'),
    },

    // Updater
    updater: {
        checkForUpdates: () => callTauri('updater_check_for_updates'),
        installUpdate: () => {
            callTauri('updater_install_update').catch(console.error);
        },
        onUpdateAvailable: (callback) => createEventListener('updater:update-available', callback),
        onUpdateDownloaded: (callback) =>
            createEventListener('updater:update-downloaded', callback),
        onDownloadProgress: (callback) =>
            createEventListener('updater:download-progress', callback),
        onError: (callback) => createEventListener('updater:error', callback),
    },
};
```

### 4.3 Drop-In Injection in Frontend Entry Point (`src/renderer/main.tsx`)

Update `src/renderer/main.tsx` to mount `tauriBridge` whenever running in Tauri:

```typescript
// src/renderer/main.tsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

import { isTauriEnvironment, tauriBridge } from './bridge/tauriBridge'
import { mockApi } from './lib/mockApi'

// Inject API Bridge: Tauri runtime -> Electron preload fallback -> Browser Mock API
if (isTauriEnvironment()) {
    window.electronAPI = tauriBridge
    console.info('🚀 Tauri API bridge initialized.')
} else if (!window.electronAPI) {
    console.warn('⚠️ Desktop API not found. Using Mock API for UI development.')
    window.electronAPI = mockApi
}

ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>
)
```

---

### 4.4 Tauri Backend Request Routing Architecture

#### Architecture Diagram
```
+-------------------------------------------------------------------------------+
|                             TAURI WEBVIEW2 WINDOW                             |
|                                                                               |
|  React Components / Pages / Redux Thunks                                      |
|       |                                                                       |
|       v                                                                       |
|  window.electronAPI (implemented by src/renderer/bridge/tauriBridge.ts)       |
|       |                                                                       |
|       +--> invoke('products_get_all', {})  [or invoke('ipc_invoke', ...)]     |
|       +--> listen('notification:received') [realtime push listener]           |
+---------------------------------------|---------------------------------------+
                                        | Tauri IPC Protocol
                                        v
+-------------------------------------------------------------------------------+
|                            TAURI RUST CORE (src-tauri)                        |
|                                                                               |
|  tauri::Builder invoke_handler                                                |
|       |                                                                       |
|       +---> Native Desktop Commands: print_receipt, updater, window controls  |
|       +---> App Service Dispatcher: IPC Router / Sidecar Process Channel      |
+---------------------------------------|---------------------------------------+
                                        | IPC Socket / Node Service Daemon
                                        v
+-------------------------------------------------------------------------------+
|                     LOCAL SERVICE LAYER & DATABASE ENGINE                     |
|                                                                               |
|  Prisma Client ORM + SQLite (prisma/dev.db)                                   |
|  14 Business Services (Auth, Products, Sales, Inventory, Discounts, Returns)  |
|  Zod Request Validation + TierEnforcement + Supabase PostgreSQL Sync          |
+-------------------------------------------------------------------------------+
```

#### Dual-Mode Dispatcher Implementation in Tauri (`src-tauri/src/main.rs`)

To support both explicit named commands and a single universal channel dispatcher, `src-tauri` registers:

```rust
// src-tauri/src/main.rs (snippet)
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{Manager, Emitter};
use serde::{Deserialize, Serialize};

mod commands;

#[tauri::command]
async fn ipc_invoke(
    channel: String,
    payload: Option<serde_json::Value>,
    app_handle: tauri::AppHandle,
) -> Result<serde_json::Value, String> {
    commands::dispatch_channel(&channel, payload, &app_handle).await
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            ipc_invoke,
            commands::auth_login,
            commands::auth_logout,
            commands::auth_verify,
            commands::auth_get_current_user,
            commands::auth_check_setup_required,
            commands::users_create,
            commands::users_get_all,
            commands::users_get_by_id,
            commands::users_update,
            commands::users_delete,
            commands::products_create,
            commands::products_get_all,
            commands::products_get_by_id,
            commands::products_update,
            commands::products_delete,
            commands::products_search,
            commands::categories_create,
            commands::categories_get_all,
            commands::categories_update,
            commands::categories_delete,
            commands::inventory_get_stock,
            commands::inventory_update_stock,
            commands::inventory_get_low_stock,
            commands::inventory_get_expiring,
            commands::inventory_get_defective,
            commands::inventory_get_all_with_details,
            commands::inventory_update_batch,
            commands::inventory_delete_batch,
            commands::inventory_process_batch_defect,
            commands::sales_create,
            commands::sales_get_all,
            commands::sales_get_by_id,
            commands::sales_void,
            commands::sales_get_by_date_range,
            commands::customers_create,
            commands::customers_get_all,
            commands::customers_get_by_id,
            commands::customers_update,
            commands::customers_delete,
            commands::customers_search,
            commands::suppliers_create,
            commands::suppliers_get_all,
            commands::suppliers_get_by_id,
            commands::suppliers_update,
            commands::suppliers_delete,
            commands::notifications_get_all,
            commands::notifications_get_unread,
            commands::notifications_mark_as_read,
            commands::notifications_mark_all_as_read,
            commands::notifications_get_unread_count,
            commands::dashboard_get_stats,
            commands::dashboard_get_recent_sales,
            commands::dashboard_get_alerts,
            commands::print_receipt,
            commands::returns_create,
            commands::returns_get_all,
            commands::returns_get_by_sale,
            commands::returns_get_pending_reviews,
            commands::returns_approve_item,
            commands::returns_reject_item,
            commands::returns_get_approved_items,
            commands::supplier_returns_create,
            commands::supplier_returns_get_all,
            commands::supplier_returns_get_by_supplier,
            commands::discounts_create,
            commands::discounts_get_all,
            commands::discounts_validate,
            commands::discounts_delete,
            commands::purchase_orders_create,
            commands::purchase_orders_get_all,
            commands::purchase_orders_get_by_id,
            commands::purchase_orders_update_status,
            commands::purchase_orders_receive_items,
            commands::purchase_orders_delete,
            commands::sync_get_status,
            commands::sync_trigger_sync,
            commands::license_activate,
            commands::license_get_status,
            commands::license_deactivate,
            commands::license_get_usage_summary,
            commands::updater_check_for_updates,
            commands::updater_install_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

---

## 5. Verification Method

To verify the bridge design and implementation independently:

1. **Type Soundness Verification**:
   - Inspect `src/renderer/bridge/tauriBridge.ts` against `src/shared/types/api.ts`.
   - Run TypeScript typecheck to verify that `tauriBridge` satisfies `ElectronAPI` without any missing property or mismatch:
     ```powershell
     npx tsc --noEmit
     ```
   - Success criterion: 0 errors; `tauriBridge: ElectronAPI` passes strict type checking.

2. **Frontend Call Compatibility Audit**:
   - Verify that all 27 files previously identified (e.g. `src/renderer/store/slices/productsSlice.ts`, `src/renderer/pages/ItemsPage.tsx`, `src/renderer/App.tsx`) require **0 edits**.
   - Search for any missed direct Electron imports:
     ```powershell
     rg "from 'electron'" src/renderer/
     rg "require\('electron'\)" src/renderer/
     ```
   - Success criterion: 0 occurrences found.

3. **Event Subscription Cycle Test**:
   - Instantiate `tauriBridge.notifications.onReceived((n) => {})`.
   - Immediately execute the returned unsubscribe callback:
     ```typescript
     const unsub = tauriBridge.notifications.onReceived(() => {});
     unsub();
     ```
   - Success criterion: Unsubscribe resolves cleanly without throwing and halts event propagation.

4. **Integration with Existing Test Suite**:
   - Ensure the existing E2E Node suite remains untouched and functional:
     ```powershell
     npm test
     ```
   - Success criterion: All 4 tiers of E2E tests continue executing cleanly against the underlying service layer.

5. **Invalidation Conditions**:
   - The bridge design is invalidated if any React page component or Redux slice fails to compile or requires changes to its calling syntax (`window.electronAPI.<namespace>.<method>`).
   - The bridge design is invalidated if an event hook in `App.tsx` throws during component mount/unmount due to an async cleanup mismatch.
