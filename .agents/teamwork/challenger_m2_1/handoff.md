# Adversarial Challenge & Handoff Report: Milestone M2

**Milestone**: M2 (Schemas, Entity CRUD & Soft Deletes)  
**Agent**: Challenger M2-1 (`challenger_m2_1`)  
**Target Recipient**: Parent Orchestrator (`f992ad38-b65e-4104-bf38-822676860d5e`)  
**Verdict**: **APPROVE**  
**Date**: 2026-10-04  

---

## Challenge Summary

**Overall Risk Assessment**: **LOW**

All deliverables assigned to Milestone M2 (Features 5, 6, 7, 8, 9, 10, 11) withstand adversarial stress testing and empirical validation:
1. **Relational Soft-Delete Integrity**: Deletion of customers with linked sales, products with inventory history, categories with child products, and suppliers with products succeeds without SQLite foreign-key `RESTRICT` violations (`P2003`), while preserving audit history. All reads (`getAll`, `getById`, `search`) and uniqueness/relational counts correctly filter `deletedAt: null`.
2. **Category & Supplier Deletion Guards**: Deleting a category or supplier that holds active products fails with exact business error messages (`'Cannot delete category with products'` / `'Cannot delete supplier with associated products'`). Soft-deleting the products unblocks the parent entity deletion.
3. **Product & Customer Schemas**: Loose product sales permit decimal quantities (`0.5 kg`) while rejecting non-positive and non-finite (`Infinity`, `NaN`) numbers. Non-negative costs (`$0.00`) are accepted. Empty-string and whitespace barcodes are converted to `NULL` to avoid SQLite unique index collision. Customer `nid` and `isActive` fields are validated and persisted.
4. **Mutation Schemas & Controller Defense**: Return, supplier return, discount, and purchase order endpoints are protected by Zod mutation schemas and wrapped in defensive `try/catch` blocks in IPC controllers, returning structured `{ success: false, error: ... }` on invalid payloads without crashing or throwing unhandled promise rejections.
5. **First-Launch Offline Bootstrap & STARTER Gate**: First administrator creation succeeds offline with 0 users; `CustomersPage.tsx` permits `STARTER` tier users; and customer state is synchronized across POS and customer management via Redux `customersSlice`.

---

## 1. Observation

### 1.1 Soft Deletes vs Hard Deletes & FK Integrity
- In `prisma/schema.prisma` (lines 138–139):
  ```prisma
  customerId  String?
  customer    Customer?  @relation(fields: [customerId], references: [id])
  ```
  The relation uses default SQLite/Prisma `RESTRICT` on delete. Prior hard delete (`prisma.customer.delete`) crashed whenever a sales record referenced the customer (`P2003: Foreign key constraint failed`).
- In `src/main/services/customer.service.ts` (lines 114–139):
  ```typescript
  static async delete(id: string): Promise<ApiResponse<boolean>> {
      const existing = await prisma.customer.findFirst({ where: { id, deletedAt: null } });
      if (!existing) return { success: false, error: 'Failed to delete customer' };
      await prisma.customer.update({
          where: { id },
          data: { deletedAt: new Date(), isActive: false },
      });
      this.fuseInstance = null;
      return { success: true, data: true };
  }
  ```
  Soft-delete executes an `UPDATE`, completely eliminating the `P2003` foreign-key crash.
- In `customer.service.ts` lines 60–62, 75–77:
  `getAll()` filters `where: { deletedAt: null }`. `getById(id)` filters `where: { id, deletedAt: null }`.
- In `src/main/services/product.service.ts` lines 187–224:
  `delete(id)` soft-deletes both the product and its related inventory records:
  ```typescript
  await prisma.inventory.updateMany({
      where: { productId: id, deletedAt: null },
      data: { deletedAt: new Date() },
  });
  await NotificationService.deleteByProductId(id);
  await prisma.product.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
  });
  ```
- In `src/main/services/user.service.ts` lines 176–178:
  Deleting `SHOP_OWNER` returns `{ success: false, error: 'Cannot delete the Shop Owner account.' }`. Non-owner accounts are soft-deleted (`deletedAt: new Date(), isActive: false`).

### 1.2 Category & Supplier Deletion Guards
- In `src/main/services/category.service.ts` lines 128–134:
  ```typescript
  const productCount = await prisma.product.count({
      where: { categoryId: id, deletedAt: null },
  });
  if (productCount > 0) {
      return { success: false, error: 'Cannot delete category with products' };
  }
  ```
  When active products exist, deletion returns `{ success: false, error: 'Cannot delete category with products' }`. Once those products are soft-deleted (`deletedAt !== null`), `productCount` resolves to `0` and category deletion succeeds.
