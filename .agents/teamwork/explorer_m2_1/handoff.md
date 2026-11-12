# Handoff Report: Explorer M2-1 (Schemas & Entity Mutations)

**Milestone**: M2: Schemas, Entity CRUD & Soft Deletes  
**Scope**: Features 5, 6, 7, and 8  
**Investigator**: Explorer M2-1  
**Target Recipient**: Parent Orchestrator (`f992ad38-b65e-4104-bf38-822676860d5e`) & Implementer Worker M2  

---

## 1. Observation

### Observation 1.1: Feature 5 — Product Schemas & Service Gaps
- **File**: `src/shared/schemas/index.ts` (lines 61–82)
  ```typescript
  export const CreateProductSchema = z.object({
      sku: z.string().min(1, 'SKU is required'),
      name: z.string().min(2, 'Name must be at least 2 characters'),
      description: z.string().optional(),
      price: z.number().positive('Price must be positive'),
      cost: z.number().positive('Cost must be positive'),
      categoryId: z.string().uuid('Invalid category ID'),
      supplierId: z.string().uuid('Invalid supplier ID').optional(),
      initialStock: z.number().int().nonnegative().optional(),
      minStock: z.number().int().nonnegative().optional(),
  })
  ```
  `barcode`, `sellType`, and `unitOfMeasure` are absent from `CreateProductSchema` and `UpdateProductSchema`. Furthermore, `cost: z.number().positive()` rejects legitimate 0-cost products (promotional items, giveaways, free samples).
- **File**: `src/main/services/product.service.ts` (lines 9–52, 66–75, 150–158, 210–216)
  - In `ProductService.create`:
    ```typescript
    const product = await prisma.product.create({
        data: {
            sku: data.sku,
            name: data.name,
            description: data.description,
            price: data.price,
            cost: data.cost,
            categoryId: data.categoryId,
            supplierId: data.supplierId,
        },
    ```
    Even though `schema.prisma` models `barcode String? @unique`, `sellType String @default("PACKAGED")`, and `unitOfMeasure String @default("pcs")`, `ProductService.create` completely drops `barcode`, `sellType`, and `unitOfMeasure`.
  - In `ProductService.mapProduct`:
    `barcode` is omitted from the return object, meaning frontend consumers never receive barcodes. If `product.cost` is null in the database, missing fallback causes null propagation into calculations (e.g. `inventory.service.ts` lines 462–463: `product.cost * quantity`).
  - In `ProductService.search`:
    Fuse keys are `['name', 'sku', 'description', 'category.name']`. Barcode searches are unsupported because `'barcode'` is missing from search keys.
  - Unique Constraint Hazard: In SQLite, multiple `""` (empty string) barcodes violate unique index constraints, whereas multiple `NULL` values do not. If frontend passes `barcode: ""`, it must be converted to `null`.

### Observation 1.2: Feature 6 — Customer Schemas & Field Persistence Gaps
- **File**: `src/shared/schemas/index.ts` (lines 137–152)
  ```typescript
  export const CreateCustomerSchema = z.object({
      name: z.string().min(2, 'Name must be at least 2 characters'),
      email: z.string().email('Invalid email').optional().nullable(),
      phone: z.string().optional().nullable(),
      address: z.string().optional().nullable(),
      notes: z.string().optional().nullable(),
  })
  ```
  `nid` (National ID) and `isActive` are absent in `CreateCustomerSchema`. In `UpdateCustomerSchema`, `nid` is absent.
- **File**: `src/main/services/customer.service.ts` (lines 37–46)
  ```typescript
  const customer = await prisma.customer.create({
      data: {
          name: data.name,
          email: data.email,
          phone: data.phone,
          address: data.address,
          notes: data.notes,
          nid: data.nid,
      },
  })
  ```
  `isActive` is omitted from `prisma.customer.create` data, failing to persist customer activation status when provided.
- **File**: `src/shared/types/api.ts` (lines 272–279)
  `CreateCustomerInput` lacks `isActive?: boolean`.

