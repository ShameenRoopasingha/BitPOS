# Technical Exploration Handoff Report: Frontend UI, Client State & User-Facing CRUD Workflows

**Explorer**: teamwork_preview_explorer (Survey 3)  
**Date**: 2026-10-04  
**Project Root**: `E:/Bitgard/pos`  
**Working Directory**: `E:/Bitgard/pos/.agents/teamwork/explorer_survey_3`  
**Reference Document**: `E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md`

---

## 1. Observation

### 1.1 Project Structure, Build Scripts & Tooling
- **`package.json`**:
  - `dev`: `vite`
  - `build`: `tsc -b && vite build && electron-builder`
  - `build:web`: `vite build --config vite.config.web.ts`
  - `preview`: `vite preview`
  - **No automated test script**: Neither Jest nor Vitest is present in `package.json` `scripts` or dependencies.
- **TypeScript Build Error**: Running `npx tsc -p tsconfig.json --noEmit` exited with code 1:
  ```
  src/renderer/lib/mockApi.ts(181,5): error TS2741: Property 'processBatchDefect' is missing in type '{ getStock: (productId: string) => Promise<{ success: true; data: Inventory | undefined; }>; updateStock: () => Promise<{ success: true; }>; getLowStock: () => Promise<...>; ... 4 more ...; deleteBatch: () => Promise<...>; }' but required in type '{ getStock: (productId: string) => Promise<ApiResponse<Inventory>>; updateStock: (productId: string, quantity: number, batchData?: UpdateStockInput | undefined) => Promise<...>; ... 6 more ...; processBatchDefect: (batchId: string, action: "DUMP" | "RETURN", quantity: number, reason: string) => Promise<...>; }'.
  src/renderer/lib/mockApi.ts(233,31): error TS2322: Type 'Promise<{ success: true; data: { totalSales: number; todaySales: number; totalProducts: number; lowStockCount: number; expiringCount: number; expiredCount: number; totalCustomers: number; }; }>' is not assignable to type 'Promise<ApiResponse<DashboardStats>>'.
    Property 'todaySalesCount' is missing in type '{ totalSales: number; todaySales: number; totalProducts: number; lowStockCount: number; expiringCount: number; expiredCount: number; totalCustomers: number; }' but required in type 'DashboardStats'.
  ```
  Because `package.json` line 8 defines `"build": "tsc -b && vite build && electron-builder"`, production builds fail during `tsc -b`.

---

### 1.2 Checkout, Cart & POS CRUD (`SalesPage.tsx` & `cartSlice.ts`)

#### Observation 1.2.1: LOOSE Product Quantity Clamping & Integer Validation
- In `src/renderer/store/slices/cartSlice.ts` line 72:
  ```ts
  updateQuantity: (state, action: PayloadAction<{ productId: string; quantity: number }>) => {
      const item = state.items.find((item) => item.product.id === action.payload.productId)
      if (item) {
          item.quantity = Math.max(1, action.payload.quantity)
  ```
- In `src/shared/schemas/index.ts` lines 99–104:
  ```ts
  export const SaleItemInputSchema = z.object({
      productId: z.string().uuid('Invalid product ID'),
      quantity: z.number().int().positive('Quantity must be positive'),
      price: z.number().positive('Price must be positive'),
      discount: z.number().nonnegative().optional(),
  })
  ```
- In `src/shared/types/api.ts` lines 32–33, products have `sellType: 'PACKAGED' | 'LOOSE'` and `unitOfMeasure: 'pcs' | 'kg' | 'g' | 'L' | 'mL'`. `Math.max(1, ...)` forces quantity to at least 1, and `SaleItemInputSchema` enforces `z.number().int()`, preventing sales of fractional quantities (e.g. 0.5 kg of apples or 1.5 L of liquid).

#### Observation 1.2.2: Negative Item & Cart Totals Allowed
- In `src/renderer/store/slices/cartSlice.ts` lines 35–39:
  ```ts
  function recalculateTotals(state: CartState): void {
      state.subtotal = state.items.reduce((sum, item) => sum + item.total, 0)
      state.tax = state.subtotal * state.taxRate
      state.total = state.subtotal + state.tax - state.discount
  }
  ```