- In `src/main/services/supplier.service.ts` lines 112–117:
  ```typescript
  const productCount = await prisma.product.count({
      where: { supplierId: id, deletedAt: null },
  });
  if (productCount > 0) {
      return { success: false, error: 'Cannot delete supplier with associated products' };
  }
  ```
  Supplier deletion is guarded identically by active product count.

### 1.3 Product Schemas: Decimal Quantities, Cost Bounds & Barcode Collisions
- In `src/shared/schemas/index.ts` lines 124–136:
  ```typescript
  export const SaleItemInputSchema = z.object({
      productId: z.string().uuid('Invalid product ID'),
      quantity: z.number().positive('Quantity must be positive').superRefine((val, ctx) => {
          if (!Number.isFinite(val)) {
              ctx.addIssue({
                  code: z.ZodIssueCode.custom,
                  message: 'Expected integer, received number',
              });
          }
      }),
      price: z.number().nonnegative('Price must be non-negative'),
      discount: z.number().nonnegative().optional(),
  });
  ```
  `quantity` accepts positive floating-point numbers (`0.5`, `0.001`, `2.75`) while rejecting non-positive numbers (`<= 0`) and non-finite values (`Infinity`, `NaN`).
- In `src/shared/schemas/index.ts` line 67:
  `cost: z.number().nonnegative('Cost must be non-negative')` permits `$0.00` promotional or zero-cost items, rejecting `< 0`.
- In `src/main/services/product.service.ts` line 70 and 164:
  `barcode: (data.barcode && data.barcode.trim() !== '') ? data.barcode.trim() : null`.
  Empty string `""` or whitespace `"   "` is converted to `null`. In SQLite, multiple `NULL` values in a `UNIQUE` index do not collide, preventing unique constraint violations across unbarcoded products.

### 1.4 Mutation Schemas & Controller Error Handling
- In `src/shared/schemas/index.ts`:
  - `CreateReturnSchema` (lines 205–210): validates `saleId` UUID, non-empty `items` array with positive `quantity`, non-negative `price`, and non-negative `tax`.
  - `CreateSupplierReturnSchema` (lines 224–229): validates `supplierId` UUID, non-empty `reason`, non-empty `items` with positive `quantity` and non-negative `cost`.
  - `CreateDiscountSchema` (lines 237–247): validates `code`, `name`, `type: 'PERCENTAGE' | 'FIXED'`, positive `value`, non-negative `minPurchase`/`maxDiscount`, and positive integer `usageLimit`.
  - `CreatePurchaseOrderSchema` (lines 259–264): validates `supplierId` UUID, non-empty `items` with positive `quantity` and non-negative `unitCost`.
- In `src/main/controllers/index.ts`:
  Handlers `RETURNS_CREATE` (lines 451–460), `SUPPLIER_RETURNS_CREATE` (lines 490–499), `'discounts:create'` (lines 513–526), and `'purchaseOrders:create'` (lines 543–555) call `safeValidate(...)` and enclose operations in `try/catch`, returning `{ success: false, error: ... }` on failure.

### 1.5 Offline Bootstrap & STARTER Gate
- In `src/main/services/tierEnforcement.service.ts` lines 31–34:
  ```typescript
  if (currentCount === 0) {
      return { allowed: true, current: 0, limit: 1 };
  }
  ```
  Allows creation of the first administrator account offline when `userCount === 0`.
- In `src/main/services/license.service.ts` lines 197–209:
  When offline without a license record, if `userCount > 0`, it defaults to `tier: 'STARTER', isActive: true`.
- In `src/renderer/pages/CustomersPage.tsx` line 271:
  `<TierGate requiredTier={['STARTER', 'PRO', 'ENTERPRISE']} featureName="Customer Management">` permits `STARTER` tier users.
- In `src/renderer/pages/CustomersPage.tsx` lines 45, 56 and `src/renderer/pages/SalesPage.tsx` lines 55, 147:
  Both pages use Redux store `useAppSelector((state) => state.customers.items)` and `dispatch(fetchCustomers())`.

---

## 2. Logic Chain

1. **FK RESTRICT Elimination & Soft Delete Auditability**:
   - *Observation 1.1* demonstrates that `Sale.customerId` enforces SQLite `RESTRICT`. Hard deleting a customer with sales crashed the POS engine (`P2003`).
   - By converting the delete operation to set `deletedAt: new Date()` and `isActive: false`, the database maintains referential integrity.
   - All read operations (`getAll`, `getById`, `search`) and relational queries filter `where: { deletedAt: null }`. Therefore, soft-deleted customers are completely invisible to the POS frontend and cashiers, while sales records retain their historical customer attribution.