### Observation 1.3: Feature 7 — Loose Product Sale Schema Gaps
- **File**: `src/shared/schemas/index.ts` (lines 118–123)
  ```typescript
  export const SaleItemInputSchema = z.object({
      productId: z.string().uuid('Invalid product ID'),
      quantity: z.number().int().positive('Quantity must be positive'),
      price: z.number().positive('Price must be positive'),
      discount: z.number().nonnegative().optional(),
  })
  ```
  The constraint `.int()` on `quantity` rejects fractional quantities (e.g. `0.5` kg of loose produce, `1.25` L of bulk liquid).
  The constraint `price: z.number().positive()` rejects promotional/free giveaway line items ($0.00).
- **Verified SQLite/Prisma Behavior**:
  Testing direct insertion of fractional quantity `0.5` confirms SQLite and Prisma runtime support decimal numbers for line items without type error.

### Observation 1.4: Feature 8 — Missing Mutation Schemas & Controller Validation Gaps
- **File**: `src/shared/schemas/index.ts`
  Completely missing mutation schemas for:
  1. Returns (`CreateReturnSchema` and `ReturnItemInputSchema`)
  2. Supplier Returns (`CreateSupplierReturnSchema` and `SupplierReturnItemInputSchema`)
  3. Discounts (`CreateDiscountSchema` and `DiscountTypeSchema`)
  4. Purchase Orders (`CreatePurchaseOrderSchema` and `PurchaseOrderItemInputSchema`)
- **File**: `src/main/controllers/index.ts` (lines 447–540)
  ```typescript
  ipcMain.handle(IPC_CHANNELS.RETURNS_CREATE, async (_, data) => {
      return ReturnService.create(data)
  })
  ipcMain.handle(IPC_CHANNELS.SUPPLIER_RETURNS_CREATE, async (_, data) => {
      return SupplierReturnService.create(data)
  })
  ipcMain.handle('discounts:create', async (_, data) => { ... return DiscountService.create(data) })
  ipcMain.handle('purchaseOrders:create', async (_, data) => { ... return PurchaseOrderService.create(data) })
  ```
  All four mutation endpoints execute without Zod input validation (`safeValidate`), and lack `try/catch` error containment wrapping the validation step, allowing malformed IPC payloads to reach the database or crash handlers.

---

## 2. Logic Chain

1. **Feature 5 (Product Persistence & Barcode Bounds)**:
   - *Premise 1*: `prisma/schema.prisma` defines `barcode String? @unique`, `sellType String @default("PACKAGED")`, `unitOfMeasure String @default("pcs")`, and `cost Float`.
   - *Premise 2*: In `src/shared/schemas/index.ts`, `CreateProductSchema` and `UpdateProductSchema` omit `barcode`, `sellType`, and `unitOfMeasure`. `cost` requires `.positive()`, rejecting `0`.
   - *Premise 3*: In `ProductService.create`, `data` passed to `prisma.product.create` excludes `barcode`, `sellType`, and `unitOfMeasure`. In `mapProduct`, `barcode` is dropped, and null cost can crash arithmetic calculations.
   - *Deduction*: Adding `barcode`, `sellType`, `unitOfMeasure`, and non-negative cost to Zod schemas, converting empty string barcodes to `null` (avoiding SQLite UNIQUE collision), persisting them in `ProductService.create` & `update`, and mapping `cost: product.cost ?? 0` ensures complete data fidelity and prevents crashes.

2. **Feature 6 (Customer Schema & National ID)**:
   - *Premise 1*: `Customer` in SQLite includes `nid String?` and `isActive Boolean @default(true)`.
   - *Premise 2*: `CreateCustomerSchema` omits `nid` and `isActive`. `CustomerService.create` omits `isActive`.
   - *Deduction*: Adding `nid: z.string().optional().nullable()` and `isActive: z.boolean().default(true).optional()` to `CreateCustomerSchema`, `nid` to `UpdateCustomerSchema`, and persisting `isActive: data.isActive ?? true` in `CustomerService.create` completes full CRUD persistence.

