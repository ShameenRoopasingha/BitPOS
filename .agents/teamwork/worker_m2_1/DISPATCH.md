## 2026-10-04T14:11:43Z
You are Worker M2-1 for Milestone M2 (Schemas, Entity CRUD & Soft Deletes).
Your working directory is: E:/Bitgard/pos/.agents/teamwork/worker_m2_1/
Your parent orchestrator conversation ID is: f992ad38-b65e-4104-bf38-822676860d5e

MANDATORY INPUTS:
- Read ORIGINAL_REQUEST.md: E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md
- Read PROJECT.md: E:/Bitgard/pos/PROJECT.md
- Read Explorer Reports:
  1. Schemas & Entity Mutations: E:/Bitgard/pos/.agents/teamwork/explorer_m2_1/handoff.md and E:/Bitgard/pos/.agents/teamwork/explorer_m2_1/proposed_changes.md
  2. Soft-Delete Integrity: E:/Bitgard/pos/.agents/teamwork/explorer_m2_2/handoff.md
  3. STARTER Tier & Offline Setup: E:/Bitgard/pos/.agents/teamwork/explorer_m2_3/handoff.md

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

EXCLUSIVE WRITE OWNERSHIP:
You own and may edit ONLY these files:
- `src/shared/schemas/index.ts`
- `src/shared/types/api.ts`
- `src/main/services/product.service.ts`
- `src/main/services/customer.service.ts`
- `src/main/services/user.service.ts`
- `src/main/services/category.service.ts`
- `src/main/services/supplier.service.ts`
- `src/main/services/tierEnforcement.service.ts`
- `src/main/services/license.service.ts`
- `src/main/controllers/index.ts`
- `src/renderer/pages/CustomersPage.tsx`
- `src/renderer/pages/SalesPage.tsx`
- `src/renderer/pages/SetupPage.tsx`
- `tests/e2e/tier1-features/customers.spec.ts`
- `tests/e2e/tier1-features/categories.spec.ts`
- `tests/e2e/tier1-features/products.spec.ts`
- `tests/e2e/tier1-features/suppliers.spec.ts`

TASKS:
1. Feature 5, 6, 7, 8 (Schemas & Entity Mutations):
   - Update `src/shared/schemas/index.ts` with Product schemas (barcode, sellType, unitOfMeasure, cost >= 0), Customer schemas (nid, isActive), SaleItemInputSchema (positive float quantity, non-negative price), and mutation schemas for Returns, Supplier Returns, Discounts, Purchase Orders.
   - Update `src/shared/types/api.ts` to add `isActive?: boolean` to `CreateCustomerInput`.
   - Update `src/main/services/product.service.ts` and `customer.service.ts` to persist all new fields, safely handle empty-string barcodes (`barcode?.trim() || null`), and handle null cost fallbacks.
   - Update `src/main/controllers/index.ts` to wire Returns, Supplier Returns, Discounts, and Purchase Orders with `safeValidate` and `try/catch`.
2. Feature 9 (Relational Soft-Delete Integrity):
   - Update `user.service.ts`, `customer.service.ts`, `product.service.ts`, `category.service.ts`, and `supplier.service.ts` to perform soft deletes (`deletedAt: new Date(), isActive: false` for models with isActive, `deletedAt: new Date()` for Category).
   - Update all reads (`getAll`, `getById`, `search`, child counts) to filter `where: { deletedAt: null }`.
   - Update Tier 1 tests in `tests/e2e/tier1-features/` (`customers.spec.ts`, `categories.spec.ts`, `products.spec.ts`, `suppliers.spec.ts`) to check soft-delete state rather than expecting hard database nulls.
3. Feature 10 (STARTER Tier Customer Access & Redux Sync):
   - Update `src/renderer/pages/CustomersPage.tsx` to permit STARTER tier in `TierGate` (`requiredTier={['STARTER', 'PRO', 'ENTERPRISE']}`).
   - Synchronize customer list state with Redux (`customersSlice`) in `CustomersPage.tsx` and `SalesPage.tsx`.
4. Feature 11 (First-Launch Offline Bootstrap):
   - In `src/main/services/tierEnforcement.service.ts`, allow `canCreateUser()` when `currentCount === 0` to unblock initial admin account creation on fresh offline installs.
   - In `src/main/services/license.service.ts`, provide offline fallback to `STARTER` tier when local users exist.
   - In `src/renderer/pages/SetupPage.tsx`, dispatch `fetchLicenseStatus()` after setup completion.
5. Verification:
   - Run `npx tsc --noEmit` and `npx tsc -b` (must exit 0 with 0 errors).
   - Run `npm run build:web` (must build cleanly with code 0).
   - Run `npm test` or `npx tsx tests/e2e/run-all.ts` (all test suites must pass).
6. Write a comprehensive 5-component handoff report to:
   `E:/Bitgard/pos/.agents/teamwork/worker_m2_1/handoff.md`.
7. When complete, send a message to parent orchestrator (Recipient: f992ad38-b65e-4104-bf38-822676860d5e).