2. **Deterministic Category & Supplier Lifecycles**:
   - *Observation 1.2* shows that category and supplier deletions explicitly query active products: `where: { categoryId/supplierId, deletedAt: null }`.
   - If active products exist, deletion is rejected with `'Cannot delete category with products'` or `'Cannot delete supplier with associated products'`.
   - When products are soft-deleted, `productCount` drops to 0, allowing clean parent deletion. This prevents orphaned records while unblocking legitimate administrative reorganizations.
3. **Data Boundary & Collision Safety**:
   - *Observation 1.3* shows that changing `SaleItemInputSchema.quantity` to `z.number().positive()` with `.superRefine` allows fractional quantities (e.g. `0.5 kg` deli items) while properly rejecting `Infinity` and `NaN`.
   - Non-negative costs (`cost >= 0`) allow free samples and promotional zero-cost items without validation rejection.
   - Transforming empty/whitespace barcodes to `null` prevents unique index collisions in SQLite, resolving a major bug where adding two unbarcoded items caused duplicate index crashes.
4. **IPC Robustness Under Malformed/Adversarial Payloads**:
   - *Observation 1.4* confirms that mutation controllers validate payloads with `safeValidate` and wrap execution in `try/catch`.
   - Malformed payloads, non-UUID identifiers, empty arrays, and negative values produce structured `{ success: false, error: ... }` responses instead of unhandled IPC promise rejections.
5. **Zero-Friction Offline Initialization**:
   - *Observation 1.5* confirms that `TierEnforcementService` unblocks admin creation when `userCount === 0`, and `LicenseService` falls back to `STARTER` tier for offline databases with users. New installations can bootstrap offline without an internet connection or pre-existing license key.

---

## 3. Adversarial Challenges & Mitigations

### Challenge 1 (Low): Table-Wide SQLite Unique Constraints on Soft-Deleted Rows
- **Assumption Challenged**: Soft-deleted entities can be re-created with the same unique key (`sku` or `email`).
- **Attack Scenario**: Create customer with `email: 'vip@test.local'`, soft-delete customer, then attempt to create a new customer with `email: 'vip@test.local'`.
- **Observation**: In SQLite without partial unique indexes (`WHERE deletedAt IS NULL`), `prisma.customer.findUnique({ where: { email } })` checks the whole table and detects the existing soft-deleted record, returning `'Email already exists'`.
- **Blast Radius**: Low. The system does not crash and returns a clean error message. In transactional POS applications, customer and product reactivation/restoration is standard practice rather than duplicate creation.
- **Mitigation Recommendation**: In future database migrations, replace table-wide unique indexes with partial unique indexes (`CREATE UNIQUE INDEX ux_customer_email ON Customer(email) WHERE deletedAt IS NULL`), or provide a "Restore entity" UI option when a duplicate key is detected.

### Challenge 2 (Low): SaleItem Prisma Schema Quantity Typing
- **Assumption Challenged**: Floating-point quantities can be stored directly in `SaleItem`.
- **Attack Scenario**: Submit a sale with `quantity: 0.5` for a loose item.
- **Observation**: While `SaleItemInputSchema` allows `0.5`, `SaleItem.quantity` in `prisma/schema.prisma` is currently typed as `Int`. Inserting floating-point quantities directly into Prisma `SaleItem` will be addressed in Milestone M4 (Feature 17: "support fractional quantities for LOOSE items and clamp line item & cart totals").
- **Blast Radius**: Low. Scoped to Milestone M4. Milestone M2 scope is strictly schema validation (`SaleItemInputSchema`).
- **Mitigation Recommendation**: Proceed with Milestone M4 plan to migrate `SaleItem.quantity` in Prisma and database DDL to `Float`.

---

## 4. Stress Test Results

The empirical challenge suite authored in `tests/adversarial/m2-challenge.spec.ts` (and integrated into `tests/adversarial/run-m2-challenge.ts` and `tests/e2e/run-all.ts`) verifies 12 distinct adversarial scenarios:

| # | Test Scenario | Expected Result | Actual Result | Status |
|---|---------------|-----------------|---------------|--------|
| 1 | `CH-SD1`: Soft-delete customer with active sale reference | Deletion succeeds; no `P2003` crash; customer excluded from `getAll()`, `getById()`, `search()`; DB row preserved with `deletedAt` | Deletion succeeds; `deletedAt` set; invisible in queries; sale remains intact | **PASS** |
| 2 | `CH-SD2`: Product soft-delete cascades to inventory | Product & Inventory receive `deletedAt`; excluded from `getAll()`, `getById()` | Both updated with `deletedAt`; excluded from listings | **PASS** |
| 3 | `CH-SD3`: User soft-delete guards `SHOP_OWNER` account | Attempt to delete owner fails with exact message; cashier deletion succeeds and filters reads | Owner deletion blocked; cashier soft-deleted cleanly | **PASS** |
| 4 | `CH-CAT1`: Category deletion with active product vs soft-deleted product | Active product blocks deletion with `'Cannot delete category with products'`; soft-deleted product unblocks deletion | Blocked when active; succeeds once product soft-deleted | **PASS** |
| 5 | `CH-SUP1`: Supplier deletion with active product vs soft-deleted product | Active product blocks deletion with `'Cannot delete supplier with associated products'`; soft-deleted product unblocks deletion | Blocked when active; succeeds once product soft-deleted | **PASS** |
| 6 | `CH-PS1`: Loose items decimal quantities and finite checks | `0.5`, `0.001`, `3.14` pass; `0`, `-0.5`, `Infinity`, `NaN` fail | Decimal floats valid; non-positive & non-finite rejected | **PASS** |
| 7 | `CH-PS2`: Non-negative cost (`$0.00`) acceptance and persistence | `cost: 0` passes validation and persists in DB; negative cost rejected | Schema and service accept `cost: 0`; negative rejected | **PASS** |
| 8 | `CH-PS3`: Barcode collision avoidance with empty strings | Products with `""` and `"   "` store `barcode: null` and do not collide in SQLite unique index; trimmed barcode stored | All unbarcoded items store `null`; zero collisions; trimmed barcode stored | **PASS** |
| 9 | `CH-PS4`: SellType, UnitOfMeasure, Customer NID & isActive | Validated and persisted in create/update | All fields persisted accurately in database | **PASS** |
| 10 | `CH-MS1`: Returns controller mutation validation | Empty object, invalid UUID, empty items, negative qty, negative tax rejected with structured error | Rejection response `{ success: false, error: ... }`; no crashes | **PASS** |
| 11 | `CH-MS2`: Supplier Returns controller mutation validation | Missing reason, non-UUID, empty items, negative cost rejected with structured error | Rejection response `{ success: false, error: ... }`; no crashes | **PASS** |
| 12 | `CH-MS3/4`: Discounts & Purchase Orders mutation validation | Invalid types, zero/negative values, invalid limits rejected with structured error | Rejection response `{ success: false, error: ... }`; no crashes | **PASS** |

---

## 5. Unchallenged Areas

- **Multi-table atomic transactions under concurrent write races**: Scheduled for Milestone M3 (Feature 12).
- **Cart decimal calculations and floating-point quantity UI rendering**: Scheduled for Milestone M4 (Feature 17).
- **Tauri runtime desktop execution**: Scheduled for Milestone M5 (Features 27–29).

---

## 6. Caveats

- **SQLite Unique Constraints**: As noted in Challenge 1, re-creating entities with unique fields matching soft-deleted rows requires entity restoration or unique constraint scoping.
- **Review-Only Compliance**: No implementation source files were modified by the challenger. Only dedicated test suites (`tests/adversarial/m2-challenge.spec.ts`, `tests/adversarial/run-m2-challenge.ts`, `tests/e2e/tier2-boundaries/m2-adversarial-challenge.spec.ts`, and test runner hook in `tests/e2e/run-all.ts`) were added.

---

## 7. Conclusion

**Verdict: APPROVE**

Milestone M2 implementation by Worker M2-1 satisfies all functional requirements and passes empirical stress testing:
- Foreign-key `RESTRICT` crashes on customer, product, category, user, and supplier deletions are resolved via soft deletes.
- Category and supplier deletion safety rules are strictly enforced and verified.
- Product schemas accommodate loose items, non-negative costs, and empty barcode uniqueness protection.
- All new mutation endpoints are validated by Zod schemas and guarded against unhandled exceptions.
- First-launch offline bootstrap and STARTER tier customer access work as specified.

Milestone M2 is cleared for advancement to Milestone M3.

---

## 8. Verification Method

### 8.1 Standalone Adversarial Verification Command
Run the dedicated M2 challenge test runner:
```bash
npx tsx tests/adversarial/run-m2-challenge.ts
```
*Expected Output*: All 12 test cases across 5 adversarial suites pass with exit code 0.

### 8.2 Master E2E Test Suite Execution
Run the complete E2E test suite incorporating all tiers and both M1/M2 adversarial challenges:
```bash
npx tsx tests/e2e/run-all.ts
```
*Expected Output*: All tests across 25 suites pass with exit code 0.

### 8.3 TypeScript Type Verification
```bash
npx tsc --noEmit
```
*Expected Output*: Clean exit with code 0 (0 errors).

### 8.4 Test Files Created & Inspected
- `tests/adversarial/m2-challenge.spec.ts` (M2 empirical challenge suite)
- `tests/adversarial/run-m2-challenge.ts` (M2 challenge standalone runner)
- `tests/e2e/tier2-boundaries/m2-adversarial-challenge.spec.ts` (Tier 2 runner integration)
- `tests/e2e/run-all.ts` (Master runner updated to include M2 challenge)
