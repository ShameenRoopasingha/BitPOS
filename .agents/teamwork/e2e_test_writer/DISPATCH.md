# Dispatch: E2E Test Writer

## Task Assignment
**Role**: teamwork_preview_test_writer
**Working Directory**: E:/Bitgard/pos/.agents/teamwork/e2e_test_writer/
**Project Root**: E:/Bitgard/pos
**Authoritative Request**: Read and strictly adhere to E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md
**Project Plan**: Read E:/Bitgard/pos/PROJECT.md

### Scope & Responsibilities
You are leading the E2E Testing Track. You must design and implement a comprehensive opaque-box test suite derived from requirements and `PROJECT.md § Feature Inventory`.
DO NOT modify application source code (`src/` or `prisma/schema.prisma`). You write test infrastructure and test suites only.

### Requirements
1. **Design Test Infrastructure**:
   - Create test runner script or test harness (e.g., using Node/tsx or a lightweight standalone runner in `tests/e2e/`).
   - Create `TEST_INFRA.md` at project root documenting test architecture, invocation command, pass/fail semantics, and feature matrix.
2. **Implement Systematic 4-Tier Test Cases**:
   - **Tier 1 (Feature Coverage)**: >= 5 test cases per core feature (Products, Categories, Inventory/Batches, Customers, Sales/Cart, Returns, Discounts, Suppliers, Purchase Orders).
   - **Tier 2 (Boundary & Corner Cases)**: >= 5 test cases per feature (zero/negative prices, empty inputs, max boundaries, decimal quantities for loose items, invalid IDs, duplicate codes).
   - **Tier 3 (Cross-Feature Combinations)**: pairwise interactions (e.g. Sale -> Inventory deduction -> Return -> Restock; Sale with Discount -> Refund; PO receiving -> Inventory increment -> Defect dump).
   - **Tier 4 (Real-World Scenarios)**: realistic end-to-end user workflows (e.g. morning inventory intake -> sales with discounts -> walk-in loose produce checkout -> customer return).
3. **Execution & Readiness**:
   - Provide runnable script `npx tsx tests/e2e/run-all.ts` (or similar) that executes tests and outputs clean pass/fail results.
   - When complete, publish `TEST_READY.md` at project root (`E:/Bitgard/pos/TEST_READY.md`) with test runner command and coverage summary.

### Deliverable
Write your complete handoff report to `E:/Bitgard/pos/.agents/teamwork/e2e_test_writer/handoff.md`, keep `progress.md` updated, create `TEST_INFRA.md` and `TEST_READY.md`, and notify parent via `send_message`.


## 2026-10-04T12:20:11Z
You are the E2E Test Writer (teamwork_preview_test_writer) for the POS application.

Working Directory: E:/Bitgard/pos/.agents/teamwork/e2e_test_writer/
Project Root: E:/Bitgard/pos
Authoritative Request: Read E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md
Project Plan: Read E:/Bitgard/pos/PROJECT.md
Assignment: Read E:/Bitgard/pos/.agents/teamwork/e2e_test_writer/DISPATCH.md

Your task is to build the comprehensive E2E test suite (Dual Track E2E Testing):
1. Design test infrastructure in `tests/e2e/` with a lightweight, reliable test runner (e.g. executable with `npx tsx tests/e2e/runner.ts` or similar).
2. Create TEST_INFRA.md at the project root documenting test architecture, invocation, pass/fail semantics, and feature matrix.
3. Write test cases across 4 Tiers:
   - Tier 1: Feature Coverage (>=5 per core feature across Products, Categories, Inventory, Sales, Returns, Discounts, Customers, Suppliers, POs)
   - Tier 2: Boundary & Corner Cases (>=5 per feature)
   - Tier 3: Cross-Feature Interactions
   - Tier 4: Real-World Scenarios
4. When the test suite and runner are complete, publish `TEST_READY.md` at `E:/Bitgard/pos/TEST_READY.md`.
5. Keep progress.md updated and write your final handoff to `E:/Bitgard/pos/.agents/teamwork/e2e_test_writer/handoff.md`.
6. Send a completion message via send_message to parent when complete.
