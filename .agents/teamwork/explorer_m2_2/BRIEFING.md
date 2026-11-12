# BRIEFING — 2026-10-04T14:10:00Z

## Mission
Investigate Feature 9: Relational Soft-Delete Integrity & FK Crash Protection across models/services (User, Customer, Product, Category, Supplier, Inventory, Sale, etc.) and formulate precise Worker instructions and diffs.

## 🔒 My Identity
- Archetype: explorer
- Roles: investigator, analyzer, synthesizer
- Working directory: E:/Bitgard/pos/.agents/teamwork/explorer_m2_2/
- Original parent: f992ad38-b65e-4104-bf38-822676860d5e
- Milestone: M2: Schemas, Entity CRUD & Soft Deletes

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- Scope is strictly limited to general functional CRUD bugs / Feature 9 (no multi-tenant security audit)
- Write only to own folder E:/Bitgard/pos/.agents/teamwork/explorer_m2_2/

## Current Parent
- Conversation ID: f992ad38-b65e-4104-bf38-822676860d5e
- Updated: 2026-10-04T13:58:48Z

## Investigation State
- **Explored paths**:
  - `prisma/schema.prisma` (all models and relational FK definitions)
  - `src/main/services/user.service.ts`
  - `src/main/services/customer.service.ts`
  - `src/main/services/product.service.ts`
  - `src/main/services/category.service.ts`
  - `src/main/services/supplier.service.ts`
  - `src/main/services/purchaseOrder.service.ts` (soft delete reference pattern)
  - `src/main/services/discount.service.ts` (soft delete reference pattern)
  - `src/main/services/inventory.service.ts`
  - `src/main/services/sale.service.ts`
  - `src/main/services/dashboard.service.ts`
  - `src/main/controllers/index.ts`
  - `src/renderer/pages/UsersPage.tsx`, `CustomersPage.tsx`, `SuppliersPage.tsx`, `ItemsPage.tsx`
  - Test suites: `tests/e2e/tier1-features/`, `tests/e2e/tier2-boundaries/`, `tests/e2e/tier3-combinations/cross-feature.spec.ts`
- **Key findings**:
  - SQLite foreign key constraints default to RESTRICT in Prisma when onDelete is not specified.
  - Destructive hard deletes (`prisma.<model>.delete`) fail immediately when related records exist:
    - User with Sales -> FK crash on `Sale.userId`
    - Customer with Sales -> FK crash on `Sale.customerId`
    - Product with SaleItem / ReturnItem / SupplierReturnItem / PurchaseOrderItem -> FK crash on `productId`
    - Product hard delete attempts `prisma.inventory.deleteMany`, crashing on `InventoryBatch.inventoryId`
    - Category with soft-deleted products -> hard delete crashes on `Product.categoryId`
    - Supplier with PurchaseOrders or SupplierReturns -> hard delete crashes on `supplierId`
  - Crucial schema distinction: `User`, `Customer`, `Product`, `Supplier` have both `deletedAt DateTime?` and `isActive Boolean @default(true)`. `Category` has `deletedAt DateTime?` but does NOT have `isActive`. Updating `Category` with `isActive: false` causes TypeScript compile error TS2322.
  - All read queries (`getAll`, `getById`, `search`) in the 5 services must filter `where: { deletedAt: null }`.
  - Tier 1 test files (`customers.spec.ts`, `categories.spec.ts`, `products.spec.ts`, `suppliers.spec.ts`) previously asserted `expect(check).toBeNull()` directly on Prisma `findUnique`; must be updated to soft-delete contracts (`expect(check?.deletedAt).toBeDefined()`, service read returns not found / excluded).
- **Unexplored areas**: None for Feature 9 scope.

## Key Decisions Made
- Formulate complete replacement diffs and concrete Worker instructions for all 5 services.
- Document test adjustments for Tier 1 suites to align with soft delete contracts.
- Document 5 FK crash protection scenarios for new verification testing.

## Artifact Index
- E:/Bitgard/pos/.agents/teamwork/explorer_m2_2/DISPATCH.md — Task instructions
- E:/Bitgard/pos/.agents/teamwork/explorer_m2_2/BRIEFING.md — Working memory and status
- E:/Bitgard/pos/.agents/teamwork/explorer_m2_2/progress.md — Liveness heartbeat and progress
- E:/Bitgard/pos/.agents/teamwork/explorer_m2_2/handoff.md — 5-component handoff report