3. **Feature 7 (Loose Product Sale Validation)**:
   - *Premise 1*: Loose products are sold by fractional weights/volumes (e.g. `0.25` kg, `1.5` kg).
   - *Premise 2*: `SaleItemInputSchema` enforces `quantity: z.number().int().positive()`, throwing Zod validation errors on float values.
   - *Premise 3*: Free line items ($0 unit price) are rejected by `price: z.number().positive()`.
   - *Deduction*: Replacing `.int()` with `quantity: z.number().positive()` and setting `price: z.number().nonnegative()` enables loose product sales and zero-price line items while rejecting negative or zero quantities.

4. **Feature 8 (Mutation Schemas & Controller Wiring)**:
   - *Premise 1*: All IPC mutation controllers must validate incoming payloads via `safeValidate` to guarantee interface contracts and prevent unhandled promise rejections.
   - *Premise 2*: Return, Supplier Return, Discount, and Purchase Order create endpoints currently lack schemas and invoke services directly with raw `data`.
   - *Deduction*: Defining `CreateReturnSchema`, `CreateSupplierReturnSchema`, `CreateDiscountSchema`, and `CreatePurchaseOrderSchema` in `src/shared/schemas/index.ts` and wiring each corresponding IPC handler with `safeValidate` and standard error handling guarantees contract compliance.

---

## 3. Caveats

- **No Caveats** regarding database compatibility: Prisma and SQLite support decimal numbers for line item quantities and nulls for unique barcode columns.
- **Scope Boundary**: Feature 9 (Soft deletes across entities) and Feature 10 (Starter tier gate) belong to peer explorer/worker scopes in M2 and are not modified in this workstream.
- **Cart Redux Slice**: Fractional quantity rounding and display in the UI cart slice belongs to Milestone M4 (Feature 17). The backend schema change in Feature 7 unblocks backend ingestion immediately.

---

## 4. Conclusion & Concrete Worker Instructions

### File Changes Required

#### Target File 1: `src/shared/schemas/index.ts`
1. **Update `CreateProductSchema` & `UpdateProductSchema`**:
   - In `CreateProductSchema`:
     - Add `barcode: z.string().optional().nullable()`
     - Add `sellType: z.enum(['PACKAGED', 'LOOSE']).default('PACKAGED')`
     - Add `unitOfMeasure: z.string().default('pcs')`
     - Change `cost: z.number().positive('Cost must be positive')` to `cost: z.number().nonnegative('Cost must be non-negative')`
     - Change `supplierId` to `.optional().nullable()`
     - Change `description` to `.optional().nullable()`
   - In `UpdateProductSchema`:
     - Add `barcode: z.string().optional().nullable()`
     - Add `sellType: z.enum(['PACKAGED', 'LOOSE']).optional()`
     - Add `unitOfMeasure: z.string().optional()`
     - Change `cost: z.number().positive().optional()` to `cost: z.number().nonnegative().optional()`
2. **Update `SaleItemInputSchema` & `CreateSaleSchema`**:
   - In `SaleItemInputSchema`:
     - Change `quantity: z.number().int().positive('Quantity must be positive')` to `quantity: z.number().positive('Quantity must be positive')`
     - Change `price: z.number().positive('Price must be positive')` to `price: z.number().nonnegative('Price must be non-negative')`
     - Change `discount` to `z.number().nonnegative('Discount must be non-negative').optional()`
   - In `CreateSaleSchema`:
     - Update `customerId: z.string().uuid().optional().nullable()`
3. **Update `CreateCustomerSchema` & `UpdateCustomerSchema`**:
   - In `CreateCustomerSchema`:
     - Add `nid: z.string().optional().nullable()`
     - Add `isActive: z.boolean().default(true).optional()`
   - In `UpdateCustomerSchema`:
     - Add `nid: z.string().optional().nullable()`
     - Ensure `isActive: z.boolean().optional()`
