# Reviewer Handoff Report: Milestone M4 (Generation 2, Reviewer 2)

**Author**: Reviewer M4-2 Gen2 (`reviewer_m4_2_gen2`)  
**Parent Orchestrator Conversation ID**: `f992ad38-b65e-4104-bf38-822676860d5e`  
**Working Directory**: `E:/Bitgard/pos/.agents/teamwork/reviewer_m4_2_gen2/`  
**Milestone**: M4 (Sales, Cart, Returns & Validation Bounds)  
**Profile**: Reviewer & Adversarial Critic  
**Integrity Mode**: Development  

---

## 1. Observation

### 1.1 Remediation Code Inspection

1. **`src/main/services/sale.service.ts` (Lines 347-356)**:
   In `SaleService.void`, lines 347-356 now read:
   ```typescript
   // 1. Calculate cumulative returned quantity per product across all prior non-rejected returns
   const returnedQtyMap = new Map<string, number>()
   if (existingSale.returns) {
       for (const ret of existingSale.returns) {
           if (ret.status === 'REJECTED') continue
           for (const retItem of ret.items) {
               const current = returnedQtyMap.get(retItem.productId) ?? 0
               returnedQtyMap.set(retItem.productId, current + retItem.quantity)
           }
       }
   }
   ```
   The condition `if (retItem.reviewStatus === 'REJECTED') continue;` was completely removed. All line items belonging to active returns are counted in `returnedQtyMap`. Whole-return rejection exclusion (`if (ret.status === 'REJECTED') continue;`) remains intact.

2. **`src/main/services/return.service.ts` (Lines 128-137)**:
   In `ReturnService.create`, lines 128-137 now read:
   ```typescript
   // 6. Calculate prior returned quantities per productId (excluding rejected returns)
   const priorReturnedQtyMap = new Map<string, number>()
   if (sale.returns) {
       for (const priorReturn of sale.returns) {
           if (priorReturn.status === 'REJECTED') continue
           for (const priorItem of priorReturn.items) {
               const current = priorReturnedQtyMap.get(priorItem.productId) ?? 0
               priorReturnedQtyMap.set(priorItem.productId, current + priorItem.quantity)
           }
       }
   }
   ```
   The condition `if (priorItem.reviewStatus === 'REJECTED') continue;` was completely removed. All prior returned items belonging to active returns are counted in `priorReturnedQtyMap`. Whole-return rejection exclusion (`if (priorReturn.status === 'REJECTED') continue;`) remains intact.

### 1.2 Inspection of Other Milestone M4 Files (7 of 9)

1. **`src/renderer/store/slices/cartSlice.ts`**:
   - Lines 38-51: `recalculateTotals` computes tax and totals with `taxInclusive` support.
   - Lines 65-74 & 95-97: Supports `product.sellType === 'LOOSE'` with 3-decimal floating precision and `Math.max(0.001, ...)`.
   - Clamps item totals, discounts, cart discount, tax, and total to `>= 0`.
2. **`src/main/services/purchaseOrder.service.ts`**:
   - `create` and `receiveItems` wrapped in `prisma.$transaction`.
   - PO number generator produces unique numbers matching `/^PO-\d+/`.
   - `receiveItems` checks for cancelled POs, rejects negative quantities, prevents over-receiving (`newTotal > poItem.quantity`), and updates status to `RECEIVED` when all line items are fulfilled.
3. **`src/renderer/pages/ReportsPage.tsx`**:
   - Line 91: Excludes voided sales from revenue and metric calculations: `(result.data as Sale[]).filter((s) => s.status !== 'VOIDED')`.
   - Line 165: Query selector supports both chart libraries: `.apexcharts-canvas svg, .recharts-wrapper svg`.
4. **`src/main/services/sync.service.ts`**:
   - Added tables `Discount`, `PurchaseOrder`, `PurchaseOrderItem`, and `License` to `SYNC_PHASES` and PostgreSQL DDL.
   - Lines 760-779: `getUnsyncedRecords` includes `{ deletedAt: { gt: syncTime } }` to synchronize soft-deleted records.
