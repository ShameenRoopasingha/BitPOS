# Data Layer, Persistence, Transactions & Storage Survey Report

## 1. Observation

### 1.1 Architecture & Tech Stack
- **Project Type**: Offline-first POS (Point of Sale) & IMS (Inventory Management System) built on Electron (`v28.1.0`), Vite (`v5.0.10`), React (`v18.3.1`), Redux Toolkit (`v2.0.1`), and TypeScript (`v5.9.3`).
- **Database & Persistence Engine**:
  - Local database: SQLite via Prisma ORM (`@prisma/client: ^5.7.0`, `prisma: ^5.7.0`) at `prisma/dev.db` (development) or `app.getPath('userData')/pos-ims.db` (packaged production) (`src/main/database/index.ts:13-26`).
  - Remote database & Sync: PostgreSQL on Supabase accessed directly using `pg` driver (`^8.16.3`) pool (`src/main/database/supabase.client.ts:37-50`).
- **Build & Test Infrastructure**:
  - Scripts in `package.json:6-15`: `"dev": "vite"`, `"build": "tsc -b && vite build && electron-builder"`, `"build:web": "vite build --config vite.config.web.ts"`, `"preview": "vite preview"`, `"prisma:generate": "prisma generate"`, `"prisma:migrate": "prisma migrate dev"`, `"prisma:studio": "prisma studio"`, `"prisma:push": "prisma db push"`.
  - **No automated test runner** (`npm test`, Jest, or Vitest) is configured in `package.json`.
  - TypeScript build check (`npx tsc --noEmit`) currently **fails** with 2 errors in `src/renderer/lib/mockApi.ts:181` and `src/renderer/lib/mockApi.ts:233`.

---

### 1.2 Observed Bugs, Vulnerabilities & Data Inconsistencies

#### Bug 1: Complete Absence of Database Transactions in Multi-Step Mutations (Critical Atomicity Flaw)
- **File**: `src/main/services/sale.service.ts` (lines 102-147), `src/main/services/return.service.ts` (lines 105-147), `src/main/services/supplierReturn.service.ts` (lines 93-126), `src/main/services/purchaseOrder.service.ts` (lines 130-172), `src/main/services/product.service.ts` (lines 66-90)
- **Verbatim Code (`src/main/services/sale.service.ts:102-147`)**:
  ```typescript
  const sale = await prisma.sale.create({
      data: {
          saleNumber: this.generateSaleNumber(),
          userId: currentUser.id,
          customerId: data.customerId,
          subtotal,
          tax: taxAmount,
          discount: data.discount ?? 0,
          total,
          paymentType: data.paymentType,
          status: 'COMPLETED',
          items: {
              create: saleItems,
          },
      },
      ...
  })

  // Update inventory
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
          ...
      }
  }
  ```
- **Observed Behavior**:
  - `prisma.sale.create` commits to SQLite. Then the inventory update loop executes individual queries.
  - If any inventory update fails (e.g., constraint error, system crash, power loss, or unhandled rejection), the `Sale` record remains permanently committed while inventory is partially updated or not deducted.
  - `SaleService.void` (`sale.service.ts:224-252`), `ReturnService.create` (`return.service.ts:105-147`), `SupplierReturnService.create` (`supplierReturn.service.ts:93-126`), `PurchaseOrderService.receiveItems` (`purchaseOrder.service.ts:130-172`), and `ProductService.create` (`product.service.ts:66-90`) all exhibit identical lack of `prisma.$transaction`.

#### Bug 2: Severe Data Inconsistency Between `Inventory` and `InventoryBatch` (Stock Overwrite / Desynchronization)
- **File**: `src/main/services/inventory.service.ts` (lines 108, 511-535), `src/main/services/sale.service.ts` (lines 127-147), `src/main/services/purchaseOrder.service.ts` (lines 144-155), `src/main/services/return.service.ts` (lines 129-140)
- **Verbatim Code (`src/main/services/inventory.service.ts:511-527`)**:
  ```typescript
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
  ```
