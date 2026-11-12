# Dispatch: Explorer M1-2 (Gen 2)

Working Directory: `E:/Bitgard/pos/.agents/teamwork/explorer_m1_2_gen2/`
Mission: Investigate `InventoryService.getLowStock` crash and Prisma query structure.
Authoritative Requirements: `E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md`
Project Plan: `E:/Bitgard/pos/PROJECT.md`

## 2026-10-04T12:29:48Z
You are Explorer M1-2 (Gen 2).
Your working directory is: E:/Bitgard/pos/.agents/teamwork/explorer_m1_2_gen2/
Your parent orchestrator conversation ID is: f992ad38-b65e-4104-bf38-822676860d5e

MANDATORY INPUTS:
- Read ORIGINAL_REQUEST.md: E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md
- Read PROJECT.md: E:/Bitgard/pos/PROJECT.md
- Read DISPATCH.md: E:/Bitgard/pos/.agents/teamwork/explorer_m1_2_gen2/DISPATCH.md

TASK DESCRIPTION:
Investigate Feature 2 (Low Stock Detection Crash) of Milestone M1.
1. Inspect `src/main/services/inventory.service.ts` around lines 128-156 (`getLowStock`).
2. Examine why accessing `prisma.inventory.fields.minStock` crashes (Prisma client does not expose model fields in runtime `where` clauses this way, especially in SQLite).
3. Check Prisma schema (`prisma/schema.prisma`) for `Inventory`, `Product`, etc. Notice where `minStock` is stored (`Product.minStock` or `Inventory.minStock`).
4. Determine how low stock items should be correctly queried and filtered (e.g. query products with their inventory and filter where `inventory.quantity <= product.minStock`, or query inventory including product, filtering out soft-deleted items where `deletedAt != null`).
5. Check all callers of `getLowStock` across controllers, preload, and renderer to ensure return signature compatibility.
6. Formulate an exact, robust code replacement with full before/after diff for Worker.
7. Write your comprehensive 5-component report to:
   E:/Bitgard/pos/.agents/teamwork/explorer_m1_2_gen2/handoff.md
8. Update progress.md with timestamp heartbeats while working.
9. When complete, send a message to your parent orchestrator (Recipient: f992ad38-b65e-4104-bf38-822676860d5e).