- In `src/renderer/store/slices/cartSlice.ts` lines 51, 73, 82:
  ```ts
  existingItem.total = (existingItem.price * existingItem.quantity) - existingItem.discount
  ```
  Neither `item.total` nor `state.total` is clamped to zero (`Math.max(0, ...)`). Applying a discount greater than line item subtotal or sale subtotal causes negative invoice totals.

#### Observation 1.2.3: Tax Configuration Inconsistency & Ignored `taxInclusive`
- In `src/renderer/store/slices/cartSlice.ts` line 30:
  ```ts
  taxRate: 0.1, // 10% default
  ```
- In `src/renderer/store/slices/settingsSlice.ts` lines 59–60:
  ```ts
  taxRate: parsed.taxRate ?? 0,
  taxInclusive: parsed.taxInclusive ?? false,
  ```
- In `src/renderer/pages/SalesPage.tsx` lines 150–152:
  ```ts
  useEffect(() => {
      dispatch(setTaxRate(taxRate / 100))
  }, [taxRate, dispatch])
  ```
- In `src/main/services/sale.service.ts` lines 98–99:
  ```ts
  const taxAmount = subtotal * data.tax
  const total = subtotal + taxAmount - (data.discount ?? 0)
  ```
  `settingsSlice` has a `taxInclusive` boolean setting configured on `SettingsPage.tsx` lines 282–295. However, neither `cartSlice`, `SalesPage`, nor `sale.service.ts` ever checks `taxInclusive`. Tax is unconditionally added on top of subtotal, ignoring user tax inclusion preferences.

#### Observation 1.2.4: Zero-Price Promo Items Rejected
- In `src/shared/schemas/index.ts` line 102:
  ```ts
  price: z.number().positive('Price must be positive')
  ```
  Checkout fails if any legitimate zero-dollar promotional or gift item is included.

#### Observation 1.2.5: Promo Code Discount Not Recalculated on Cart Modifications
- In `src/renderer/pages/SalesPage.tsx` lines 321–326:
  ```ts
  const result = await window.electronAPI.discounts.validate(promoCode.trim(), cart.subtotal)
  if (result.valid && result.discountAmount) {
      dispatch(setDiscount(result.discountAmount))
  ```
  `result.discountAmount` is applied as a fixed flat discount to `cart.discount`. If items are subsequently removed, the flat discount is not invalidated, allowing discounts larger than the remaining cart subtotal.

---

### 1.3 Product Catalog & Category CRUD (`ItemsPage.tsx` & `ProductService`)

#### Observation 1.3.1: Product Cost Validation Discrepancy Prevents Creation
- In `src/renderer/pages/ItemsPage.tsx` lines 179–189:
  ```ts
  const validateForm = (): boolean => {
      const errors: Partial<ProductForm> = {}
      if (!formData.name.trim()) errors.name = 'Name is required'
      if (!formData.sku.trim()) errors.sku = 'SKU is required'
      if (!formData.price || parseFloat(formData.price) <= 0) errors.price = 'Valid price is required'
      if (!formData.categoryId) errors.categoryId = 'Category is required'
      setFormErrors(errors)
      return Object.keys(errors).length === 0
  }
  ```
- In `src/renderer/pages/ItemsPage.tsx` line 202:
  ```ts
  cost: formData.cost ? parseFloat(formData.cost) : 0,
  ```
- In `src/shared/schemas/index.ts` line 47:
  ```ts
  cost: z.number().positive('Cost must be positive'),
  ```
  When the user leaves the optional-looking Cost field empty or sets 0, `formData.cost` defaults to `0`. The client form validation allows submission, but the backend rejects it with `"Cost must be positive"`. The creation operation fails with a toast error.