- **Observed Behavior**:
  - When a product is sold (`SaleService.create`), `Inventory.quantity` is decremented directly, but `InventoryBatch` rows are **never** decremented.
  - When stock is received via purchase orders (`PurchaseOrderService.receiveItems`), `Inventory.quantity` is incremented, but no `InventoryBatch` is created.
  - When customer returns or supplier returns occur, `InventoryBatch` records are not updated.
  - However, whenever `recalculateTotalQuantity` is triggered (via `InventoryService.checkExpiringItems()`, `updateBatch()`, `deleteBatch()`, or `updateStock()`), it sums up batch quantities and **overwrites** `Inventory.quantity`.
  - Result: All deductions from sales and additions from purchase orders are completely wiped out, resetting `Inventory.quantity` back to the obsolete batch sum. If a product was created without batches (e.g. via `ProductService.create`), `batches.reduce` returns `0`, immediately wiping out all existing stock and triggering false "Out of Stock" notifications.

#### Bug 3: Concurrency Race Condition & Missing Stock Level Validation (Overselling & Lost Updates)
- **File**: `src/main/services/sale.service.ts` (lines 127-147)
- **Observed Behavior**:
  - `SaleService.create` contains **no check** verifying `inventory.quantity >= item.quantity`.
  - If `inventory.quantity` is 2 and a sale requests 10, `newQuantity` becomes `-8`. The application permits sales to drive stock negative without warning or error.
  - When concurrent sales occur for the same item, both requests read the current `inventory.quantity` before either writes, resulting in a classic read-modify-write lost update race condition.

#### Bug 4: Foreign Key Constraint Violations on Hard Deletions (Cascade Failure)
- **File**: `src/main/services/product.service.ts` (lines 170-195), `src/main/services/category.service.ts` (lines 82-103), `src/main/services/customer.service.ts` (lines 105-118), `src/main/services/supplier.service.ts` (lines 92-113), `src/main/services/user.service.ts` (lines 165-184)
- **Schema References (`prisma/schema.prisma`)**:
  - `Product` is referenced by:
    - `SaleItem.productId` (`schema.prisma:159`, `ON DELETE RESTRICT`)
    - `ReturnItem.productId` (`schema.prisma:196`, `ON DELETE RESTRICT`)
    - `SupplierReturnItem.productId` (`schema.prisma:274`, `ON DELETE RESTRICT`)
    - `PurchaseOrderItem.productId` (`schema.prisma:351`, `ON DELETE RESTRICT`)
    - `Inventory.productId` (`schema.prisma:103`, `ON DELETE RESTRICT`)
    - `InventoryBatch.inventoryId` (`schema.prisma:117`, `ON DELETE RESTRICT`)
  - `Supplier` is referenced by:
    - `PurchaseOrder.supplierId` (`schema.prisma:332`, `ON DELETE RESTRICT`)
    - `SupplierReturn.supplierId` (`schema.prisma:255`, `ON DELETE RESTRICT`)
  - `User` is referenced by:
    - `Sale.userId` (`schema.prisma:137`, `ON DELETE RESTRICT`)
- **Observed Behavior**:
  - `ProductService.delete`: Runs `prisma.inventory.deleteMany({ where: { productId: id } })`. If any `InventoryBatch` exists for that inventory, SQLite throws a foreign key constraint violation (`code: P2003`). Even if inventory had no batches, if the product appears in any `SaleItem`, `ReturnItem`, `SupplierReturnItem`, or `PurchaseOrderItem`, `prisma.product.delete` immediately throws `P2003` ("Failed to delete product").
  - `SupplierService.delete`: Only checks `productCount > 0`. If the supplier has any `PurchaseOrder` or `SupplierReturn`, deletion crashes with a foreign key constraint violation.
  - `UserService.delete`: Does not check if the user has completed sales. Deleting any cashier or seller with sales crashes with a foreign key constraint violation.
  - While migration `20260109061634_add_sync_fields_and_models` added `deletedAt` across all tables, the services execute destructive `prisma.*.delete()` hard deletes instead of soft deletes.

