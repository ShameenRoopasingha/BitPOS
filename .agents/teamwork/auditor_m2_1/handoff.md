# Forensic Audit Report: Milestone M2 (Schemas, Entity CRUD & Soft Deletes)

**Work Product**: Milestone M2 Changes (17 modified files)  
**Profile**: General Project  
**Integrity Mode**: Development (derived directly from `ORIGINAL_REQUEST.md` line 14 & line 60)  
**Verdict**: CLEAN  

---

## 1. Observation

Direct line-by-line static inspection was performed across all 17 files modified by Worker M2-1:

### 1.1 Schemas & API Types
1. **`src/shared/schemas/index.ts`**:
   - `CreateProductSchema` (lines 61–74): Declares `barcode: z.string().optional().nullable()`, `cost: z.number().nonnegative('Cost must be non-negative')`, `sellType: z.enum(['PACKAGED', 'LOOSE']).default('PACKAGED')`, and `unitOfMeasure: z.enum(['pcs', 'kg', 'g', 'L', 'mL']).default('pcs')`.
   - `UpdateProductSchema` (lines 76–88): Declares optional `barcode`, `cost: z.number().nonnegative().optional()`, `sellType`, and `unitOfMeasure`.
   - `SaleItemInputSchema` (lines 124–136): Quantity defined as `z.number().positive('Quantity must be positive').superRefine(...)` rejecting non-finite values while permitting positive floating-point quantities (e.g. `0.5` kg), and `price: z.number().nonnegative('Price must be non-negative')`.
   - `CreateCustomerSchema` (lines 150–158): Declares `nid: z.string().optional().nullable()`, `isActive: z.boolean().default(true).optional()`.
   - `UpdateCustomerSchema` (lines 160–168): Declares `nid: z.string().optional().nullable()`, `isActive: z.boolean().optional()`.
   - Mutation schemas: Authentically defines `CreateReturnSchema` (lines 205–210), `CreateSupplierReturnSchema` (lines 224–229), `CreateDiscountSchema` (lines 237–247), and `CreatePurchaseOrderSchema` (lines 259–264).
2. **`src/shared/types/api.ts`**:
   - Lines 31–81: `Product`, `CreateProductInput`, and `UpdateProductInput` correctly export TypeScript interfaces matching the Zod schemas (`barcode`, `sellType`, `unitOfMeasure`, `cost`).
   - Lines 259–290: `Customer`, `CreateCustomerInput`, and `UpdateCustomerInput` correctly export `nid` and `isActive`.

### 1.2 Service Layer & Genuine Soft Deletes
1. **`src/main/services/product.service.ts`**:
   - `create` (lines 67–79): Persists `barcode: (data.barcode && data.barcode.trim() !== '') ? data.barcode.trim() : null`, `cost: data.cost ?? 0`, `sellType`, and `unitOfMeasure`.
   - `getAll` (line 109): Filtered by `where: { deletedAt: null }`.
   - `getById` (line 132): Filtered by `where: { id, deletedAt: null }`.
   - `update` (line 156): Checks `where: { id, deletedAt: null }` and trims empty string barcodes to `null`.
   - `delete` (lines 187–225): Soft-deletes linked inventory via `prisma.inventory.updateMany({ where: { productId: id, deletedAt: null }, data: { deletedAt: new Date() } })` and soft-deletes the product via `prisma.product.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } })`.
   - `search` (lines 227–257): Uses `getAll()` and includes `'barcode'` in Fuse search keys.
2. **`src/main/services/customer.service.ts`**:
   - `create` (lines 37–46): Persists `nid` and `isActive: data.isActive ?? true`.
   - `getAll` (line 61): Filtered by `where: { deletedAt: null }`.
   - `getById` (line 76): Filtered by `where: { id, deletedAt: null }`.
   - `update` (line 95): Checks `where: { id, deletedAt: null }`.
   - `delete` (lines 114–139): Soft-deletes via `prisma.customer.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } })`.
   - `search` (line 154): Includes `'nid'` in Fuse search keys.
3. **`src/main/services/user.service.ts`**:
   - `getAll` (line 62): Filtered by `where: { deletedAt: null }`.
   - `getById` (line 88): Filtered by `where: { id, deletedAt: null }`.
   - `delete` (lines 166–193): Prevents deletion of `SHOP_OWNER`, and soft-deletes via `prisma.user.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } })`.
