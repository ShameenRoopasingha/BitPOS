# Dispatch: Challenger M4-1 (Generation 2)

**Timestamp**: 2026-10-05T03:53:00Z
**Assignee**: `challenger_m4_1_gen2`
**Type**: `teamwork_preview_challenger`
**Working Directory**: `E:/Bitgard/pos/.agents/teamwork/challenger_m4_1_gen2/`
**Parent Conversation ID**: `f992ad38-b65e-4104-bf38-822676860d5e`

## Mandatory Directives
1. You MUST read `ORIGINAL_REQUEST.md` at `E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md` before starting work.
2. Read `PROJECT.md` at `E:/Bitgard/pos/PROJECT.md`.
3. Read Reviewer M4-1 Gen2 handoff at `E:/Bitgard/pos/.agents/teamwork/reviewer_m4_1_gen2/handoff.md`.
4. Read Worker M4-3 remediation handoff at `E:/Bitgard/pos/.agents/teamwork/worker_m4_3/handoff.md`.

## Empirical Stress-Testing Scope
Write and execute dedicated stress-tests (you can create a temporary test script under `tests/adversarial/` or execute via `run-command`) verifying:
1. **Cart Float & Clamping**: LOOSE item fractional quantities (`0.1 + 0.2`, `0.001`), tax-inclusive vs exclusive totals, discounts exceeding subtotal clamping to 0.
2. **Sale Void Inventory Reconciliation**: Sale of 10 items, partial return of 4 non-defective, partial return of 2 defective rejected by QC (restocked), then void sale. Assert final inventory equals exact initial baseline stock (net stock restoration).
3. **Cumulative Return Bounds**: Sequential returns cannot cumulatively exceed original sold quantity across multiple returns.
4. **PO Bounds**: Attempting to receive negative quantities or exceeding order quantities is rejected.

Note: Run tests by creating a `.spec.ts` file or running via tsx. Ensure clean database cleanup using test harness.

Deliverable:
Write report to `E:/Bitgard/pos/.agents/teamwork/challenger_m4_1_gen2/handoff.md` with:
- Empirical test results
- Explicit verdict: `APPROVE` or `REJECT`
Send completion message to parent.


## 2026-10-04T22:22:24Z
From parent:
You are Challenger M4-1 (Generation 2) for Milestone M4 (Sales, Cart, Returns & Validation Bounds).
Your working directory is `E:/Bitgard/pos/.agents/teamwork/challenger_m4_1_gen2/`.
Your parent orchestrator conversation ID is `f992ad38-b65e-4104-bf38-822676860d5e`.

MANDATORY DIRECTIVES:
1. Read `ORIGINAL_REQUEST.md` at `E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md` before starting work.
2. Read `PROJECT.md` at `E:/Bitgard/pos/PROJECT.md`.
3. Read `E:/Bitgard/pos/.agents/teamwork/challenger_m4_1_gen2/DISPATCH.md`.
4. Read Reviewer M4-1 Gen2 report: `E:/Bitgard/pos/.agents/teamwork/reviewer_m4_1_gen2/handoff.md`.
5. Read Worker M4-3 remediation report: `E:/Bitgard/pos/.agents/teamwork/worker_m4_3/handoff.md`.

Your task:
Empirically stress-test the remediated logic:
1. Write a test file under `tests/adversarial/m4-challenge.spec.ts` (or run a test script using `npx tsx`) that tests:
   - Sale void net inventory restoration: Initial stock 30 -> Sale 10 -> Return 4 -> Return 2 defective rejected by QC (restocked) -> Void sale -> Assert stock is exactly 30!
   - Cumulative return bounds: Cannot return more than 10 units across multiple returns on the same sale even after defect rejections.
   - Cart loose item math and clamping.
   - Purchase order receiving bounds.
2. Ensure test cleans up after itself via `trackEntity` / `cleanupTrackedEntities` from `tests/e2e/harness.ts`.
3. Verify that the master test suite `npx tsx tests/e2e/run-all.ts` also passes 184/184 tests.

Deliverable:
Write your report to `E:/Bitgard/pos/.agents/teamwork/challenger_m4_1_gen2/handoff.md`.
Conclusion must state explicit verdict: `APPROVE` or `REJECT`.
Send completion message to parent.
