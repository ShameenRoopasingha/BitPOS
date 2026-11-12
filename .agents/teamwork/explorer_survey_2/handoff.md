# Backend APIs, Endpoints, Controllers, and Business Services Investigation Report

**Author**: `explorer_survey_2` (teamwork_preview_explorer)  
**Date**: 2026-10-04  
**Project**: POS & IMS (`E:/Bitgard/pos`)  
**Scope**: All backend routes, IPC channels, controllers, business logic services, schema validation layers, database mutations, and offline sync.

---

## 1. Observation

Direct code inspections, schema reviews, and compiler runs across `E:/Bitgard/pos` revealed the following technical facts and code lines:

### Observation 1: Crash in `InventoryService.getLowStock` from Undefined `fields` Access
- **File**: `E:/Bitgard/pos/src/main/services/inventory.service.ts`, lines 128-156
- **Code**:
  ```ts
  static async getLowStock(): Promise<ApiResponse<Inventory[]>> {
      try {
          const prisma = getPrismaClient()
          const lowStock = await prisma.inventory.findMany({
              where: {
                  quantity: { lte: prisma.inventory.fields.minStock },
              },
              include: {
                  product: true,
                  batches: true,
              },
          })

          // Manual filter since Prisma doesn't support field comparison directly
          const inventories = await prisma.inventory.findMany({
              include: {
                  product: true,
                  batches: true,
              },
          })

          const filtered = inventories.filter((inv) => inv.quantity <= inv.minStock)
          return { success: true, data: filtered.map(this.mapInventory) }
      } catch (error) {
          console.error('Get low stock error:', error)
          return { success: false, error: 'Failed to fetch low stock items' }
      }
  }
  ```
- **Observed Behavior**: `prisma.inventory.fields` does not exist on PrismaClient instances in this version/setup (`undefined`). Accessing `prisma.inventory.fields.minStock` throws `TypeError: Cannot read properties of undefined (reading 'minStock')`. The exception is caught by the enclosing `catch` block on line 152, returning `{ success: false, error: 'Failed to fetch low stock items' }` on 100% of calls. Lines 142–151 are unreachable dead code.

---

### Observation 2: Inventory Stock Erasure via `recalculateTotalQuantity`
- **Files**:
  - `E:/Bitgard/pos/src/main/services/inventory.service.ts`, lines 86-109, 511-535
  - `E:/Bitgard/pos/src/main/services/product.service.ts`, lines 82-89
  - `E:/Bitgard/pos/src/main/services/sale.service.ts`, lines 126-147
  - `E:/Bitgard/pos/src/main/services/purchaseOrder.service.ts`, lines 144-155
- **Code in `recalculateTotalQuantity`** (`inventory.service.ts`:511-527):
  ```ts
  private static async recalculateTotalQuantity(inventoryId: string): Promise<void> {
      const prisma = getPrismaClient()
      const batches = await prisma.inventoryBatch.findMany({
          where: {
              inventoryId,
              status: { in: ['GOOD', 'EXPIRING_SOON'] }
          }
      })
      const totalQuantity = batches.reduce((sum, b) => sum + b.quantity, 0)
      const updated = await prisma.inventory.update({
          where: { id: inventoryId },
          data: { quantity: totalQuantity },
          include: { product: true }
      })
      ...
  }
  ```
- **Code in `ProductService.create`** (`product.service.ts`:82-89):
  ```ts
  await prisma.inventory.create({
      data: {
          productId: product.id,
          quantity: data.initialStock ?? 0,
          minStock: data.minStock ?? 10,
      },
  })
  ```
- **Code in `SaleService.create`** (`sale.service.ts`:127-136):
  ```ts
  for (const item of data.items) {
      const inventory = await prisma.inventory.findUnique({
          where: { productId: item.productId },
      })
      if (inventory) {
          const newQuantity = inventory.quantity - item.quantity
          await prisma.inventory.update({
              where: { id: inventory.id },
              data: { quantity: newQuantity },
          })
  ```