#### Observation 1.3.2: `sellType` and `unitOfMeasure` Dropped on Creation
- In `src/renderer/pages/ItemsPage.tsx` lines 205–206, the client form collects `sellType` and `unitOfMeasure`.
- In `src/shared/schemas/index.ts` lines 42–52, `CreateProductSchema` does not include `sellType` or `unitOfMeasure`.
- In `src/main/services/product.service.ts` lines 66–75:
  ```ts
  const product = await prisma.product.create({
      data: {
          sku: data.sku,
          name: data.name,
          description: data.description,
          price: data.price,
          cost: data.cost,
          categoryId: data.categoryId,
          supplierId: data.supplierId,
      },
  ```
  `prisma.product.create` omits `sellType` and `unitOfMeasure`. Both fields unconditionally default to `"PACKAGED"` and `"pcs"` in SQLite (`prisma/schema.prisma:83-84`), disregarding user input.

#### Observation 1.3.3: `minStock` Editing Ignored on Product Update
- In `src/renderer/pages/ItemsPage.tsx` line 204:
  ```ts
  minStock: parseInt(formData.minStock) || 10,
  ```
- In `src/shared/schemas/index.ts` lines 54–63 (`UpdateProductSchema`) and `src/main/services/product.service.ts` lines 146–158:
  `UpdateProductSchema` does not contain `minStock`. `ProductService.update` performs `prisma.product.update({ where: { id }, data })`. Since `minStock` resides on the related `Inventory` table, updates submitted from `ItemsPage` do not update `Inventory.minStock`.

#### Observation 1.3.4: Complete Absence of Category CRUD Management
- In `src/renderer/pages/ItemsPage.tsx` line 85: categories are only fetched via `window.electronAPI.categories.getAll()`.
- Category creation is only called in `ItemsPage.tsx` line 408 inside CSV parsing (`handleFileUpload`).
- There is no UI component, button, dialog, or page in the application where a user can create, edit, or delete a Category.

#### Observation 1.3.5: Redundant File in Source Control
- In `src/renderer/pages/`: `SettingsPage.tsx_reversed` (39.7 KB, 691 lines) is a duplicate/stale file committed directly in the pages directory.

---

### 1.4 Customer Management CRUD (`CustomersPage.tsx` & `customersSlice.ts`)

#### Observation 1.4.1: Redux `customersSlice` Completely Bypassed Causing Stale UI
- In `src/renderer/store/slices/customersSlice.ts`: A complete Redux slice with `fetchCustomers`, `searchCustomers`, `customerAdded`, `customerUpdated`, and `customerRemoved` is implemented and included in `store/index.ts`.
- Ripgrep search for `fetchCustomers` across `src/`: Found only in `customersSlice.ts`.
- In `src/renderer/pages/CustomersPage.tsx` lines 44, 69:
  ```ts
  const [customers, setCustomers] = useState<Customer[]>([])
  ...
  const result = await window.electronAPI.customers.getAll()
  if (result.success) setCustomers(result.data || [])
  ```
- In `src/renderer/pages/SalesPage.tsx` lines 56, 184:
  ```ts
  const [customers, setCustomers] = useState<Customer[]>([])
  ...
  const result = await window.electronAPI.customers.getAll()
  if (result.success) setCustomers(result.data || [])
  ```
  Neither page dispatches or reads from `customersSlice`. Modifying or adding a customer on `CustomersPage` does not update the customer cache on `SalesPage`.

#### Observation 1.4.2: TierGate Blocks STARTER Tier Customer Management
- In `src/shared/config/tierConfig.ts` line 27:
  ```ts
  STARTER: {
      maxProducts: 50,
      maxUsers: 1,
      maxCustomers: 50,
  ```
- In `src/renderer/pages/CustomersPage.tsx` line 280:
  ```tsx
  <TierGate requiredTier={['PRO', 'ENTERPRISE']} featureName="Customer Management">
  ```
  STARTER tier subscribers are granted up to 50 customers, but `CustomersPage.tsx` renders an "Upgrade Required" lock screen for anyone not on PRO or ENTERPRISE.

---