4. **`src/main/services/category.service.ts`**:
   - `getAll` (line 40): Filtered by `where: { deletedAt: null }`.
   - `getById` (line 63): Filtered by `where: { id, deletedAt: null }`.
   - `delete` (lines 116–145): Checks active products count via `prisma.product.count({ where: { categoryId: id, deletedAt: null } })`, blocking deletion only if active products exist, and updates `prisma.category.update({ where: { id }, data: { deletedAt: new Date() } })`.
5. **`src/main/services/supplier.service.ts`**:
   - `getAll` (line 48): Filtered by `where: { deletedAt: null }`.
   - `getById` (line 63): Filtered by `where: { id, deletedAt: null }`.
   - `delete` (lines 100–132): Checks active products count via `prisma.product.count({ where: { supplierId: id, deletedAt: null } })`, blocking deletion only if active products exist, and updates `prisma.supplier.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } })`.

### 1.3 Tier Enforcement, Bootstrap & Controllers
1. **`src/main/services/tierEnforcement.service.ts`**:
   - `canCreateUser` (lines 27–34):
     ```ts
     const currentCount = await prisma.user.count({ where: { deletedAt: null } });
     if (currentCount === 0) {
         return { allowed: true, current: 0, limit: 1 };
     }
     ```
     Authentically unblocks first-time admin setup when 0 users exist.
   - All capacity counts (`canCreateProduct`, `canCreateCustomer`, `canCreateSupplier`, `getUsageSummary`) explicitly filter `{ where: { deletedAt: null } }`.
2. **`src/main/services/license.service.ts`**:
   - `getCurrentStatus` (lines 196–209): On an offline system with no license record, queries `prisma.user.count({ where: { deletedAt: null } })`. If `userCount > 0`, falls back to `tier: 'STARTER'` with `isActive: true` and `limits: TIER_LIMITS.STARTER`, preventing lockouts.
3. **`src/main/controllers/index.ts`**:
   - Mutation endpoints `RETURNS_CREATE` (lines 451–460), `SUPPLIER_RETURNS_CREATE` (lines 490–499), `'discounts:create'` (lines 513–526), and `'purchaseOrders:create'` (lines 543–556) wrap execution in `try/catch` and validate incoming payloads using `safeValidate` against the new Zod schemas.

### 1.4 Frontend Integration
1. **`src/renderer/pages/CustomersPage.tsx`**:
   - Line 271: `<TierGate requiredTier={['STARTER', 'PRO', 'ENTERPRISE']} featureName="Customer Management">` includes `'STARTER'`.
   - Lines 44–57: Uses Redux store `useAppSelector((state) => state.customers.items)` and dispatches `fetchCustomers()`.
   - Lines 368–390: Form inputs for `nid` and `isActive` checkbox present and wired to state.
2. **`src/renderer/pages/SalesPage.tsx`**:
   - Line 55: Uses Redux store `useAppSelector((state) => state.customers.items)` and dispatches `fetchCustomers()` (line 147), establishing state sync between Customers and POS pages.
3. **`src/renderer/pages/SetupPage.tsx`**:
   - Lines 41–44: Dispatches `await dispatch(fetchLicenseStatus())` after setup login before navigating to `'/'`.

### 1.5 Tier 1 Feature Tests
1. **`tests/e2e/tier1-features/customers.spec.ts`** (lines 104–114): TC-CU8 verifies soft deletion by querying `await prisma.customer.findUnique({ where: { id: tempId } })` directly via Prisma, confirming `deletedAt` is populated, `isActive` is false, and `CustomerService.getById(tempId)` returns failure while `getAll()` excludes it.
2. **`tests/e2e/tier1-features/categories.spec.ts`** (lines 84–90): TC-C6 verifies soft deletion via direct `prisma.category.findUnique` check and `getAll()` exclusion.
3. **`tests/e2e/tier1-features/products.spec.ts`** (lines 130–146): TC-P7 verifies product and linked inventory soft deletion via direct `prisma.product.findUnique` and `prisma.inventory.findUnique` checks.
4. **`tests/e2e/tier1-features/suppliers.spec.ts`** (lines 117–127): TC-SP8 verifies soft deletion via direct `prisma.supplier.findUnique` check and `getAll()` exclusion.

