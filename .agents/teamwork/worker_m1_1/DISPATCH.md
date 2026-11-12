# Dispatch: Worker M1-1

Working Directory: `E:/Bitgard/pos/.agents/teamwork/worker_m1_1/`
Milestone: M1: Build Health, Types & Core Infrastructure Fixes
Scope:
1. Apply mockApi.ts fixes (Explorer M1-1 report)
2. Apply InventoryService.getLowStock crash fix (Explorer M1-2 report)
3. Apply Controller safeValidate error handling and delete SettingsPage.tsx_reversed (Explorer M1-3 report)
Authoritative Requirements: `E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md`
Project Plan: `E:/Bitgard/pos/PROJECT.md`

## 2026-10-04T12:40:00Z
You are Worker M1-1 for Milestone M1 (Build Health, Types & Core Infrastructure Fixes).
Your working directory is: E:/Bitgard/pos/.agents/teamwork/worker_m1_1/
Your parent orchestrator conversation ID is: f992ad38-b65e-4104-bf38-822676860d5e

MANDATORY INPUTS:
- Read ORIGINAL_REQUEST.md: E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md
- Read PROJECT.md: E:/Bitgard/pos/PROJECT.md
- Read Explorer Reports:
  1. Feature 1: E:/Bitgard/pos/.agents/teamwork/explorer_m1_1_gen2/handoff.md
  2. Feature 2: E:/Bitgard/pos/.agents/teamwork/explorer_m1_2_gen2/handoff.md
  3. Features 3 & 4: E:/Bitgard/pos/.agents/teamwork/explorer_m1_3_gen2/handoff.md

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

EXCLUSIVE WRITE OWNERSHIP:
You own and may edit ONLY these files:
- `src/renderer/lib/mockApi.ts`
- `src/main/services/inventory.service.ts`
- `src/shared/schemas/index.ts`
- `src/main/controllers/index.ts`
- Deletion of `src/renderer/pages/SettingsPage.tsx_reversed`

TASKS:
1. Feature 1: Update `src/renderer/lib/mockApi.ts` to add `processBatchDefect` to `inventory` and `todaySalesCount` to `dashboard.getStats` as specified in explorer_m1_1 handoff.
2. Feature 2: Update `src/main/services/inventory.service.ts` `getLowStock()` to remove the crashing `prisma.inventory.fields.minStock` query and implement the clean in-memory filter filtering out deleted and inactive records as specified in explorer_m1_2 handoff.
3. Feature 3: Update `src/shared/schemas/index.ts` to export `safeValidate` and `ValidationResult<T>`, and update `src/main/controllers/index.ts` to use `safeValidate` and `try/catch` across all 11 mutation IPC handlers as specified in explorer_m1_3 handoff.
4. Feature 4: Safely delete the stale file `src/renderer/pages/SettingsPage.tsx_reversed`.
5. Run verification:
   - `npx tsc --noEmit` and `npx tsc -b` (must exit 0 with 0 errors)
   - Verify `src/renderer/pages/SettingsPage.tsx_reversed` does not exist
6. Write a comprehensive 5-component handoff report to:
   E:/Bitgard/pos/.agents/teamwork/worker_m1_1/handoff.md
7. When complete, send a message to parent orchestrator (Recipient: f992ad38-b65e-4104-bf38-822676860d5e).