#### Bug 5: Complete Sync Queue Disconnect & Sync Schema Incompatibility
- **File**: `src/main/services/sync.service.ts` (lines 165-199, 440-470), `src/main/database/supabase.client.ts` (lines 111-340)
- **Observed Behavior**:
  - `SyncService.queueChange` is defined but **never called anywhere in the entire codebase**.
  - `src/main/database/supabase.client.ts` (`TABLE_CREATE_STATEMENTS`):
    - Completely missing tables: `Discount`, `PurchaseOrder`, `PurchaseOrderItem`, `License`.
    - `Product` table definition is missing the `barcode` column added in migration `20260111203838_add_barcode_discount_purchaseorder`.
  - `SyncService.getUnsyncedRecords`:
    - Checks `hasUpdatedAt = !['SaleItem', 'ReturnItem', 'SupplierReturnItem', 'Notification'].includes(tableName)`.
    - `PurchaseOrderItem` does not have an `updatedAt` field in `prisma/schema.prisma:348-360`. Because it is omitted from the exception array, `hasUpdatedAt` evaluates to `true`, causing Prisma to query `{ updatedAt: { gt: syncTime } }`, throwing a query validation runtime exception.
    - `License` has no `deletedAt` or `updatedAt` fields in `prisma/schema.prisma:365-372`. Querying `deletedAt: null` throws an error.
  - Remote synchronization fails to propagate deletes: because local records are hard-deleted, remote Supabase never receives soft-delete flags; during subsequent `pullTable` calls, remote records are pulled back into local SQLite.

#### Bug 6: Zod Schema Disconnects, Dropped Fields & Zero-Cost Blocking
- **File**: `src/shared/schemas/index.ts` (lines 42-64, 106-112), `src/main/services/product.service.ts` (lines 66-80), `src/renderer/pages/ItemsPage.tsx` (lines 197-215, 430-450)
- **Observed Behavior**:
  - `CreateProductSchema` and `UpdateProductSchema` omit `barcode`, `sellType`, and `unitOfMeasure`. In `src/main/controllers/index.ts:116`, `CreateProductSchema.parse(data)` strips all unrecognized keys.
  - In `ProductService.create`, `barcode`, `sellType`, and `unitOfMeasure` are not passed to `prisma.product.create`. Furthermore, `ProductService.mapProduct` omits `barcode`, so barcode data is never returned to the frontend.
  - `CreateProductSchema` requires `cost: z.number().positive('Cost must be positive')`. This strictly forbids `cost: 0`. Any zero-cost promotional product, free sample, or CSV import item with cost 0 (which defaults to 0 in `ItemsPage.tsx:435`) throws a Zod validation error and fails to import.
  - `CreateSaleSchema` defines `customerId: z.string().uuid().optional()`. When a walk-in sale passes `customerId: ""` (empty string), Zod rejects the payload with "Invalid uuid".
  - There are **zero Zod schemas** defined for `Return`, `SupplierReturn`, `Discount`, or `PurchaseOrder`. Controllers accept untyped raw objects directly.

#### Bug 7: Return Quantity & Sale Item Validation Void
- **File**: `src/main/services/return.service.ts` (lines 73-100, 142-147, 281-316)
- **Observed Behavior**:
  - `ReturnService.create` checks `prisma.sale.findUnique({ where: { id: data.saleId } })`, but **never validates** whether:
    1. The items being returned exist in the sale.
    2. The returned quantity is less than or equal to the quantity sold.
    3. The items were already returned in a previous return transaction.
  - A user can return 100 units on a receipt of 1 unit, or return products never purchased.
  - `ReturnService.create` unconditionally sets `sale.status` to `PARTIALLY_RETURNED` even if 100% of the sale items are returned.
  - `ReturnService.rejectItem` does not verify if the item status was already `REJECTED`. Calling `rejectItem` multiple times repeatedly increments `Inventory.quantity`.

