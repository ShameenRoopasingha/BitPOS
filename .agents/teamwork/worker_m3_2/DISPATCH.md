## 2026-10-04T15:39:31Z
You are Worker M3-2 (Replacement Worker) for Milestone M3 (Transactions, Stock Recalculation & Atomicity).
Your working directory is: E:/Bitgard/pos/.agents/teamwork/worker_m3_2/
Your parent orchestrator conversation ID is: f992ad38-b65e-4104-bf38-822676860d5e

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

MANDATORY INPUTS (READ FIRST):
- ORIGINAL_REQUEST.md: E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md
- PROJECT.md: E:/Bitgard/pos/PROJECT.md
- Explorer M3-1 Handoff: E:/Bitgard/pos/.agents/teamwork/explorer_m3_1/handoff.md
- Explorer M3-2 Handoff: E:/Bitgard/pos/.agents/teamwork/explorer_m3_2/handoff.md
- Explorer M3-3 Handoff: E:/Bitgard/pos/.agents/teamwork/explorer_m3_3/handoff.md

EXCLUSIVE FILE OWNERSHIP (Only you may modify these files):
1. `src/main/services/sale.service.ts`
2. `src/main/services/product.service.ts`
3. `src/main/services/inventory.service.ts`
4. `src/main/services/return.service.ts`
5. `src/main/services/supplierReturn.service.ts`
6. `src/main/services/purchaseOrder.service.ts`
7. `src/renderer/pages/InventoryPage.tsx`
8. `src/renderer/components/sales/ReturnsSection.tsx`
9. `src/renderer/components/inventory/PendingReviewsSection.tsx`

SCOPE & IMPLEMENTATION TASKS:

Task 1: Feature 12 & Feature 14 in `src/main/services/sale.service.ts`:
- In `SaleService.create`, wrap the entire mutation inside `prisma.$transaction(async (tx) => { ... })`.
- Feature 14 (Overselling Guard): Pre-validate stock availability BEFORE creating the sale. Aggregate requested quantities per productId across all items in `data.items`.
  For each distinct productId, query active inventory: `tx.inventory.findFirst({ where: { productId, deletedAt: null } })`.
  If missing or `inv.quantity < requestedQty`, throw an Error with a clear message: `Insufficient stock for product ${product?.name || productId}. Available: ${inv?.quantity ?? 0}, Requested: ${requestedQty}`.
- Deduct inventory: `tx.inventory.update({ where: { id: inv.id }, data: { quantity: inv.quantity - requestedQty } })`.
- Synchronize `InventoryBatch`: Query active batches (`inventoryId: inv.id, status: { in: ['GOOD', 'EXPIRING_SOON'] }, quantity: { gt: 0 }`, orderBy: `[{ expiryDate: 'asc' }, { receivedAt: 'asc' }]`). Deduct batch quantities FIFO/FEFO. When batch quantity reaches 0, update its status to `'OUT_OF_STOCK'`.
- Create the `Sale` and `SaleItems` within `tx.sale.create`.
- Decouple notifications: Collect stock alert triggers inside `tx`, but fire `NotificationService` calls AFTER `prisma.$transaction` successfully resolves (preventing SQLite transaction locks).

Task 2: Feature 12 in `src/main/services/product.service.ts`:
- In `ProductService.create`, wrap product creation and initial inventory creation in `prisma.$transaction(async (tx) => { ... })` so that `tx.product.create` and `tx.inventory.create` execute atomically.

Task 3: Feature 13 & Feature 15 in `src/main/services/inventory.service.ts`:
- Feature 13 (`recalculateTotalQuantity`): In `recalculateTotalQuantity(inventoryId, txClient = prisma)`:
  First query total batch count: `const totalBatchCount = await client.inventoryBatch.count({ where: { inventoryId } })`.
  If `totalBatchCount === 0`: The product is non-batch tracked! DO NOT wipe `inventory.quantity` to 0. Preserve the existing `inventory.quantity` and only check/trigger stock alerts based on that existing quantity.
  If `totalBatchCount > 0`: The product has batches. Query batches where `status: { in: ['GOOD', 'EXPIRING_SOON'] }`, sum their quantities, and update `client.inventory.update({ where: { id: inventoryId }, data: { quantity: totalQuantity } })`, then trigger stock alerts.
- Feature 15 (`processBatchDefect`):
  Pre-validate before any writes: Check batch exists, quantity > 0, batch.quantity >= quantity.
  If `action === 'RETURN'`: Check `product.supplierId` exists AND verify supplier exists in database: `await prisma.supplier.findFirst({ where: { id: product.supplierId, deletedAt: null } })`. If not found, return `{ success: false, error: 'Cannot return product with no active supplier assigned' }`.
  Wrap mutations in `prisma.$transaction(async (tx) => { ... })`:
    - Decrement batch quantity and update status (`OUT_OF_STOCK` if quantity reaches 0).
    - Decrement parent inventory quantity.
    - If `action === 'RETURN'`, create supplier return record with `SRT-` prefix.
  Decouple notification calls outside the transaction.

Task 4: Feature 12 in `return.service.ts`, `supplierReturn.service.ts`, and `purchaseOrder.service.ts`:
- `return.service.ts`: Wrap `create` and `rejectItem` in `prisma.$transaction(async (tx) => { ... })`. In `create`, creation of Return, ReturnItems, inventory restoration, and Sale status update must all occur within `tx`.
- `supplierReturn.service.ts`: Wrap `create` in `prisma.$transaction(async (tx) => { ... })`. Validate stock, decrement `inventory.quantity`, and if `batchNo` is provided, find and decrement the corresponding `InventoryBatch.quantity` inside `tx`.
- `purchaseOrder.service.ts`: Wrap `receiveItems` in `prisma.$transaction(async (tx) => { ... })`. For each item, find or create inventory record, increment `inventory.quantity`, create `InventoryBatch` if batch data is supplied, and update PO/POItem status atomically within `tx`.

Task 5: Feature 16 (UI Stock Synchronization):
- `src/renderer/pages/InventoryPage.tsx`: In `handleProcessSubmit`, call `await loadInventory()` so the main inventory table updates immediately after defect processing.
- `src/renderer/components/sales/ReturnsSection.tsx`: Import `useAppDispatch` from `../../store`, get `dispatch`, and call `dispatch(fetchProducts())` after successful `returns.create(...)`.
- `src/renderer/components/inventory/PendingReviewsSection.tsx`: Import `useAppDispatch` from `../../store`, get `dispatch`, and call `dispatch(fetchProducts())` after successful `returns.rejectItem(...)`.

Task 6: Verification & Compilation:
Run and verify:
1. `npx tsc --noEmit` (must exit 0 with 0 errors)
2. `npx tsc -b` (must exit 0)
3. `npm run build:web` (must succeed with clean Vite bundle)
4. `npx tsx tests/e2e/run-all.ts` (all 150+ tests must pass 100%)

Task 7: Reporting:
Write your full implementation and test verification report to:
`E:/Bitgard/pos/.agents/teamwork/worker_m3_2/handoff.md`
When complete, notify parent orchestrator (Recipient: f992ad38-b65e-4104-bf38-822676860d5e).