### 1.5 Inventory & Batch Adjustments (`InventoryPage.tsx` & `PendingReviewsSection.tsx`)

#### Observation 1.5.1: Inventory Table Left Stale After Defect Processing
- In `src/renderer/pages/InventoryPage.tsx` lines 320–328:
  ```ts
  if (result.success) {
      toast.success(`Batch processed successfully`)
      setProcessBatch(null)
      const response = await window.electronAPI.inventory.getStock(selectedInventory!.productId)
      if (response.success && response.data) {
          setSelectedInventory(response.data)
      }
      dispatch(fetchProducts())
  }
  ```
  `handleProcessSubmit` updates `selectedInventory`, but does not call `loadInventory()`. The main `DataTable` showing inventory quantities retains outdated stock counts.

#### Observation 1.5.2: Product Stock Stale After Review Rejection
- In `src/renderer/components/inventory/PendingReviewsSection.tsx` lines 68–74:
  ```ts
  const result = await window.electronAPI.returns.rejectItem(itemId, notes)
  if (result.success) {
      toast.success('Item rejected - restored to inventory')
      fetchPendingReviews()
  ```
  The backend restores the rejected return item back to inventory stock, but `PendingReviewsSection` never dispatches `fetchProducts()` or notifies `InventoryPage`. Product stock remains stale in Redux.

#### Observation 1.5.3: Stock Tab Stale After Supplier Return
- In `src/renderer/components/inventory/SupplierReturnsSection.tsx` lines 166–167:
  `handleProcessReturn` calls `dispatch(fetchProducts())`, but does not invoke `StockManagement`'s `loadInventory()`. Returning items to suppliers leaves the Stock Management tab with stale batch quantities.

---

### 1.6 Sales History, Voiding & Return Management (`ReturnsSection.tsx` & `ReportsPage.tsx`)

#### Observation 1.6.1: Missing Sales History / Voiding UI
- In `src/shared/types/api.ts` line 542: `sales.void: (id: string) => Promise<ApiResponse<Sale>>`.
- Ripgrep search for `sales.void` across `src/renderer`: 0 results outside `mockApi.ts`.
- There is no page or interface in the frontend for cashiers or managers to view historical completed sales or initiate a void transaction.

#### Observation 1.6.2: Missing Return Tracking Allows Multiple Full Refunds
- In `src/renderer/components/sales/ReturnsSection.tsx` lines 56–60, 231–234:
  `item.returnQuantity` is capped against `item.quantity` (the original sale quantity). It does not query existing returns (`returns.getBySale(sale.id)`), allowing operators to process full returns repeatedly for the same invoice.
- In `src/main/services/return.service.ts` lines 88–100, there is no validation against previously returned quantities for `data.saleId`.

#### Observation 1.6.3: Unhandled Sale Status `'PARTIALLY_RETURNED'`
- In `src/main/services/return.service.ts` line 145:
  `data: { status: 'PARTIALLY_RETURNED' }`
- In `src/shared/types/api.ts` line 131:
  `export type SaleStatus = 'COMPLETED' | 'VOIDED' | 'PENDING'`
- In `src/shared/schemas/index.ts` line 11:
  `export const SaleStatusSchema = z.enum(['COMPLETED', 'VOIDED', 'PENDING'])`
  `'PARTIALLY_RETURNED'` is missing from TypeScript types and Zod schemas.

#### Observation 1.6.4: Broken ApexCharts Selector in `ReportsPage.tsx`
- In `src/renderer/pages/ReportsPage.tsx` line 8:
  `import Chart from 'react-apexcharts'`
- In `src/renderer/pages/ReportsPage.tsx` lines 164–165:
  ```ts
  const chartSvg = printRef.current.querySelector('.recharts-wrapper svg')
  const chartHtml = chartSvg ? chartSvg.outerHTML : ''
  ```
  ApexCharts does not contain `.recharts-wrapper`. `chartSvg` evaluates to `null`, preventing the analytics chart from printing.

---