- **Observed Behavior**:
  1. `ProductService.create` sets `inventory.quantity = data.initialStock`, but inserts **no** `InventoryBatch`.
  2. `InventoryService.updateStock(productId, quantity)` without `batchData` modifies `inventory.quantity` then immediately calls `this.recalculateTotalQuantity(inventory.id)`.
  3. `recalculateTotalQuantity` queries `inventoryBatch`. If no batches exist for this product, `batches` is empty, `totalQuantity = 0`, and `inventory.quantity` is wiped to `0`!
  4. When `SaleService.create` executes, it deducts from `inventory.quantity`, but makes zero updates to `InventoryBatch`. The next time `checkExpiringItems()`, `updateStock()`, or `recalculateTotalQuantity()` runs, `inventory.quantity` is overwritten back to the pre-sale sum of batches, completely reversing the sale deduction!
  5. In `PurchaseOrderService.receiveItems`, receiving items increments `inventory.quantity` without creating batches, which gets wiped on subsequent batch recalculation.

---

### Observation 3: Uncaught `ZodError` Exceptions in Controllers Causing IPC Promise Rejection
- **File**: `E:/Bitgard/pos/src/main/controllers/index.ts`, lines 88, 101, 116, 129, 145, 154, 205, 232, 245, 264, 277
- **Code**:
  ```ts
  ipcMain.handle(IPC_CHANNELS.USERS_CREATE, async (_, data) => {
      ...
      const validatedData = CreateUserSchema.parse(data)
      return UserService.create(validatedData)
  })
  ipcMain.handle(IPC_CHANNELS.PRODUCTS_CREATE, async (_, data) => {
      ...
      const validatedData = CreateProductSchema.parse(data)
      return ProductService.create(validatedData)
  })
  ipcMain.handle(IPC_CHANNELS.SALES_CREATE, async (_, data) => {
      const validatedData = CreateSaleSchema.parse(data)
      return SaleService.create(validatedData)
  })
  ```
- **Observed Behavior**: None of the `.parse()` calls are enclosed in `try/catch`. When invalid payloads arrive (e.g. password < 6 chars, non-positive price, invalid email, non-UUID id), Zod throws a `ZodError`. Because the controller doesn't handle it, the IPC handler promise rejects, triggering uncaught rejection handlers or general IPC invocation failures in the frontend.

---

### Observation 4: Foreign Key Violation `P2003` on Deleting Referenced Records (Hard Delete Flaw)
- **Files**:
  - `E:/Bitgard/pos/src/main/services/user.service.ts`, lines 165-184
  - `E:/Bitgard/pos/src/main/services/customer.service.ts`, lines 105-118
  - `E:/Bitgard/pos/src/main/services/product.service.ts`, lines 170-195
  - `E:/Bitgard/pos/src/main/services/supplier.service.ts`, lines 92-113
  - `E:/Bitgard/pos/prisma/schema.prisma`
- **Code in `user.service.ts`**:
  ```ts
  static async delete(id: string): Promise<ApiResponse<boolean>> {
      try {
          const prisma = getPrismaClient()
          const user = await prisma.user.findUnique({ where: { id } })
          if (user?.role === 'SHOP_OWNER') {
              return { success: false, error: 'Cannot delete the Shop Owner account.' }
          }
          await prisma.user.delete({ where: { id } })
          return { success: true, data: true }
      } catch (error) {
          console.error('Delete user error:', error)
          return { success: false, error: 'Failed to delete user' }
      }
  }
  ```