#### Bug 8: PO Number Generation Race Condition & Unchecked Receiving
- **File**: `src/main/services/purchaseOrder.service.ts` (lines 11-13, 129-178)
- **Observed Behavior**:
  - PO number generation uses `const count = await prisma.purchaseOrder.count(); poNumber = PO-${String(count + 1).padStart(6, '0')}`. If two orders are created concurrently, or if any purchase order is deleted, `count + 1` produces an existing PO number, crashing with unique constraint error `P2002`.
  - `PurchaseOrderService.receiveItems` does not check if `receivedQty + item.quantity` exceeds `poItem.quantity` or if `item.quantity` is positive. Negative or arbitrarily high quantities can be received into inventory.

#### Bug 9: Dead Discount Usage Tracking & Broken Limits
- **File**: `src/main/services/discount.service.ts` (lines 116-126), `src/main/services/sale.service.ts` (lines 83-124), `src/renderer/pages/SalesPage.tsx` (lines 386-397)
- **Observed Behavior**:
  - `DiscountService.incrementUsage` is never called when a sale completes.
  - `SalesPage.tsx` does not transmit the applied discount ID/code to `sales:create`.
  - Consequently, `Discount.usageCount` remains `0` indefinitely, rendering `usageLimit` in `DiscountService.validate` ineffective.
  - When a discount is deleted via `DiscountService.delete` (`deletedAt: new Date()`), `DiscountService.create` continues to check `prisma.discount.findUnique({ where: { code } })` without filtering `deletedAt: null`. Any previously used discount code can never be recreated.

#### Bug 10: Compilation Breakage in `mockApi.ts`
- **File**: `src/renderer/lib/mockApi.ts` (lines 181-196, 232-243)
- **Verbatim Error**:
  - `Property 'processBatchDefect' is missing in type ... but required in type ...`
  - `Property 'todaySalesCount' is missing in type ... but required in type 'DashboardStats'`
- **Observed Behavior**:
  - `mockApi.ts` does not conform to the updated `ElectronAPI` interface, causing `npx tsc --noEmit` and `npm run build` to fail immediately.

---

## 2. Logic Chain

```
[Observation 1.1: Multi-Step Queries in Services without $transaction]
        │
        ▼
[Step 1: Failure during inventory/status loops leaves preceding writes unrolled]
        │
        ▼
[Step 2: Database enters inconsistent state (Sale recorded without inventory change / Inventory deducted without sale)]
        │
        ▼
[Conclusion A: Atomicity violation across all transactional write paths]

[Observation 1.2: recalculateTotalQuantity calculates sum from InventoryBatch]
        │
        ▼
[Step 3: SaleService and PO receiveItems modify Inventory directly, bypassing InventoryBatch]
        │
        ▼
[Step 4: Next inventory recalculation sums outdated batches and overwrites Inventory.quantity]
        │
        ▼
[Conclusion B: Permanent stock corruption and silent data erasure]

[Observation 1.3: Foreign keys configured as RESTRICT in SQLite migration]
        │
        ▼
[Step 5: Services call hard prisma.delete() on parent entities with existing relations]
        │
        ▼
[Step 6: SQLite rejects deletions with P2003 Foreign Key constraint violations]
        │
        ▼
[Conclusion C: Product, User, Customer, and Supplier deletion crashes in production]

[Observation 1.4: SyncQueue.create never called; Supabase schema lacks models]
        │
        ▼
[Step 7: Offline changes are never queued; remote sync encounters missing tables/columns]
        │
        ▼
[Step 8: Missing updatedAt on PurchaseOrderItem and deletedAt on License causes Prisma query failure]
        │
        ▼
[Conclusion D: Complete breakdown of offline-first synchronization subsystem]
```

---

## 3. Caveats
1. **Cloud Supabase Instance**: While connection configuration and SQL schema were verified against local source files, active network synchronization with the live Supabase database (`aws-1-ap-south-1.pooler.supabase.com`) requires live credentials and external network connectivity which was not performed during read-only investigation.
2. **Peripheral Hardware**: Physical receipt printers and hardware barcode scanners were not connected; verification is based on Electron IPC payload inspection and scanner event handler analysis in `SalesPage.tsx`.
3. **No Caveats** on local SQLite database schema, Prisma models, ORM calls, controllers, and service business logic; all code paths were directly inspected and verified.

