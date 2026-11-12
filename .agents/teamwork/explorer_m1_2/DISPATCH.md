# Dispatch: Explorer M1-2 (InventoryService getLowStock Bug)

## Task Assignment
**Role**: teamwork_preview_explorer
**Working Directory**: E:/Bitgard/pos/.agents/teamwork/explorer_m1_2/
**Project Root**: E:/Bitgard/pos
**Authoritative Request**: Read E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md
**Project Plan**: Read E:/Bitgard/pos/PROJECT.md

### Scope & Objective
Formulate the exact fix strategy for Milestone 1, Feature 2:
- `src/main/services/inventory.service.ts`: Lines 128-156 (`static async getLowStock()`).
- Investigate why `prisma.inventory.fields.minStock` crashes with `TypeError`.
- Propose the cleanest, most performant fix (e.g. querying active inventories and filtering `inv.quantity <= inv.minStock`, or Prisma raw query / standard filter), ensuring soft-deleted products are handled properly.
- Provide verbatim before-and-after code replacements and verification commands for the Worker.

### Deliverables
Write report to `E:/Bitgard/pos/.agents/teamwork/explorer_m1_2/handoff.md`, maintain `progress.md`, and notify parent via `send_message`.


## 2026-10-04T12:20:11Z
You are an Explorer agent (teamwork_preview_explorer) assigned to Milestone 1, Feature 2 (InventoryService getLowStock Bug).

Working Directory: E:/Bitgard/pos/.agents/teamwork/explorer_m1_2/
Project Root: E:/Bitgard/pos
Authoritative Request: Read E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md
Project Plan: Read E:/Bitgard/pos/PROJECT.md
Assignment: Read E:/Bitgard/pos/.agents/teamwork/explorer_m1_2/DISPATCH.md

Scope: Formulate exact fix strategy for `src/main/services/inventory.service.ts` lines 128-156 (`static async getLowStock()`). Propose clean, correct replacement avoiding undefined `prisma.inventory.fields` and ensuring low stock items are returned reliably. Provide exact code changes and verification steps.
Maintain progress.md and write handoff report to `E:/Bitgard/pos/.agents/teamwork/explorer_m1_2/handoff.md`. Notify parent via send_message when done.