---

## 2. Logic Chain

1. **Schema Authenticity**:
   - *Observation 1.1* confirms that all new and updated schemas (`CreateProductSchema`, `UpdateProductSchema`, `SaleItemInputSchema`, `CreateCustomerSchema`, `UpdateCustomerSchema`, `CreateReturnSchema`, `CreateSupplierReturnSchema`, `CreateDiscountSchema`, `CreatePurchaseOrderSchema`) use genuine Zod types with real structural constraints and custom validators.
   - *Conclusion*: Schemas are authentic Zod definitions; no facade or mock validation objects were used.

2. **Database Soft-Delete Integrity**:
   - *Observation 1.2 & 1.5* demonstrate that every delete operation in `ProductService`, `CustomerService`, `UserService`, `CategoryService`, and `SupplierService` issues direct Prisma updates setting `deletedAt: new Date()` (and `isActive: false` where applicable).
   - *Observation 1.5* shows that Tier 1 feature tests do NOT rely on in-memory mocks; they issue direct Prisma queries (`prisma.<model>.findUnique`) to assert that records remain in SQLite with populated `deletedAt` timestamps.
   - All read queries across the services consistently filter `{ where: { deletedAt: null } }`, preventing soft-deleted records from leaking into active queries while resolving foreign-key `RESTRICT` crashes.
   - *Conclusion*: Soft deletes are 100% genuine database updates, not fake in-memory filters.

3. **STARTER Tier Gate & Redux State Synchronization**:
   - *Observation 1.4* confirms `TierGate` in `CustomersPage.tsx` explicitly includes `'STARTER'`, matching the `tierConfig.ts` allocation of 50 customers.
   - Both `CustomersPage.tsx` and `SalesPage.tsx` subscribe to `state.customers.items` and dispatch `fetchCustomers()`, replacing detached local component state with centralized Redux synchronization.
   - *Conclusion*: The tier gate and state synchronization were authentically updated.

4. **First-Launch Offline Bootstrap**:
   - *Observation 1.3 & 1.4* show that `TierEnforcementService.canCreateUser()` checks whether active user count is 0, permitting initial admin creation without an active license.
   - In `license.service.ts`, an offline install with `userCount > 0` falls back to `STARTER` tier, avoiding `LockoutPage` redirection.
   - In `SetupPage.tsx`, license status is refreshed immediately after admin creation.
   - *Conclusion*: The initial setup bootstrap deadlock is authentically resolved.

5. **Prohibited Pattern Screening (Development Mode)**:
   - Search across repository confirms zero hardcoded test outputs, zero fake/facade implementations, and zero pre-populated verification logs designed to trick runners.
   - Tests employ dynamic entity factories (`generateEmail`, `generateSku`, timestamps) and directly inspect the SQLite database state via Prisma.
   - *Conclusion*: Zero prohibited patterns detected.

---

## 3. Caveats

- **No Caveats**: All 17 files fall squarely within Milestone M2 ownership boundaries. No auxiliary or unrelated files were altered.

---

## 4. Conclusion

The work product delivered for Milestone M2 by Worker M2-1 satisfies all functional, structural, and integrity requirements.
- Authentic Zod schemas and API types implemented.
- Genuine database soft deletes implemented and verified directly against Prisma.
- Offline bootstrap deadlock cleanly resolved in `TierEnforcementService` and `LicenseService`.
- UI TierGate and Redux synchronization authentically integrated.
- Zero integrity violations, facades, or test-bypassing mechanisms found.

**Binary Verdict**: **CLEAN**

---

## 5. Verification Method

To independently verify the audited claims:

1. **Verify Source Integrity & Schema Definitions**:
   Inspect `src/shared/schemas/index.ts` lines 61–74, 124–136, 150–158, 205–264.
2. **Verify Database Soft-Delete Logic**:
   Inspect `src/main/services/product.service.ts` lines 187–225 and `src/main/services/customer.service.ts` lines 114–139.
3. **Verify Direct Prisma Test Assertions**:
   Inspect `tests/e2e/tier1-features/customers.spec.ts` lines 104–114 and `tests/e2e/tier1-features/products.spec.ts` lines 130–146.
4. **Invalidation Condition**:
   Any hardcoded bypass flag or in-memory array filtering substituting for database queries would invalidate this report. None was detected.