5. **`src/shared/schemas/index.ts`**:
   - `SaleStatusSchema` includes `'PARTIALLY_RETURNED'`.
   - `CreateSaleSchema` includes optional `taxInclusive` and `discountCode`.
   - `CreateDiscountSchema.usageLimit` enforces `.int().positive()`.
6. **`src/shared/types/api.ts`**:
   - `SaleStatus` includes `'PARTIALLY_RETURNED'`.
   - `CreateSaleInput` includes optional `taxInclusive` and `discountCode`.
7. **`src/main/database/supabase.client.ts`**:
   - Lines 341-401: Appended DDL for `Discount`, `PurchaseOrder`, `PurchaseOrderItem`, and `License`.

### 1.3 Independent Verification Command Execution

1. **`npx tsc --noEmit`**:
   - Exit code: `0`
   - Output: Clean, zero errors.
2. **`npx tsc -b`**:
   - Exit code: `0`
   - Output: Clean composite project build, zero errors.
3. **`npm run build:web`**:
   - Exit code: `0`
   - Output: `✓ 2803 modules transformed. dist/index.html 0.45 kB, dist/assets/main-DvsVvURs.css 82.98 kB, dist/assets/main-DW82Ea-6.js 2,016.11 kB. Built in 13.31s`.
4. **`npx tsx tests/e2e/run-all.ts`**:
   - Exit code: `0`
   - Output:
     ```
     =============================================================
                           TEST RUN SUMMARY
     =============================================================
     Suites:  34 passed, 0 failed, 34 total
     Tests:   184 passed, 0 failed, 184 total
     Time:    13.07s
     =============================================================
     All 184 tests across 34 suites passed successfully!
     ```

### 1.4 Empirical Adversarial Testing Results

1. **Finding 1 Verification (Double Inventory Restoration on Sale Void)**:
   - Scenario executed:
     - Initial stock = 30.
     - Sale created for 10 units (stock decremented to 20).
     - Return 1 created for 4 non-defective units (stock restocked to 24).
     - Return 2 created for 2 defective units (`reviewStatus = 'PENDING'`, stock remains 24).
     - `ReturnService.rejectItem` executed on Return 2 items (`reviewStatus = 'REJECTED'`, stock restocked to 26).
     - `SaleService.void` executed on the sale.
   - Observed output:
     ```
     Stock before void: 26
     Void success: true
     Stock after void: 30
     Return on voided success: false error: Cannot return items from a voided sale
     ```
   - Prior to remediation, stock after void evaluated to `32` (an inflation of +2 units). With the fix, stock is reconciled to exactly `30`.

2. **Finding 2 Verification (Return Quantity Ceiling Enforcement)**:
   - Scenario executed:
     - Initial stock = 20.
     - Sale created for 5 units (stock decremented to 15).
     - Return 1 created for 3 defective units.
     - `ReturnService.rejectItem` executed on Return 1 items (stock restored to 18).
     - Attempted return of 3 additional units (3 prior + 3 requested = 6 > 5 sold).
   - Observed output:
     ```
     Excess return success: false error: Return quantity exceeds purchased quantity
     Valid return of 2 units success: true
     Extra 1 unit after max success: false error: Return quantity exceeds purchased quantity
     ```
   - Prior to remediation, the excess return succeeded because rejected return items were ignored. With the fix, the cumulative return ceiling (`priorReturned + reqQty <= originalSold`) is strictly enforced.

---

## 2. Logic Chain

1. **Reconciliation of Finding 1 (`SaleService.void`)**:
   - In `ReturnService.rejectItem`, when a defect claim is rejected, the store retains the merchandise and restores it to inventory (`newQuantity = inventory.quantity + existingItem.quantity`).
   - In `SaleService.void`, line 368 computes `netQtyToRestore = Math.max(0, soldQty - returnedQty)`.
   - By eliminating `if (retItem.reviewStatus === 'REJECTED') continue;`, `returnedQtyMap` accounts for all returned items surrendered to the store, including those whose defect claim was rejected and restocked by `rejectItem`.
   - Consequently, `netQtyToRestore` calculates only the unsold, unreturned balance in customer possession (10 sold - 6 returned = 4 restored). Adding 4 to the current stock of 26 yields exactly 30 units, matching original baseline stock. Double inventory restoration is prevented.

