# Reviewer Handoff Report: Milestone M4 (Generation 2)

**Author**: Reviewer M4-1 Gen2 (`reviewer_m4_1_gen2`)  
**Parent Orchestrator Conversation ID**: `f992ad38-b65e-4104-bf38-822676860d5e`  
**Working Directory**: `E:/Bitgard/pos/.agents/teamwork/reviewer_m4_1_gen2/`  
**Milestone**: M4 (Sales, Cart, Returns & Validation Bounds)  
**Profile**: Reviewer & Adversarial Critic  
**Integrity Mode**: Development  

---

## 1. Observation

### 1.1 Independent Verification Command Runs
All baseline commands specified in the dispatch were independently executed from clean state:

1. **`npx tsc --noEmit`**:
   - Exit code: `0`
   - Stdout/Stderr: Clean, 0 errors.

2. **`npx tsc -b`**:
   - Exit code: `0`
   - Stdout/Stderr: Clean, 0 project reference build errors.

3. **`npm run build:web`**:
   - Exit code: `0`
   - Output: `vite v5.4.21 building for production... ✓ 2803 modules transformed. dist/assets/main-DW82Ea-6.js 2,016.11 kB │ gzip: 582.25 kB. ✓ built in 12.95s`.

4. **`npx tsx tests/e2e/run-all.ts`**:
   - Exit code: `0`
   - Output: `Suites: 34 passed, 0 failed, 34 total. Tests: 184 passed, 0 failed, 184 total. Time: 14.88s. All 184 tests across 34 suites passed successfully!`.

### 1.2 Inspection of Modified Files (9 of 9)

1. **`src/renderer/store/slices/cartSlice.ts`**:
   - Lines 38-51: `recalculateTotals` computes tax and totals with `taxInclusive` support:
     ```typescript
     if (state.taxInclusive) {
         state.tax = state.taxRate > 0
             ? Math.max(0, Number((taxableAmount * (state.taxRate / (1 + state.taxRate))).toFixed(2)))
             : 0
         state.total = Math.max(0, Number((taxableAmount - discountAmount).toFixed(2)))
     } else {
         state.tax = Math.max(0, Number((taxableAmount * state.taxRate).toFixed(2)))
         state.total = Math.max(0, Number((taxableAmount + state.tax - discountAmount).toFixed(2)))
     }
     ```
   - Lines 65-74: `addItem` detects `product.sellType === 'LOOSE'` and sets quantity using `Math.max(0.001, Number(combinedQty.toFixed(3)))`, whereas packaged products enforce `Math.max(1, Math.round(combinedQty))`.
   - Lines 95-97: `updateQuantity` respects `sellType === 'LOOSE'` with 3-decimal precision.
   - Non-negative clamping is implemented on line totals (`Math.max(0, ...)`), item discounts, cart discount, and cart totals.

2. **`src/main/services/sale.service.ts`**:
   - Lines 153-161: Supports `data.taxInclusive` matching frontend formula.
   - Lines 257-264: Post-transaction call to `DiscountService.incrementUsage(data.discountCode)`.
   - Lines 429-456: `getByDateRange` filters `status: { not: 'VOIDED' }` and `deletedAt: null`.
   - Lines 347-357: `void` implementation:
     ```typescript
     // 1. Calculate cumulative returned quantity per product across all prior non-rejected returns
     const returnedQtyMap = new Map<string, number>()
     if (existingSale.returns) {
         for (const ret of existingSale.returns) {
             if (ret.status === 'REJECTED') continue
             for (const retItem of ret.items) {
                 if (retItem.reviewStatus === 'REJECTED') continue // Line 352
                 const current = returnedQtyMap.get(retItem.productId) ?? 0
                 returnedQtyMap.set(retItem.productId, current + retItem.quantity)
             }
         }
     }
     ```

3. **`src/main/services/return.service.ts`**:
   - Lines 96-98: Blocks returns when `sale.status === 'VOIDED'`.
   - Lines 120-125: Ensures every returned product exists in `sale.items`.
   - Lines 128-138: Computes prior returned quantities:
     ```typescript
     // 6. Calculate prior returned quantities per productId (excluding rejected returns)
     const priorReturnedQtyMap = new Map<string, number>()
     if (sale.returns) {
         for (const priorReturn of sale.returns) {
             if (priorReturn.status === 'REJECTED') continue
             for (const priorItem of priorReturn.items) {
                 if (priorItem.reviewStatus === 'REJECTED') continue // Line 133
                 const current = priorReturnedQtyMap.get(priorItem.productId) ?? 0
                 priorReturnedQtyMap.set(priorItem.productId, current + priorItem.quantity)
             }
         }
     }
     ```
   - Lines 140-147: Validates `priorReturned + reqQty <= originalSold`.
   - Lines 217-221: Updates sale status to `PARTIALLY_RETURNED`.
   - Lines 347-349 & 401-403: Rejects already reviewed items in `approveItem` and `rejectItem` with `'Item has already been reviewed'`.
   - Lines 418-428: In `rejectItem`:
     ```typescript
     // Restore inventory (customer was wrong, item is fine)
     const inventory = await tx.inventory.findUnique({
         where: { productId: existingItem.productId }
     })
     if (inventory) {
         const newQuantity = inventory.quantity + existingItem.quantity
         await tx.inventory.update({
             where: { id: inventory.id },
             data: { quantity: newQuantity }
         })
     ```

