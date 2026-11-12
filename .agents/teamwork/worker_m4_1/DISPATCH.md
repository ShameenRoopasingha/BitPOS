## 2026-10-04T16:59:12Z

You are Worker M4-1 for Milestone M4 (Sales, Cart, Returns & Validation Bounds).
Your working directory is: E:/Bitgard/pos/.agents/teamwork/worker_m4_1/
Your parent orchestrator conversation ID is: f992ad38-b65e-4104-bf38-822676860d5e

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

MANDATORY INPUTS (READ FIRST):
- ORIGINAL_REQUEST.md: E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md
- PROJECT.md: E:/Bitgard/pos/PROJECT.md
- Explorer M4-1 Handoff: E:/Bitgard/pos/.agents/teamwork/explorer_m4_1/handoff.md
- Explorer M4-2 Handoff: E:/Bitgard/pos/.agents/teamwork/explorer_m4_2/handoff.md
- Explorer M4-3 Handoff: E:/Bitgard/pos/.agents/teamwork/explorer_m4_3/handoff.md

EXCLUSIVE FILE OWNERSHIP (Only you may modify these files):
1. `src/renderer/store/slices/cartSlice.ts`
2. `src/main/services/sale.service.ts`
3. `src/main/services/return.service.ts`
4. `src/main/services/purchaseOrder.service.ts`
5. `src/main/services/sync.service.ts`
6. `src/renderer/pages/ReportsPage.tsx`
7. `src/shared/schemas/index.ts`
8. `src/shared/types/api.ts`

SCOPE & IMPLEMENTATION TASKS:

Task 1: Feature 17 & Feature 18 in `src/renderer/store/slices/cartSlice.ts`:
- Feature 17: Support fractional / decimal quantities for LOOSE items (`item.product.sellType === 'LOOSE'`). In `addItem`, `updateQuantity`, and `removeItem`, remove `Math.max(1, qty)` restriction for loose items. Round quantities to 2 or 3 decimal places to prevent IEEE 754 precision issues (e.g. `0.1 + 0.2 = 0.30000000000000004`). Ensure line totals and cart totals clamp to `>= 0`.
- Feature 18: Tax calculation & inclusion mode (`taxInclusive`):
  In `calculateTotals`: If `taxInclusive` is true, extract tax from gross: `tax = Number((taxableAmount * (taxRate / (1 + taxRate))).toFixed(2))`, and `total = Math.max(0, Number((taxableAmount - discountAmount).toFixed(2)))` without adding tax on top. If `taxInclusive` is false, calculate `tax = Number((taxableAmount * taxRate).toFixed(2))` and `total = Math.max(0, Number((taxableAmount + tax - discountAmount).toFixed(2)))`.

Task 2: Feature 18 & Feature 23 in `src/main/services/sale.service.ts`:
- Feature 18: In `SaleService.create`, support `taxInclusive` calculation matching the cart calculation logic when `data.taxInclusive` is passed (or from settings).
- Feature 23: When `data.discountCode` is provided and the transaction succeeds, call `await DiscountService.incrementUsage(data.discountCode)`.
- CH-MS3 Schema Fix in `src/shared/schemas/index.ts`: In `CreateDiscountSchema.usageLimit`, ensure `.int('Usage limit must be a positive integer')` includes the custom error message expected by tests.

Task 3: Feature 19 & Feature 20 in `src/main/services/return.service.ts`:
- Feature 19: Return item & quantity bounds validation in `ReturnService.create`:
  - Check original sale status: if `sale.status === 'VOIDED'`, reject with `'Cannot return items from a voided sale'`.
  - Validate that every item in `data.items` belongs to `sale.items` (matching `productId`). If not, reject with `'Returned item was not part of the original sale'`.
  - Fetch all prior non-rejected returns for this sale. Calculate already returned quantity per product. Ensure `priorReturnedQty + requestedQty <= originalSoldQty`. If exceeded, reject with `'Return quantity exceeds purchased quantity'`.
  - Transition sale status: if all items are fully returned, set `COMPLETED` or `PARTIALLY_RETURNED` accordingly. Ensure `PARTIALLY_RETURNED` is included in `SaleStatus` types and schemas.
- Feature 20: Return review idempotency: In `ReturnService.rejectItem` and `approveItem`, ensure only items with `reviewStatus === 'PENDING'` can be reviewed. If already reviewed, reject with `'Item has already been reviewed'`.

Task 4: Feature 21 & Feature 22 in `src/main/services/sale.service.ts` and `ReportsPage.tsx`:
- Feature 21 (Void Stock Restoration Fix): In `SaleService.void`, query prior returns on the sale. Calculate net quantity remaining (`soldQty - returnedQty`) before restoring stock to `Inventory.quantity`. Do not restore inventory for items that were already returned! Wrap the entire void mutation in `prisma.$transaction`.
- Feature 22 (Clean Sales Reports): In `SaleService.getByDateRange`, filter out `status: 'VOIDED'` so voided transactions do not inflate total sales, gross revenue, or transaction counts. In `ReportsPage.tsx`, ensure voided transactions are filtered out of metrics and charts.

Task 5: Feature 24 in `src/main/services/purchaseOrder.service.ts`:
- Atomic PO Generation: Generate unique sequential PO numbers matching `/^PO-\d+/` reliably using timestamp and random suffix to avoid unique collision under concurrency.
- Receiving Bounds: In `receiveItems`, validate that received quantities cannot be negative (`item.quantity < 0`), cannot exceed ordered quantity (`item.quantity > poItem.quantity - poItem.receivedQuantity`), and reject ghost items not on the PO.

Task 6: Feature 25 in `src/renderer/pages/ReportsPage.tsx`:
- Chart Print Selector: Fix chart selector from `.recharts-wrapper svg` to `.apexcharts-canvas svg` so print/PDF generation finds the ApexCharts SVG element.

Task 7: Feature 26 in `src/main/services/sync.service.ts`:
- Supabase Sync DDL & Soft Deletes: Add missing tables (`Discount`, `PurchaseOrder`, `PurchaseOrderItem`, `License`) to `TABLE_CREATE_STATEMENTS` / sync schema definitions. In `getUnsyncedRecords`, ensure soft-deleted records (`deletedAt != null`) are included in synchronization so deletions propagate to cloud storage.

Task 8: Verification & Compilation:
Run and verify:
1. `npx tsc --noEmit` (must exit 0 with 0 errors)
2. `npx tsc -b` (must exit 0)
3. `npm run build:web` (must succeed with clean Vite bundle)
4. `npx tsx tests/e2e/run-all.ts` (100% of tests must pass)

Task 9: Reporting:
Write your full implementation and test verification report to:
`E:/Bitgard/pos/.agents/teamwork/worker_m4_1/handoff.md`
When complete, notify parent orchestrator (Recipient: f992ad38-b65e-4104-bf38-822676860d5e).