- **Observed Behavior**:
  1. `schema.prisma` defines `deletedAt DateTime?` on all main entities to support soft delete.
  2. However, services invoke hard deletes (`prisma.user.delete`, `prisma.customer.delete`, `prisma.product.delete`, `prisma.supplier.delete`).
  3. `Sale.userId` references `User.id` without `onDelete: Cascade` or `SetNull`. Deleting any user who has processed a sale triggers Prisma `P2003` constraint failure.
  4. `Sale.customerId` references `Customer.id` without cascade. Deleting any customer who has purchase history triggers `P2003`.
  5. `SaleItem.productId`, `ReturnItem.productId`, `SupplierReturnItem.productId`, `PurchaseOrderItem.productId` reference `Product.id` without cascade. Deleting any sold or returned product triggers `P2003`.
  6. `ProductService.delete` executes `prisma.inventory.deleteMany({ where: { productId: id } })`. If `InventoryBatch` rows exist for that inventory, foreign key `InventoryBatch.inventoryId` fails with `P2003`.
  7. `SupplierService.delete` checks `productCount > 0`, but does not check `PurchaseOrder` or `SupplierReturn`, which also foreign-key reference `Supplier.id`.

---

### Observation 5: Missing Soft Delete Filters in `getAll` and Queries
- **Files**:
  - `E:/Bitgard/pos/src/main/services/user.service.ts`, lines 58-80
  - `E:/Bitgard/pos/src/main/services/product.service.ts`, lines 101-121
  - `E:/Bitgard/pos/src/main/services/category.service.ts`, lines 36-56
  - `E:/Bitgard/pos/src/main/services/customer.service.ts`, lines 56-68
  - `E:/Bitgard/pos/src/main/services/supplier.service.ts`, lines 44-56
  - `E:/Bitgard/pos/src/main/services/sale.service.ts`, lines 160-179
  - `E:/Bitgard/pos/src/main/services/auth.service.ts`, lines 13-24
- **Observed Behavior**: In all the above services, `findMany` queries do not include `{ where: { deletedAt: null } }`. Only `DiscountService.getAll` and `PurchaseOrderService.getAll` filter `deletedAt: null`. Soft-deleted entities remain visible in lists. Furthermore, `AuthService.login` allows soft-deleted users to authenticate as long as `isActive: true`.

---

### Observation 6: Missing Validation on Key Mutation Endpoints
- **File**: `E:/Bitgard/pos/src/main/controllers/index.ts`
- **Lines**:
  - Line 169: `INVENTORY_UPDATE_STOCK`: passes raw `batchData` without `UpdateStockSchema.parse`
  - Line 189: `INVENTORY_UPDATE_BATCH`: passes raw `data` without schema
  - Line 197: `INVENTORY_PROCESS_BATCH_DEFECT`: passes raw `action`, `quantity`, `reason` without schema
  - Line 369: `RETURNS_CREATE`: passes raw `data` without schema
  - Line 400: `SUPPLIER_RETURNS_CREATE`: passes raw `data` without schema
  - Line 415: `discounts:create`: passes raw `data` without schema
  - Line 437: `purchaseOrders:create`: passes raw `data` without schema
  - Line 456: `purchaseOrders:receiveItems`: passes raw `items` without schema
- **Observed Behavior**: These endpoints accept arbitrary objects. Negative quantities, non-existent entity IDs, invalid date formats, and empty strings are passed into business logic and database operations without validation.

---

### Observation 7: Schema Stripping & Validation Rejection on Products and Customers
- **Files**:
  - `E:/Bitgard/pos/src/shared/schemas/index.ts`, lines 42-64, 118-134
  - `E:/Bitgard/pos/src/renderer/pages/ItemsPage.tsx`, lines 197-208
  - `E:/Bitgard/pos/src/renderer/pages/CustomersPage.tsx`, lines 144-152
- **Observed Behavior**:
  1. `CreateProductSchema` and `UpdateProductSchema` omit `barcode`, `sellType`, and `unitOfMeasure`. In `ItemsPage.tsx`, user inputs for `sellType` (e.g. 'LOOSE') and `unitOfMeasure` (e.g. 'kg') are stripped away upon parsing.
  2. `CreateProductSchema` declares `cost: z.number().positive()`. When a product has no cost or 0 cost (sent by `ItemsPage.tsx` line 202: `cost: formData.cost ? parseFloat(formData.cost) : 0`), validation throws `ZodError: Cost must be positive`.
  3. `CreateCustomerSchema` and `UpdateCustomerSchema` omit `nid` (National ID) and `isActive`. User input for `nid` in `CustomersPage.tsx` is discarded upon schema parse.