4. **Add Missing Schemas for Feature 8**:
   - `ReturnItemInputSchema` & `CreateReturnSchema`
   - `SupplierReturnItemInputSchema` & `CreateSupplierReturnSchema`
   - `DiscountTypeSchema` & `CreateDiscountSchema`
   - `PurchaseOrderItemInputSchema` & `CreatePurchaseOrderSchema`
   - Export corresponding inferred types.

#### Target File 2: `src/shared/types/api.ts`
- In `CreateCustomerInput`:
  - Add `isActive?: boolean`

#### Target File 3: `src/main/services/product.service.ts`
- In `mapProduct`:
  - Include `barcode: product.barcode ?? undefined`
  - Fallback null cost: `cost: product.cost ?? 0`
  - Fallback sellType: `sellType: product.sellType || 'PACKAGED'`
  - Fallback unitOfMeasure: `unitOfMeasure: product.unitOfMeasure || 'pcs'`
- In `create`:
  - Persist `barcode: (data.barcode && data.barcode.trim() !== '') ? data.barcode.trim() : null`
  - Persist `sellType: data.sellType ?? 'PACKAGED'`
  - Persist `unitOfMeasure: data.unitOfMeasure ?? 'pcs'`
  - Persist `cost: data.cost ?? 0`
- In `update`:
  - Handle empty barcode to prevent unique index collision:
    ```typescript
    const updateData: any = { ...data }
    if (data.barcode !== undefined) {
        updateData.barcode = (data.barcode && data.barcode.trim() !== '') ? data.barcode.trim() : null
    }
    ```
- In `search`:
  - Add `'barcode'` to Fuse search keys: `keys: ['name', 'sku', 'barcode', 'description', 'category.name']`.

#### Target File 4: `src/main/services/customer.service.ts`
- In `create`:
  - Persist `isActive: data.isActive ?? true` alongside `nid: data.nid`.

#### Target File 5: `src/main/controllers/index.ts`
- Import:
  `CreateReturnSchema`, `CreateSupplierReturnSchema`, `CreateDiscountSchema`, `CreatePurchaseOrderSchema`
- In `RETURNS_CREATE`:
  Wrap with `safeValidate(CreateReturnSchema, data)` in `try/catch`.
- In `SUPPLIER_RETURNS_CREATE`:
  Wrap with `safeValidate(CreateSupplierReturnSchema, data)` in `try/catch`.
- In `'discounts:create'`:
  Wrap with `safeValidate(CreateDiscountSchema, data)` in `try/catch`.
- In `'purchaseOrders:create'`:
  Wrap with `safeValidate(CreatePurchaseOrderSchema, data)` in `try/catch`.

---

## 5. Verification Method

### 5.1 Static Verification
Run TypeScript type-checker to ensure zero type errors:
```powershell
npx tsc --noEmit
```
*Expected Result*: Exits with code 0.

### 5.2 Unit & E2E Test Suite Execution
Run the 4-Tier Master E2E test runner:
```powershell
npx tsx tests/e2e/run-all.ts
```
*Expected Result*: All 150 tests across 24 suites pass (100% green).

### 5.3 Adversarial IPC Controller Suite Execution
Run the Adversarial & Stress verification suite:
```powershell
npx tsx tests/adversarial/run-m1-challenge.ts
```
*Expected Result*: All 15 suites and 79 adversarial challenges pass.

### 5.4 Feature-Specific Invalidation Conditions
- Invalidation condition for Feature 5: If product created with barcode "123456789" returns undefined barcode from `getById`, or cost 0 is rejected by validation.
- Invalidation condition for Feature 6: If customer created with `nid: "NID-123"` has null NID or `isActive: false` is overridden to true.
- Invalidation condition for Feature 7: If `SaleItemInputSchema.parse({ productId: uuid, quantity: 0.75, price: 5.50 })` throws ZodError.
- Invalidation condition for Feature 8: If calling IPC handlers with empty payload `{}` does not return `{ success: false, error: ... }`.
