# Dispatch: Explorer M2-2 (Relational Soft-Delete Integrity & FK Crash Protection)

Working Directory: `E:/Bitgard/pos/.agents/teamwork/explorer_m2_2/`
Milestone: M2: Schemas, Entity CRUD & Soft Deletes
Features Assigned:
- Feature 9: Relational Soft-Delete Integrity
  - Audit all entity services (`user.service.ts`, `customer.service.ts`, `product.service.ts`, `supplier.service.ts`, `category.service.ts`)
  - Identify where destructive hard deletes (`prisma.*.delete`) trigger SQLite foreign key RESTRICT crashes when related records exist
  - Design soft-delete migration (`deletedAt: new Date()`) across all entities and ensure all queries/reads filter `where: { deletedAt: null }`
Authoritative Requirements: `E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md`
Project Plan: `E:/Bitgard/pos/PROJECT.md`


## 2026-10-04T13:58:48Z
You are Explorer M2-2 (Relational Soft-Delete Integrity).
Your working directory is: E:/Bitgard/pos/.agents/teamwork/explorer_m2_2/
Your parent orchestrator conversation ID is: f992ad38-b65e-4104-bf38-822676860d5e

MANDATORY INPUTS:
- Read ORIGINAL_REQUEST.md: E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md
- Read PROJECT.md: E:/Bitgard/pos/PROJECT.md
- Read DISPATCH.md: E:/Bitgard/pos/.agents/teamwork/explorer_m2_2/DISPATCH.md

TASK DESCRIPTION:
Investigate Feature 9 (Relational Soft-Delete Integrity & FK Crash Protection) of Milestone M2:
1. Examine `prisma/schema.prisma` for models with `deletedAt DateTime?`:
   - `User`, `Customer`, `Product`, `Category`, `Supplier`, `Inventory`, `Sale`, etc.
2. Inspect service layer delete methods across:
   - `src/main/services/user.service.ts` (`delete`)
   - `src/main/services/customer.service.ts` (`delete`)
   - `src/main/services/product.service.ts` (`delete`)
   - `src/main/services/category.service.ts` (`delete`)
   - `src/main/services/supplier.service.ts` (`delete`)
3. Identify where services perform hard delete (`prisma.<model>.delete({ where: { id } })`). When related records exist (e.g. Products belonging to a Category, Sales belonging to a Customer, Batches belonging to a Supplier), Prisma SQLite throws Foreign Key Constraint (RESTRICT) errors and crashes!
4. Refactor delete operations to perform soft deletes: `prisma.<model>.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } })`.
5. Verify all read queries across these services (`getAll`, `getById`, `search`, `findMany`) filter out soft-deleted records (`where: { deletedAt: null }`).
6. Formulate exact diffs and Worker instructions.
7. Write your comprehensive 5-component handoff report to:
   E:/Bitgard/pos/.agents/teamwork/explorer_m2_2/handoff.md
8. Update progress.md with timestamp heartbeats.
9. Send completion message to parent orchestrator (Recipient: f992ad38-b65e-4104-bf38-822676860d5e).