---

### Observation 8: State Inconsistency in `processBatchDefect` on Supplier Absence
- **File**: `E:/Bitgard/pos/src/main/services/inventory.service.ts`, lines 435-450
- **Code**:
  ```ts
  // Common logic: Reduce batch quantity
  const newQuantity = batch.quantity - quantity
  const newStatus = newQuantity === 0 ? 'OUT_OF_STOCK' : batch.status

  await prisma.inventoryBatch.update({
      where: { id: batchId },
      data: { quantity: newQuantity, status: newStatus }
  })

  // Action logic
  if (action === 'RETURN') {
      const product = batch.inventory.product
      if (!product.supplierId) {
          return { success: false, error: 'Cannot return product with no supplier assigned' }
      }
  ```
- **Observed Behavior**: The batch decrement executes on line 439 before the supplier check on line 447. If `product.supplierId` is missing, the method aborts with an error, but the decrement is already committed. The inventory quantity was lost and no return record was created.

---

### Observation 9: Duplicate Stock Inflation on Repeat `rejectItem` Invocations
- **File**: `E:/Bitgard/pos/src/main/services/return.service.ts`, lines 282-316
- **Code**:
  ```ts
  const item = await prisma.returnItem.update({
      where: { id: itemId },
      data: {
          reviewStatus: 'REJECTED',
          reviewedAt: new Date(),
          reviewNotes: notes,
      },
      include: { product: true }
  })

  // Restore inventory (customer was wrong, item is fine)
  const inventory = await prisma.inventory.findUnique({
      where: { productId: existingItem.productId }
  })
  if (inventory) {
      await prisma.inventory.update({
          where: { id: inventory.id },
          data: { quantity: inventory.quantity + existingItem.quantity }
      })
  }
  ```
- **Observed Behavior**: There is no guard checking `if (existingItem.reviewStatus === 'REJECTED')` or `if (existingItem.reviewStatus !== 'PENDING')`. If `rejectItem` is invoked more than once for an item, each call increments `inventory.quantity` by `existingItem.quantity`, inflating stock counts.

---

### Observation 10: Unchecked Return Quantities, Non-Sale Items, and Re-returns
- **File**: `E:/Bitgard/pos/src/main/services/return.service.ts`, lines 64-148
- **Observed Behavior**:
  1. `ReturnService.create` verifies that the `saleId` exists, but does not verify that the returned `productId`s were part of that sale's `saleItems`.
  2. It does not check whether items were previously returned, allowing customers to return more than the sold quantity or return the entire sale multiple times.
  3. It does not verify whether the sale was already `VOIDED`.
  4. Returns on voided sales or repeat returns allow unlimited money and stock refunds.

---

### Observation 11: `SaleService.void` Over-Restores Inventory on Returned Sales
- **File**: `E:/Bitgard/pos/src/main/services/sale.service.ts`, lines 206-258
- **Observed Behavior**:
  1. `SaleService.void(id)` checks only `if (existingSale.status === 'VOIDED')`.
  2. If the sale was already partially or fully returned, `ReturnService` already restored inventory for those items.
  3. Voiding the sale restores `inventory.quantity` for all `existingSale.items` again, duplicating inventory.

---

### Observation 12: Sales Reports Contaminated by VOIDED Transactions
- **File**: `E:/Bitgard/pos/src/main/services/sale.service.ts`, lines 260-285; `E:/Bitgard/pos/src/renderer/pages/ReportsPage.tsx`, lines 80-120
- **Observed Behavior**:
  1. `SaleService.getByDateRange` fetches all sales matching the date range without filtering out `status: 'VOIDED'`.
  2. `ReportsPage.tsx` aggregates `totalRevenue = _.sumBy(sales, 'total')` and transaction counts directly over this data, including voided sales in financial reporting and metrics.