4. **`src/main/services/purchaseOrder.service.ts`**:
   - Lines 10-69: `create` wrapped in `prisma.$transaction`, validates supplier existence (`deletedAt: null`), validates item quantities (`> 0`) and unit costs (`>= 0`), verifies product existence, generates unique PO numbers matching `/^PO-\d+/`.
   - Lines 165-285: `receiveItems` wrapped in `prisma.$transaction`, checks for cancelled POs, rejects negative quantities (`item.quantity < 0`), enforces `plannedReceived <= poItem.quantity`, ignores non-existent item IDs, auto-updates PO status to `RECEIVED` when all line items are fulfilled.

5. **`src/renderer/pages/ReportsPage.tsx`**:
   - Line 91: Excludes voided sales from calculations:
     ```typescript
     const sales = (result.data as Sale[]).filter((s) => s.status !== 'VOIDED')
     ```
   - Line 165: Chart element query selector updated:
     ```typescript
     const chartSvg = printRef.current.querySelector('.apexcharts-canvas svg, .recharts-wrapper svg')
     ```

6. **`src/main/services/sync.service.ts`**:
   - Lines 13-23: `SYNC_PHASES` includes `License` (Phase 1), `PurchaseOrder` & `Discount` (Phase 3), `PurchaseOrderItem` (Phase 4).
   - Lines 256-316: Added PostgreSQL DDL for `Discount`, `PurchaseOrder`, `PurchaseOrderItem`, `License`.
   - Lines 760-779: `getUnsyncedRecords` includes `{ deletedAt: { gt: syncTime } }` so soft deletions replicate to Supabase.
   - Lines 791-797 & 894-899: Relation filtering excludes `purchaseOrder` and `purchaseOrders`.
   - Lines 961-965: Added table mappings in `getPrismaTable`.

7. **`src/shared/schemas/index.ts`**:
   - Line 30: `SaleStatusSchema` includes `'PARTIALLY_RETURNED'`.
   - Lines 142 & 144: `CreateSaleSchema` includes `taxInclusive?: boolean` and `discountCode?: string | null`.
   - Line 248: `CreateDiscountSchema.usageLimit`:
     ```typescript
     usageLimit: z.number().int('Usage limit must be a positive integer').positive('Usage limit must be a positive integer').optional().nullable(),
     ```

8. **`src/shared/types/api.ts`**:
   - Line 131: `SaleStatus` type includes `'PARTIALLY_RETURNED'`.
   - Lines 171 & 173: `CreateSaleInput` includes `taxInclusive?: boolean` and `discountCode?: string | null`.

9. **`src/main/database/supabase.client.ts`**:
   - Lines 341-401: Appended PostgreSQL table creation DDL for `Discount`, `PurchaseOrder`, `PurchaseOrderItem`, and `License` to `TABLE_CREATE_STATEMENTS`.

### 1.3 Adversarial Stress Testing Results

When testing multi-step interaction between returns and sale voids:
1. Product created with `initialStock = 30`.
2. Sale created with `quantity = 10` (inventory becomes `20`).
3. Return 1 created with `quantity = 4` (non-defective -> inventory restocked to `24`).
4. Return 2 created with `quantity = 2` (defective reason -> `reviewStatus = 'PENDING'`).
5. `ReturnService.rejectItem` executed on Return 2 (QC determines item is fine) -> restocks `2` units to inventory (inventory becomes `26`).
6. `SaleService.void` executed on the sale:
   - Expected: Customer returned 6 items total (4 normal + 2 QC-rejected). 4 items remained unreturned. Voiding the sale should restore ONLY the 4 remaining items, returning total stock to exactly 30 (`26 + 4 = 30`).
   - Actual: `SaleService.void` restored **6 units**, resulting in inventory of **32** (inflating stock by 2 units above original baseline).

---

## 2. Logic Chain

1. **Root Cause of Finding 1 (`SaleService.void` Double Restoration)**:
   - In `return.service.ts` lines 418-428, `ReturnService.rejectItem` explicitly restores inventory when a return item review is rejected (`newQuantity = inventory.quantity + existingItem.quantity`) because the store retains the returned item and puts it back on the shelf.
   - In `sale.service.ts` line 352, `SaleService.void` iterates over sale returns and executes `if (retItem.reviewStatus === 'REJECTED') continue`.
   - Because of this exclusion, `returnedQtyMap` excludes the items that were rejected and restocked by `rejectItem`.
   - Line 369 calculates `netQtyToRestore = Math.max(0, soldQty - returnedQty)`. Because `returnedQty` did not count the rejected items, `netQtyToRestore` includes those items again.
   - Lines 376-380 execute `newQuantity = inventory.quantity + netQtyToRestore`, restoring the rejected items to inventory a second time.
   - This constitutes an inventory duplication bug and directly violates Feature 21 ("In `SaleService.void`, calculate net items remaining after returns before restoring stock; prevent double inventory restoration").

