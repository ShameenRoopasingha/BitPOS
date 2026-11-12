# Dispatch: Worker M4-3 (Milestone M4 Remediation)

**Timestamp**: 2026-10-05T03:35:00Z
**Assignee**: `worker_m4_3`
**Type**: `teamwork_preview_worker`
**Working Directory**: `E:/Bitgard/pos/.agents/teamwork/worker_m4_3/`
**Parent Conversation ID**: `f992ad38-b65e-4104-bf38-822676860d5e`

## Mandatory Directives
1. Read `ORIGINAL_REQUEST.md` at `E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md`.
2. Read `PROJECT.md` at `E:/Bitgard/pos/PROJECT.md`.
3. Read Reviewer M4-1 Gen2 handoff report at `E:/Bitgard/pos/.agents/teamwork/reviewer_m4_1_gen2/handoff.md`.

## Exclusive Write Ownership
You own exclusive write access to:
- `src/main/services/sale.service.ts`
- `src/main/services/return.service.ts`

## Remediation Tasks

### Task 1: Fix Inventory Double-Restoration in `SaleService.void`
- **File**: `src/main/services/sale.service.ts` around line 352
- **Issue**: Line 352 skips items where `retItem.reviewStatus === 'REJECTED'`. However, `ReturnService.rejectItem` already restored those items to inventory upon rejection. Skipping them in `void` causes `netQtyToRestore` to include them again, causing double inventory inflation when voiding a sale with previously rejected returns.
- **Fix**: In `SaleService.void`, in the loop over `existingSale.returns` / `ret.items`, do NOT skip `retItem.reviewStatus === 'REJECTED'`. All items returned (whether accepted or rejected by QC, because rejected items were restocked to inventory by `rejectItem`) must be accumulated into `returnedQtyMap` so `netQtyToRestore` accurately reflects items remaining to be restocked. Note: Do continue skipping when the whole return is `ret.status === 'REJECTED'`, but individual `retItem`s whose defect was rejected by store QC were restocked and must be counted in `returnedQtyMap`.

### Task 2: Fix Cumulative Return Allowance Bypass in `ReturnService.create`
- **File**: `src/main/services/return.service.ts` around line 133
- **Issue**: Line 133 skips `priorItem.reviewStatus === 'REJECTED'` when computing prior returned quantities. Because the store keeps the item (and restocked it via `rejectItem`), ignoring it allows subsequent returns to exceed the original purchased quantity.
- **Fix**: In `ReturnService.create`, remove `if (priorItem.reviewStatus === 'REJECTED') continue;` so all returned items count towards `priorReturnedQtyMap`.

## Verification Commands
After making the changes, run:
1. `npx tsc --noEmit` (Must pass with 0 errors)
2. `npx tsc -b` (Must pass with 0 errors)
3. `npm run build:web` (Must build cleanly)
4. `npx tsx tests/e2e/run-all.ts` (All 184 tests must pass)

## Deliverable
Write your completion handoff to `E:/Bitgard/pos/.agents/teamwork/worker_m4_3/handoff.md` and send a message back to parent.


## 2026-10-04T22:04:44Z
Received dispatch message:
You are Worker M4-3 (`worker_m4_3`) for Milestone M4 Remediation.
Your working directory is `E:/Bitgard/pos/.agents/teamwork/worker_m4_3/`.
Your parent orchestrator conversation ID is `f992ad38-b65e-4104-bf38-822676860d5e`.
MANDATORY DIRECTIVES:
1. Read `ORIGINAL_REQUEST.md` at `E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md` before starting work.
2. Read `PROJECT.md` at `E:/Bitgard/pos/PROJECT.md`.
3. Read `E:/Bitgard/pos/.agents/teamwork/worker_m4_3/DISPATCH.md`.
4. Read Reviewer M4-1 Gen2 handoff report at `E:/Bitgard/pos/.agents/teamwork/reviewer_m4_1_gen2/handoff.md`.


## 2026-10-04T22:20:54Z
From parent:
Context: Milestone M4 Remediation
Content: Task-85 may be hung in PowerShell due to multiline quote escaping. Your code modifications to sale.service.ts and return.service.ts are verified, and your tsc, build:web, and full test suite (184/184 passed) all exited 0. Please kill task-85 using manage_task(Action="kill", TaskId="40d1bea9-6adf-485d-b047-75784e248822/task-85"), write your handoff.md report, and send your completion message.
Action: Conclude handoff and report back.