### 1.7 Users, Setup & System Settings (`SetupPage.tsx`, `UsersPage.tsx`, `SettingsPage.tsx`)

#### Observation 1.7.1: Offline Initial Setup Fails Due to Tier Check
- In `src/renderer/pages/SetupPage.tsx` lines 28–34: Calls `window.electronAPI.users.create` to create the initial admin user.
- In `src/main/controllers/index.ts` line 85:
  `const check = await TierEnforcementService.canCreateUser()`
- In `src/main/services/tierEnforcement.service.ts` lines 28–29:
  ```ts
  const status = await LicenseService.getInstance().getCurrentStatus();
  if (!status.isActive) return { allowed: false, reason: 'No active subscription.' };
  ```
  On a fresh offline installation, `status.isActive` is false. `SetupPage` claims "No internet required", but the user creation request is rejected with `"No active subscription."`.

#### Observation 1.7.2: Admin Self-Deactivation / Self-Deletion
- In `src/renderer/pages/UsersPage.tsx` lines 108–120 and 176–195:
  There is no check comparing `user.id` against `currentUser.id`. An admin can deactivate or delete their own active account, immediately locking themselves out.

#### Observation 1.7.3: Missing Password Length Validation on Users Page
- In `src/renderer/pages/UsersPage.tsx` line 129:
  `if (!formData.password && !editingUser) errors.password = 'Password is required'`
  No check for `password.length >= 6`. Entering a password shorter than 6 characters passes client validation but triggers a backend Zod rejection.

#### Observation 1.7.4: Unimplemented UI for Purchase Orders & Promo Codes
- `ElectronAPI.purchaseOrders` (`create`, `getAll`, `getById`, `updateStatus`, `receiveItems`, `delete`) and `ElectronAPI.discounts` (`create`, `getAll`, `delete`) exist in `src/shared/types/api.ts`, but have no corresponding UI components in `src/renderer`.

#### Observation 1.7.5: Notification Dropdown Disappears After 3 Seconds
- In `src/renderer/components/notifications/NotificationDropdown.tsx` lines 27, 49–56:
  `AUTO_CLOSE_DELAY = 3000` automatically triggers `onClose()` after 3 seconds on mount unless the user happens to hover over it immediately.

---

## 2. Logic Chain

