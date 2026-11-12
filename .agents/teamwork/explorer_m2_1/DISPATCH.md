# Dispatch: Explorer M2-1 (Schemas & Entity Mutations)

Working Directory: `E:/Bitgard/pos/.agents/teamwork/explorer_m2_1/`
Milestone: M2: Schemas, Entity CRUD & Soft Deletes
Features Assigned:
- Feature 5: Product Schema & Field Persistence (`barcode`, `sellType`, `unitOfMeasure`, non-negative cost, persist in `ProductService.create` & `update`)
- Feature 6: Customer Schema & National ID (`nid`, `isActive` in `CreateCustomerSchema` & `UpdateCustomerSchema`, persist in `CustomerService`)
- Feature 7: Loose Product Sale Schema (allow positive float quantity in `SaleItemInputSchema`, non-negative line prices)
- Feature 8: Missing Mutation Schemas (define Zod schemas for Return, SupplierReturn, Discount, and PurchaseOrder mutations; wire `safeValidate` in controllers)
Authoritative Requirements: `E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md`
Project Plan: `E:/Bitgard/pos/PROJECT.md`

## 2026-10-04T13:58:48Z
Sender: f992ad38-b65e-4104-bf38-822676860d5e
Message:
You are Explorer M2-1 (Schemas & Entity Mutations).
Your working directory is: E:/Bitgard/pos/.agents/teamwork/explorer_m2_1/
Your parent orchestrator conversation ID is: f992ad38-b65e-4104-bf38-822676860d5e

MANDATORY INPUTS:
- Read ORIGINAL_REQUEST.md: E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md
- Read PROJECT.md: E:/Bitgard/pos/PROJECT.md
- Read DISPATCH.md: E:/Bitgard/pos/.agents/teamwork/explorer_m2_1/DISPATCH.md

TASK DESCRIPTION:
Investigate Features 5, 6, 7, and 8 of Milestone M2:
1. Feature 5 (Product Schema & Field Persistence):
   - Inspect `CreateProductSchema` and `UpdateProductSchema` in `src/shared/schemas/index.ts`.
   - Ensure `barcode: z.string().optional()`, `sellType: z.enum(['PACKAGED', 'LOOSE']).default('PACKAGED')`, `unitOfMeasure: z.string().default('pcs')`, and non-negative cost (`cost: z.number().nonnegative()`) are present.
   - Inspect `ProductService.create` and `ProductService.update` in `src/main/services/product.service.ts` to ensure all these fields are persisted to Prisma SQLite. Check `ProductService.search` to ensure null cost does not crash.
2. Feature 6 (Customer Schema & National ID):
   - Inspect `CreateCustomerSchema` and `UpdateCustomerSchema` in `src/shared/schemas/index.ts`.
   - Add `nid: z.string().optional()` and `isActive: z.boolean().default(true).optional()`.
   - Verify `CustomerService.create` and `CustomerService.update` in `src/main/services/customer.service.ts` persist `nid` and `isActive`.
3. Feature 7 (Loose Product Sale Schema):
   - Inspect `SaleItemInputSchema` in `src/shared/schemas/index.ts`.
   - Change `quantity: z.number().int().positive()` to `quantity: z.number().positive()` so floating point quantities (e.g. 0.5 kg for loose items) are allowed. Ensure prices are non-negative.
4. Feature 8 (Missing Mutation Schemas):
   - Check mutations for Returns (`CreateReturnSchema`), Supplier Returns (`CreateSupplierReturnSchema`), Discounts (`CreateDiscountSchema`), and Purchase Orders (`CreatePurchaseOrderSchema`).
   - Define missing schemas in `src/shared/schemas/index.ts`.
   - Check `src/main/controllers/index.ts` for handlers for these entities and show how to wire them with `safeValidate`.
5. Formulate exact diffs and Worker instructions.
6. Write your comprehensive 5-component handoff report to:
   E:/Bitgard/pos/.agents/teamwork/explorer_m2_1/handoff.md
7. Update progress.md with timestamp heartbeats.
8. Send completion message to parent orchestrator (Recipient: f992ad38-b65e-4104-bf38-822676860d5e).