---

### Observation 13: Discount Code Usage Limit Dead Code
- **Files**: `E:/Bitgard/pos/src/main/services/discount.service.ts`, lines 116-126; `E:/Bitgard/pos/src/main/services/sale.service.ts`, lines 74-150
- **Observed Behavior**: `DiscountService.incrementUsage(code)` is defined but never invoked anywhere in the codebase. Sales created with discount codes never record the code or increment `usageCount`. Discounts with a `usageLimit` never expire by use count.

---

### Observation 14: Purchase Order Race Condition & Unbounded Receiving
- **File**: `E:/Bitgard/pos/src/main/services/purchaseOrder.service.ts`, lines 10-13, 129-178
- **Observed Behavior**:
  1. Line 11: `const count = await prisma.purchaseOrder.count()`, followed by `poNumber = PO-${count + 1}`. Concurrent creations or post-deletion creates result in duplicate PO numbers, failing Prisma's unique constraint on `poNumber`.
  2. In `receiveItems`, `receivedQty` can increment past `item.quantity` without bounds checking.
  3. Items can be received for a PO whose status is `CANCELLED`.
  4. Status transitions accept any arbitrary string without enum or state machine validation.

---

### Observation 15: Broken Offline Sync to Supabase for Dispatched Tables & Soft Deletes
- **Files**:
  - `E:/Bitgard/pos/src/main/services/sync.service.ts`, lines 14-25, 440-469, 583-588
  - `E:/Bitgard/pos/src/main/database/supabase.client.ts`, lines 111-340
- **Observed Behavior**:
  1. `TABLE_CREATE_STATEMENTS` in `supabase.client.ts` omits `Discount`, `PurchaseOrder`, `PurchaseOrderItem`, and `License`. Syncing these tables with Supabase fails with PostgreSQL `relation does not exist`.
  2. In `getUnsyncedRecords` (`sync.service.ts`:449), the query hardcodes `whereClause.deletedAt = null`. As a result, soft-deleted records are never pushed to Supabase.
  3. `cleanDataForPrisma` (`sync.service.ts`:583) does not strip `purchaseOrders` and `purchaseOrder` from incoming records, risking runtime upsert failure.

---

### Observation 16: Lack of RBAC Enforcement on IPC Handlers
- **Files**: `E:/Bitgard/pos/src/main/controllers/index.ts`; `E:/Bitgard/pos/src/main/auth/casl.ts`
- **Observed Behavior**: While CASL permissions are defined in `casl.ts`, none of the IPC controller handlers in `controllers/index.ts` verify the current user's role or CASL abilities before performing mutations (e.g. deleting users, deleting products, voiding sales, deleting batches). Any authenticated or unauthenticated message from the renderer can execute these handlers.

---

### Observation 17: Lack of Multi-Step Transaction Atomicity (`prisma.$transaction`)
- **Files**:
  - `E:/Bitgard/pos/src/main/services/product.service.ts`: Lines 66-89
  - `E:/Bitgard/pos/src/main/services/sale.service.ts`: Lines 102-147
  - `E:/Bitgard/pos/src/main/services/return.service.ts`: Lines 105-146
  - `E:/Bitgard/pos/src/main/services/supplierReturn.service.ts`: Lines 93-126
  - `E:/Bitgard/pos/src/main/services/purchaseOrder.service.ts`: Lines 134-171
- **Observed Behavior**: All multi-step database modifications are executed as independent sequential statements. An unexpected failure midway leaves orphaned records or partially updated inventory without rollback.

---