2. **Reconciliation of Finding 2 (`ReturnService.create`)**:
   - When an item is returned, the customer relinquishes physical possession. If store QC subsequently marks `reviewStatus = 'REJECTED'`, the return transaction remains recorded, and the store retains and restocks the goods.
   - By eliminating `if (priorItem.reviewStatus === 'REJECTED') continue;`, `priorReturnedQtyMap` accurately tallies all units previously returned under that sale.
   - When evaluating line 143 (`if (priorReturned + reqQty > originalSold)`), the customer cannot exceed the quantity originally purchased, closing the loophole.

3. **No Regressions Across the Application**:
   - Zero compilation diagnostics across `tsc --noEmit` and composite `tsc -b`.
   - Zero bundling or build errors across `npm run build:web`.
   - Full regression suite in `tests/e2e/run-all.ts` passes 100% (184/184 tests across 34 suites).
   - Independent adversarial scripts confirmed edge-case stability.

4. **Adversarial Integrity Inspection**:
   - Verified that no hardcoded test values, dummy stubs, facade implementations, or bypasses exist in the implementation files.
   - All operations are backed by active transactional Prisma queries.

---

## 3. Caveats

- **Whole Return Rejection (`ret.status === 'REJECTED'`)**: The checks for `if (ret.status === 'REJECTED') continue;` and `if (priorReturn.status === 'REJECTED') continue;` remain in place. This is correct behavior because when an entire return record is rejected before completion, neither refunds nor restocks take place.
- **SQLite Quantity Types**: Quantities in `prisma/schema.prisma` remain `Int` in the SQLite database, with loose fractional support currently scoped to the cart layer (`cartSlice.ts`). This conforms with Milestone M4 design parameters.
- No other caveats.

---

## 4. Conclusion

### **Verdict**: `APPROVE`

Both findings identified by Reviewer M4-1 Gen2 have been resolved correctly and comprehensively:
1. **Finding 1 Resolved**: `SaleService.void` calculates net inventory restoration without omitting rejected return items, eliminating double inventory inflation.
2. **Finding 2 Resolved**: `ReturnService.create` enforces the cumulative return ceiling across all prior return items, blocking duplicate or excess returns.
3. All 9 Milestone M4 files maintain high architectural and code quality, strictly adhere to project contracts, and pass all verification commands (`tsc --noEmit`, `tsc -b`, `npm run build:web`, `tests/e2e/run-all.ts` 184/184 passed).

Milestone M4 is cleared to proceed to Milestone M5 (Tauri Desktop Migration).

---

## 5. Verification Method

To independently reproduce and verify this review:

1. **Static Typecheck & Compilation**:
   ```powershell
   npx tsc --noEmit
   npx tsc -b
   ```
   Both commands must exit with code `0`.

2. **Web Production Build**:
   ```powershell
   npm run build:web
   ```
   Must compile 2803 modules and produce assets in `dist/` with exit code `0`.

3. **Full Automated E2E Test Suite**:
   ```powershell
   npx tsx tests/e2e/run-all.ts
   ```
   Must report `Suites: 34 passed, 0 failed, 34 total` and `Tests: 184 passed, 0 failed, 184 total` with exit code `0`.

4. **Multi-Step Return & Void Recheck**:
   Execute the verification scenario via `npx tsx`:
   - Create product with initial stock 30.
   - Create sale of 10 items (stock 20).
   - Create return of 4 normal items (stock 24).
   - Create return of 2 defective items (`reviewStatus = 'PENDING'`).
   - Call `ReturnService.rejectItem` (stock 26).
   - Call `SaleService.void` on the sale.
   - Assert stock equals exactly 30 (not 32).
   - Attempt return on voided sale; assert failure with `'Cannot return items from a voided sale'`.

5. **Invalidation Conditions**:
   - `inventory.quantity !== 30` following the scenario above.
   - Any failure in `tests/e2e/run-all.ts`.
   - Any diagnostics emitted by `tsc --noEmit`.