---

## 4. Conclusion
The POS application possesses a functional user interface and Prisma-based data modeling, but contains **ten critical structural flaws** at the data persistence layer:
1. Complete omission of `prisma.$transaction` across sales, returns, supplier returns, PO receipts, and product creations.
2. Direct architectural divergence between `Inventory` and `InventoryBatch`, causing periodic overwrites that erase stock changes.
3. Absence of stock availability validation and concurrency guards, enabling negative inventory and lost update anomalies.
4. Hard deletions that clash with `ON DELETE RESTRICT` foreign key constraints instead of utilizing the provisioned `deletedAt` soft-delete columns.
5. A broken synchronization layer with unpopulated sync queues, missing Supabase schema definitions, and schema field mismatches.
6. Validation disconnects in Zod schemas that discard `barcode`, `sellType`, and `unitOfMeasure` while rejecting zero-cost items.
7. Unvalidated customer return quantities allowing unbounded returns.
8. Non-atomic sequence generation causing PO number collisions.
9. Dead discount usage incrementation logic.
10. TypeScript compilation failures in mock API bindings.

Resolving these issues requires:
- Wrapping all multi-table mutations in `prisma.$transaction`.
- Integrating FIFO/batch deduction into sales and receipts so `InventoryBatch` stays synchronized with `Inventory`.
- Replacing hard deletes with soft deletes (`deletedAt: new Date()`) and filtering `where: { deletedAt: null }` in reads.
- Synchronizing Supabase table statements and Zod schemas with the current Prisma schema.
- Fixing `mockApi.ts` type errors to restore clean compilation.

---

## 5. Verification Method

### 5.1 Verification Commands
1. **Prisma Schema Validation**:
   ```powershell
   npx prisma validate
   ```
   *Expected Result*: Exits with code 0 ("The schema at prisma/schema.prisma is valid").

2. **TypeScript Compilation Check**:
   ```powershell
   npx tsc --noEmit
   ```
   *Expected Result*: Fails on `src/renderer/lib/mockApi.ts:181` and `src/renderer/lib/mockApi.ts:233`.

3. **Database Quarantine & Stock Verification Script**:
   ```powershell
   npx tsx prisma/verify-quarantine.ts
   ```
   *Expected Result*: Demonstrates manual deletion requirement of `InventoryBatch` before `Product` deletion can succeed.

### 5.2 Key Files to Inspect
| Target | File Path | Lines |
|---|---|---|
| Sale Transaction & Inventory Loop | `src/main/services/sale.service.ts` | 102–148 |
| Inventory Recalculation Overwrite | `src/main/services/inventory.service.ts` | 511–535 |
| Hard Delete Foreign Key Failure | `src/main/services/product.service.ts` | 170–195 |
| Missing Sync Queue Usages | `src/main/services/sync.service.ts` | 165–199 |
| Supabase Missing Tables | `src/main/database/supabase.client.ts` | 111–340 |
| Zod Dropped Product Fields | `src/shared/schemas/index.ts` | 42–64 |
| Unvalidated Customer Returns | `src/main/services/return.service.ts` | 73–140 |
| PO Collision & Unchecked Receipts | `src/main/services/purchaseOrder.service.ts` | 11–13, 129–178 |
| Dead Discount Tracking | `src/main/services/discount.service.ts` | 116–126 |
| Mock API Build Breakage | `src/renderer/lib/mockApi.ts` | 181–240 |

### 5.3 Invalidation Conditions
- If `prisma.$transaction` is implemented across all multi-table mutations, Atomicity Failure (Conclusion A) is invalidated.
- If `SaleService` and `PurchaseOrderService` deduct/create `InventoryBatch` rows alongside `Inventory`, Stock Corruption (Conclusion B) is invalidated.
- If services soft-delete (`deletedAt`) or cascade relationships, Deletion Crashes (Conclusion C) are invalidated.
- If `queueChange` is wired up and Supabase DDL matches Prisma models, Sync Breakdown (Conclusion D) is invalidated.