2. **Root Cause of Finding 2 (`ReturnService.create` Return Bound Bypass)**:
   - In `return.service.ts` line 133, `ReturnService.create` calculates cumulative prior returned quantities using `if (priorItem.reviewStatus === 'REJECTED') continue`.
   - When a customer returns an item and QC rejects the defect claim, the store keeps the item in inventory (restocked by `rejectItem`). The customer does not have the item.
   - By skipping `retItem.reviewStatus === 'REJECTED'`, `priorReturnedQtyMap` treats the rejected items as never having been returned.
   - On a subsequent return, `priorReturned + reqQty <= originalSold` allows the customer to return additional items up to the original sold quantity, ignoring the items already returned and restocked in the store.
   - This allows cumulative returns on a sale to exceed the originally purchased quantity, violating Feature 19.

3. **Assessment of Other Components**:
   - `cartSlice.ts` correctly handles floating-point math, non-negative clamping, loose fractional quantities, and tax inclusive calculations.
   - `purchaseOrder.service.ts` correctly validates bounds, prevents over-receiving, blocks negative quantities, and creates atomic PO numbers.
   - `ReportsPage.tsx` correctly filters voided sales and ApexCharts SVG selectors.
   - `sync.service.ts` and `supabase.client.ts` correctly implement DDL and soft-delete synchronization.
   - `schemas/index.ts` cleanly resolves CH-MS3 with exact error string matching.
   - No integrity violations (hardcoded test results, facade implementations, or bypassed tasks) were detected.

---

## 3. Caveats

1. **Prisma Integer Schema for Quantities**: In `prisma/schema.prisma`, `SaleItem.quantity` and `ReturnItem.quantity` remain defined as `Int`. Milestone M4 specifies fractional loose items for `cartSlice.ts` without requiring a schema migration on SQLite. This was respected.
2. **Offline Supabase Sync**: In test and offline development environments, Supabase network calls operate in offline queue mode without hindering local SQLite operations.
3. No other caveats.

---

## 4. Conclusion

### **Verdict**: `REQUEST_CHANGES`

While 7 of the 9 files are implemented with high quality and all 184 existing tests pass, adversarial review uncovered a critical functional defect in the interaction between `ReturnService.rejectItem` and `SaleService.void`, as well as a major flaw in return quantity boundary calculations.

### Findings Requiring Resolution

#### **[Critical] Finding 1: Inventory Double-Restoration in `SaleService.void`**
- **File**: `src/main/services/sale.service.ts`, Line 352
- **Issue**: Line 352 skips items where `retItem.reviewStatus === 'REJECTED'`. However, `ReturnService.rejectItem` already restored those items to inventory upon rejection. Skipping them in `SaleService.void` causes `netQtyToRestore` to include them again, causing double inventory inflation when voiding a sale with previously rejected returns.
- **Suggested Fix**: Remove `if (retItem.reviewStatus === 'REJECTED') continue` from `SaleService.void` (lines 351-355), so all returned items (including non-defective and QC-rejected items that were restocked) are accounted for in `returnedQtyMap`.

#### **[Major] Finding 2: Cumulative Return Allowance Bypass in `ReturnService.create`**
- **File**: `src/main/services/return.service.ts`, Line 133
- **Issue**: Line 133 skips items where `priorItem.reviewStatus === 'REJECTED'` when computing prior returned quantities. Because the store keeps the item (and restocked it via `rejectItem`), ignoring it allows subsequent returns to exceed the original purchased quantity.
- **Suggested Fix**: Remove `if (priorItem.reviewStatus === 'REJECTED') continue` from `ReturnService.create` (lines 132-136) so all returned items count against the sale's return allowance.

---

## 5. Verification Method

To independently verify the findings and the subsequent fixes:

1. **Verify Baseline Quality Checks**:
   ```powershell
   npx tsc --noEmit
   npx tsc -b
   npm run build:web
   npx tsx tests/e2e/run-all.ts
   ```
   All 4 commands must exit with code 0.

2. **Verify Multi-Step Return & Void Inventory Integrity**:
   Run an integration test executing:
   - Create product with initial stock 30.
   - Create sale with quantity 10 (stock becomes 20).
   - Create return of 4 non-defective units (stock becomes 24).
   - Create return of 2 units with reason "defective".
   - Call `ReturnService.rejectItem` on the 2 units (stock becomes 26).
   - Call `SaleService.void` on the sale.
   - Assert `inventory.quantity === 30`. (Currently evaluates to `32` due to Finding 1).
   - Attempt to return 5 units on the voided sale; assert failure.

3. **Invalidation Conditions**:
   - If `inventory.quantity !== 30` following the scenario above.
   - If any of the 184 tests in `tests/e2e/run-all.ts` fail.
   - If `npx tsc --noEmit` reports errors.