```
[Observation 1.1: tsc compilation failure in mockApi.ts]
   │
   └──► TS2741 (processBatchDefect missing) & TS2322 (todaySalesCount missing)
          │
          └──► Cause: ElectronAPI & DashboardStats interfaces were extended without updating mockApi.ts
                 │
                 └──► Impact: Production build ("npm run build" -> tsc -b) breaks immediately

[Observation 1.2.1: cartSlice clamps qty >= 1; SaleItemInputSchema enforces z.number().int()]
   │
   └──► Product schema supports sellType: 'LOOSE' and unitOfMeasure: 'kg'|'g'|'L'
          │
          └──► Conflict: Fractional purchases (e.g. 0.25 kg) are clamped to 1 in UI or rejected by Zod
                 │
                 └──► Impact: Core grocery/bulk retail checkout workflow broken for loose items

[Observation 1.2.2: cartSlice arithmetic allows unconstrained negative totals]
   │
   └──► item.total = (price * qty) - discount; state.total = subtotal + tax - discount
          │
          └──► No Math.max(0, ...) boundary enforcement
                 │
                 └──► Impact: Cashier input errors lead to negative invoices and invalid ledger entries

[Observation 1.2.3: settingsSlice defines taxInclusive; cartSlice/sale.service ignore it]
   │
   └──► cartSlice hardcodes 10% default; SalesPage pushes taxRate / 100
          │
          └──► Neither client nor backend checks taxInclusive toggle
                 │
                 └──► Impact: Stores operating in tax-inclusive jurisdictions overcharge customers

[Observation 1.3.1: ItemsPage sends cost=0; CreateProductSchema requires cost.positive()]
   │
   └──► ItemsPage validateForm() does not validate cost
          │
          └──► If cost field left empty or 0, productData.cost is 0
                 │
                 └──► Impact: Users cannot create products without cost price; form submission fails

[Observation 1.3.2: ProductService.create omits sellType, unitOfMeasure, barcode]
   │
   └──► ItemsPage sends sellType and unitOfMeasure
          │
          └──► CreateProductSchema drops them; ProductService.create omits them from Prisma write
                 │
                 └──► Impact: Products always save as PACKAGED / pcs regardless of user selection

[Observation 1.4.1 & 1.4.2: customersSlice bypassed; CustomersPage gated for STARTER]
   │
   └──► TierConfig allocates STARTER 50 customers; CustomersPage wraps with TierGate(['PRO', 'ENTERPRISE'])
          │
          └──► STARTER users cannot view/create customers; SalesPage and CustomersPage use independent useState
                 │
                 └──► Impact: Paying STARTER users locked out; customer edits on CustomersPage do not reflect on POS

[Observation 1.5.1, 1.5.2, 1.5.3: Stock adjustments do not trigger parent list reload]
   │
   └──► Defect dumping, return rejections, and supplier returns omit loadInventory() calls
          │
          └──► Impact: Stock management tables display stale quantities until hard refresh

[Observation 1.6.1 & 1.6.2: Missing Sales History page & unbounded return quantities]
   │
   └──► ReturnsSection resets item.returnQuantity to original sale quantity without checking prior returns
          │
          └──► sales.void has no UI entry point; return.service sets status to 'PARTIALLY_RETURNED' (not in enum)
                 │
                 └──► Impact: Cashiers can issue duplicate returns; sales cannot be voided; status typing violated

[Observation 1.7.1: Offline SetupPage calls users.create -> TierEnforcementService.canCreateUser]
   │
   └──► TierEnforcementService checks status.isActive; false on fresh offline install
          │
          └──► Impact: Offline first-launch setup blocked; users cannot initialize the app without cloud activation
```

---

## 3. Caveats

- **Scope Boundary**: This investigation was strictly read-only. No application files or database migrations were modified.
- **Backend IPC Verification**: Backend services were inspected only in the context of their integration with client contracts, schemas, and state synchronization. Database constraints in PostgreSQL/Supabase were not directly tested live.
- **Assumptions**: We assume the offline-first design intends for users to create an initial SHOP_OWNER account without prior online license validation, as explicitly promised in `SetupPage.tsx` ("No internet required").

---

## 4. Conclusion

The POS frontend exhibits solid UI design (Tailwind, Radix UI, Framer Motion) but suffers from **critical client-side state inconsistencies**, **schema/UI validation mismatches**, and **gaps in core retail CRUD workflows**.

### Key Root Causes Identified:
1. **Contract Incoherence in `mockApi.ts`**: Breaks TypeScript compilation (`tsc -b`).
2. **First-Launch Deadlock**: `SetupPage.tsx` blocked by `TierEnforcementService.canCreateUser()`.
3. **Flawed Loose-Item Model**: Integer-only validation and `Math.max(1, ...)` clamp in `cartSlice` prevent fractional weights/quantities.
4. **Validation Mismatch on Cost**: `ItemsPage.tsx` cost input defaults to 0 and fails backend `positive()` check.
5. **Dropped Schema Fields**: `sellType` and `unitOfMeasure` dropped during product creation.
6. **TierGate Misconfiguration**: STARTER plan users (quota 50) locked out of `CustomersPage`.
7. **Dead Redux Slices**: `customersSlice` completely unused; local component state creates desynchronized caches.
8. **Missing Retail Workflows**: No Sales History/Void UI, no Category CRUD UI, no Purchase Order UI, no Promo Code management UI.
9. **Stale Stock State**: Inventory adjustments, defect processing, and return rejections fail to synchronize stock across views.
10. **Duplicate Return Vulnerability**: `ReturnsSection.tsx` lacks previous return quantity subtraction.

---

## 5. Verification Method

### 5.1 Independent Reproduction Steps

