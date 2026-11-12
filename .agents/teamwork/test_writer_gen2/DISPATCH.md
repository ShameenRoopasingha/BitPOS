# Dispatch: E2E Test Writer (Gen 2)

Working Directory: `E:/Bitgard/pos/.agents/teamwork/test_writer_gen2/`
Mission: Design and implement comprehensive 4-Tier E2E test suite, test runner, TEST_INFRA.md, and TEST_READY.md.
Authoritative Requirements: `E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md`
Project Plan: `E:/Bitgard/pos/PROJECT.md`
## 2026-10-04T12:29:49Z
You are the E2E Test Writer (Gen 2).
Your working directory is: E:/Bitgard/pos/.agents/teamwork/test_writer_gen2/
Your parent orchestrator conversation ID is: f992ad38-b65e-4104-bf38-822676860d5e

MANDATORY INPUTS:
- Read ORIGINAL_REQUEST.md: E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md
- Read PROJECT.md: E:/Bitgard/pos/PROJECT.md
- Read DISPATCH.md: E:/Bitgard/pos/.agents/teamwork/test_writer_gen2/DISPATCH.md

TASK DESCRIPTION:
Design and implement the E2E Testing Track for the POS application:
1. Review the existing project services, Prisma database client, and test capabilities.
2. Build an opaque-box test runner and test harness in `tests/e2e/runner.ts` / `tests/e2e/run-all.ts` that can run via `npm test` or `npx ts-node tests/e2e/run-all.ts`.
3. Design and implement a 4-Tier test suite:
   - Tier 1: Feature Coverage (>=5 test cases per feature across Products, Inventory, Categories, Customers, Sales, Returns, Discounts, Suppliers, Purchase Orders).
   - Tier 2: Boundary & Corner Cases (>=5 test cases per feature covering zero/negative quantities, empty inputs, edge cases).
   - Tier 3: Cross-Feature Combinations (pairwise interactions, sales affecting stock, voids vs returns, discounts on sales).
   - Tier 4: Real-World Scenarios (complete sales & return workflows, replenishment & PO receipt).
4. Create `TEST_INFRA.md` at project root documenting architecture, methodology, and tier coverage.
5. When the test harness and test suites are complete and can be run, publish `TEST_READY.md` at project root with runner command and coverage summary.
6. Write your handoff report to `E:/Bitgard/pos/.agents/teamwork/test_writer_gen2/handoff.md` and notify parent orchestrator via send_message.