### Observation 18: TypeScript Compile Error in Web Mock API
- **Command Output**: `npx tsc --noEmit`
- **Error**:
  - `src/renderer/lib/mockApi.ts(181,5): error TS2741: Property 'processBatchDefect' is missing in type ...`
  - `src/renderer/lib/mockApi.ts(233,31): error TS2322: Property 'todaySalesCount' is missing in type ...`
- **Observed Behavior**: `mockApi.ts` fails TypeScript compilation due to incomplete implementation of `ElectronAPI`.

---

## 2. Logic Chain

1. **Premise**: In an Electron application with context isolation, IPC handlers act as the backend API layer. Any uncaught exceptions thrown during handler execution cause unhandled promise rejections.
2. **From Observation 1 & 3**: Controllers call `.parse(data)` on incoming parameters. When schema constraints fail, `ZodError` is thrown with no `try/catch`. Combined with Observation 1 (where `prisma.inventory.fields` crashes `getLowStock`), the system experiences routine runtime errors and unhandled rejections across standard endpoints.
3. **From Observation 2**: In an inventory system with batch tracking, either the top-level quantity is a computed aggregate of all batches, or batches are optional and must be managed consistently. In this codebase, `recalculateTotalQuantity` overwrites `inventory.quantity` with the sum of batches. Because `ProductService.create`, `SaleService.create`, and `PurchaseOrderService.receiveItems` only update `inventory.quantity` without touching `InventoryBatch`, any subsequent trigger of `recalculateTotalQuantity` overwrites and resets stock levels.
4. **From Observation 4 & 5**: The SQLite schema specifies `deletedAt DateTime?` on major business models, intending a soft-delete design. However, service classes execute hard `prisma.delete()` calls. Because foreign key constraints are enforced on sales, items, batches, and orders, hard deletion fails with `P2003`. Simultaneously, query endpoints omit `where: { deletedAt: null }`, leading to data leaks if records are soft-deleted elsewhere.
5. **From Observation 8, 9, 10, 11**: Mutations in `ReturnService`, `SupplierReturnService`, and `SaleService` lack idempotency guards and state validation:
   - Decrementing before validating supplier (`Observation 8`) causes permanent stock loss upon failure.
   - Repeating `rejectItem` (`Observation 9`) increments inventory on every call.
   - Allowing returns without validating original purchase items or previous refunds (`Observation 10`) allows arbitrary refund amounts.
   - Voiding sales that were already returned (`Observation 11`) duplicates restored inventory.
6. **From Observation 12 & 13**: The sales analytics pipeline does not filter out `VOIDED` transactions, skewing revenue metrics. The discount subsystem defines `incrementUsage`, but fails to hook it into sale processing, effectively removing usage limits.
7. **From Observation 15**: Syncing with Supabase is advertised as offline-first, but the cloud schema creation script omits four active tables (`Discount`, `PurchaseOrder`, `PurchaseOrderItem`, `License`), and local soft-deletes are excluded from push queries, leading to sync failures and database drift.

---

## 3. Caveats

1. **Third-Party Supabase Database**: Direct inspection of remote Supabase PostgreSQL tables was limited to scripts (`check-sync.js`, `initial-sync.js`) and client code (`supabase.client.ts`). Live network connection to the Supabase instance was not tested to maintain read-only local evaluation.
2. **No Existing Automated Test Suite**: The repository does not currently contain a Jest/Vitest test runner in `package.json`. Verification was conducted via TypeScript compilation checks (`tsc -p tsconfig.node.json --noEmit`, `tsc --noEmit`), code tracing, schema verification, and static AST analysis.
3. **Electron Runtime Packaging**: Hardware acceleration and single-instance locks in `electron/main.ts` were inspected statically.

---

## 4. Conclusion

The POS backend has a clean architectural blueprint (layered controllers, services, Zod schemas, and Prisma ORM), but contains several critical flaws that undermine stability and data integrity:

1. **Critical Operational Bugs**:
   - `InventoryService.getLowStock()` fails 100% of the time due to accessing undefined `prisma.inventory.fields`.
   - `InventoryService.recalculateTotalQuantity()` erases stock for products created with initial stock or updated without batches, and reverses sales deductions.
   - All controller endpoints calling `ZodSchema.parse()` lack error handling, rejecting IPC promises on any validation error.
2. **Relational & Data Integrity Bugs**:
   - Hard deletion (`prisma.delete`) on users, products, categories, suppliers, and customers crashes with foreign key violation `P2003` once transaction history exists.
   - Read queries fail to filter out soft-deleted records (`deletedAt: null`).
   - Mutations across sales, returns, and inventory lack transaction atomicity (`prisma.$transaction`).
3. **Business Logic & Validation Bugs**:
   - `CreateProductSchema` rejects valid 0-cost items and strips `barcode`, `sellType`, and `unitOfMeasure`.
   - `ReturnService` allows infinite duplicate returns, over-quantity returns, and returns on voided sales.
   - `ReturnService.rejectItem` allows repeat calls that inflate stock indefinitely.
   - `SaleService.void` duplicate-restores stock on returned sales.
   - `SaleService.getByDateRange` pollutes reports with voided sales.
   - `DiscountService.incrementUsage` is never called.
   - `PurchaseOrderService.create` generates duplicate PO numbers.
4. **Cloud Synchronization Gaps**:
   - `TABLE_CREATE_STATEMENTS` misses 4 tables (`Discount`, `PurchaseOrder`, `PurchaseOrderItem`, `License`).
   - Soft deletes are excluded from push synchronization.

---

## 5. Verification Method

To independently verify these findings, an engineer or judge agent can inspect and execute the following:

### 1. Verification of TypeScript Compilation & Mock API Errors
Run from the root directory:
```powershell
npx tsc -p tsconfig.node.json --noEmit
npx tsc --noEmit
```
- Expected result: `tsconfig.node.json` passes (0 errors). `tsconfig.json` fails with 2 errors in `src/renderer/lib/mockApi.ts` (lines 181 and 233).

### 2. Verification of `InventoryService.getLowStock` Bug
Inspect `E:/Bitgard/pos/src/main/services/inventory.service.ts`, lines 130–136. Notice the expression `prisma.inventory.fields.minStock`. In Prisma Client, `prisma.inventory` has model delegate methods (`findUnique`, `findMany`, etc.) and does not expose a `fields` property. Any call to `getLowStock()` executes this line, throws `TypeError`, and hits the `catch` block on line 152.

### 3. Verification of Stock Erasure in `recalculateTotalQuantity`
Inspect:
1. `E:/Bitgard/pos/src/main/services/product.service.ts`: Lines 83–89. Product is created with `quantity: initialStock`, with 0 rows created in `inventoryBatch`.
2. `E:/Bitgard/pos/src/main/services/inventory.service.ts`: Lines 511–525. `recalculateTotalQuantity` queries `inventoryBatch`. If 0 batches exist, `batches.reduce(...)` returns `0`, and line 524 sets `quantity: 0`.

### 4. Verification of Missing Cloud Tables in Supabase Setup
Inspect `E:/Bitgard/pos/src/main/database/supabase.client.ts`, lines 111–340 (`TABLE_CREATE_STATEMENTS`). Verify by searching for `CREATE TABLE IF NOT EXISTS "Discount"`, `"PurchaseOrder"`, `"PurchaseOrderItem"`, and `"License"`. None of these tables exist in the string statement.

### 5. Invalidation Conditions
This report's conclusions would be invalidated if:
- `prisma.inventory.fields` were provided by an active Prisma extension or client middleware.
- A background trigger automatically synchronized non-batch inventory into `InventoryBatch` rows.
- Soft-delete Prisma middleware was installed that transparently intercepts `prisma.delete()` into `prisma.update({ data: { deletedAt: new Date() } })` and injects `where: { deletedAt: null }` into all queries. (Verified: `src/main/database/index.ts` creates standard `new PrismaClient()` with no extensions or middleware).