#### Test 1: TypeScript Build Verification
Run in project root:
```powershell
npx tsc -p tsconfig.json --noEmit
```
**Expected Failure**: Fails with `TS2741` and `TS2322` in `src/renderer/lib/mockApi.ts`.

#### Test 2: Product Creation Validation Bug
1. Open `ItemsPage.tsx`.
2. Click "Add Product".
3. Fill Name: "Test Item", SKU: "TEST-001", Price: "10.00", Category: any valid category. Leave "Cost Price" blank.
4. Submit form.
5. **Expected Result**: Backend validation rejection toast: `"Cost must be positive"`.

#### Test 3: Loose Product Cart Clamp Bug
1. Inspect `src/renderer/store/slices/cartSlice.ts:72`.
2. Dispatch `updateQuantity({ productId: "prod-1", quantity: 0.5 })`.
3. **Expected Result**: `item.quantity` becomes `1` due to `Math.max(1, ...)`.

#### Test 4: STARTER TierGate Lockout
1. Inspect `src/renderer/pages/CustomersPage.tsx:280`.
2. Set license tier to `STARTER`.
3. Navigate to `/customers`.
4. **Expected Result**: "Upgrade Required" screen renders despite `tierConfig.ts` allocating 50 customers to STARTER.

#### Test 5: ApexCharts Print Selector in Reports
1. Inspect `src/renderer/pages/ReportsPage.tsx:164`.
2. Observe selector `printRef.current.querySelector('.recharts-wrapper svg')`.
3. **Expected Result**: Evaluates to `null`; report prints without the chart.

### 5.2 Recommended Fix Matrix

| File Path | Lines | Recommended Fix |
|---|---|---|
| `src/renderer/lib/mockApi.ts` | 181, 233 | Implement `processBatchDefect: async () => ({ success: true })` on inventory mock, and add `todaySalesCount: todaySales.length` to `dashboard.getStats()`. |
| `src/main/services/tierEnforcement.service.ts` | 27–44 | Allow user creation if `currentCount === 0` (initial bootstrap), regardless of active license. |
| `src/renderer/store/slices/cartSlice.ts` | 72, 35–39 | Remove `Math.max(1, ...)` or use `Math.max(0.001, ...)`; clamp `total` and `item.total` to `>= 0`. |
| `src/shared/schemas/index.ts` | 47, 101, 102 | Change `cost` in `CreateProductSchema` to `z.number().nonnegative()`; change `quantity` in `SaleItemInputSchema` to `z.number().positive()` (supporting decimals); allow price `>= 0`. |
| `src/shared/schemas/index.ts` & `product.service.ts` | 42–52, 66–75 | Add `sellType`, `unitOfMeasure`, and `barcode` to `CreateProductSchema` and include them in `prisma.product.create`. |
| `src/renderer/pages/CustomersPage.tsx` | 280 | Update `requiredTier` to `['STARTER', 'PRO', 'ENTERPRISE']`. |
| `src/renderer/pages/CustomersPage.tsx` & `SalesPage.tsx` | Multiple | Connect to Redux `customersSlice` (`fetchCustomers`) instead of isolated local state. |
| `src/renderer/pages/InventoryPage.tsx` | 320–328 | Add `loadInventory()` call in `handleProcessSubmit`. |
| `src/renderer/components/inventory/PendingReviewsSection.tsx` | 55, 71 | Dispatch `fetchProducts()` upon return approval or rejection. |
| `src/renderer/pages/ReportsPage.tsx` | 164 | Change querySelector to `.apexcharts-canvas svg` or ApexCharts export API. |
| `src/renderer/components/sales/ReturnsSection.tsx` | 56–60 | Subtract already-returned quantities fetched via `returns.getBySale(sale.id)` from available return quantity. |
| `src/renderer/components/notifications/NotificationDropdown.tsx` | 27, 49–56 | Remove 3-second auto-close timer; close only on outside click or navigation. |
| `src/renderer/pages/SettingsPage.tsx_reversed` | 1–691 | Delete stale duplicate file. |
