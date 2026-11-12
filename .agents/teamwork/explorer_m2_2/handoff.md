# Handoff Report: Explorer M2-2 (Relational Soft-Delete Integrity & FK Crash Protection)

**Task**: Feature 9 of Milestone M2 — Relational Soft-Delete Integrity & Foreign Key Crash Protection  
**Target Entities**: `User`, `Customer`, `Product`, `Category`, `Supplier` (with `Inventory`, `SaleItem`, `ReturnItem`, `PurchaseOrderItem`, `InventoryBatch` downstream relations)  
**Status**: Investigation Complete — Self-Contained Specification & Implementation Blueprints Ready

---

## 1. Observation

### 1.1 Schema Observations (`prisma/schema.prisma`)
- **`User` (lines 42–54)**:
  - Has `isActive Boolean @default(true)` (line 48) and `deletedAt DateTime?` (line 52).
  - Referenced by `Sale.userId` (line 137: `user User @relation(fields: [userId], references: [id])`) without cascade deletion (`RESTRICT`).
- **`Customer` (lines 212–226)**:
  - Has `isActive Boolean @default(true)` (line 220) and `deletedAt DateTime?` (line 224).
  - Referenced by `Sale.customerId` (line 139: `customer Customer? @relation(fields: [customerId], references: [id])`) without cascade deletion (`RESTRICT`).
- **`Category` (lines 60–68)**:
  - Has `deletedAt DateTime?` (line 66).
  - **Does NOT have `isActive`**. Any attempt to set `isActive` on `Category` results in TypeScript compiler error `TS2322: Object literal may only specify known properties`.
  - Referenced by `Product.categoryId` (line 79: `category Category @relation(fields: [categoryId], references: [id])`) without cascade deletion (`RESTRICT`).
- **`Supplier` (lines 228–246)**:
  - Has `isActive Boolean @default(true)` (line 237) and `deletedAt DateTime?` (line 241).
  - Referenced by `Product.supplierId` (line 81), `SupplierReturn.supplierId` (line 255), and `PurchaseOrder.supplierId` (line 332) without cascade deletion (`RESTRICT`).
- **`Product` (lines 70–94)**:
  - Has `isActive Boolean @default(true)` (line 85) and `deletedAt DateTime?` (line 89).
  - Referenced by `Inventory.productId` (line 103), `SaleItem.productId` (line 159), `ReturnItem.productId` (line 196), `SupplierReturnItem.productId` (line 274), and `PurchaseOrderItem.productId` (line 351).
- **`Inventory` (lines 100–112)**:
  - Has `deletedAt DateTime?` (line 110).
  - Referenced by `InventoryBatch.inventoryId` (line 117: `inventory Inventory @relation(fields: [inventoryId], references: [id])`) without cascade deletion (`RESTRICT`).

### 1.2 Service Layer Hard Deletes & Missing Read Filters

#### A. `src/main/services/user.service.ts`
- **Hard Delete (lines 165–184)**:
  ```typescript
  175: await prisma.user.delete({
  176:     where: { id },
  177: })
  ```
  Fails with Prisma error `P2003: Foreign key constraint failed on the field: (not available)` when the user has authored any sales (`Sale.userId`).
- **Missing `deletedAt: null` in reads**:
  - `getAll()` (line 61): `await prisma.user.findMany({ orderBy: { createdAt: 'desc' } })` returns soft-deleted users.
  - `getById()` (line 86): `await prisma.user.findUnique({ where: { id } })` returns soft-deleted users.
  - `create()` (line 21): `findFirst({ where: { role: 'SHOP_OWNER' } })` counts soft-deleted shop owners.

#### B. `src/main/services/customer.service.ts`
- **Hard Delete (lines 105–118)**:
  ```typescript
  108: await prisma.customer.delete({
  109:     where: { id },
  110: })
  ```
  Fails with Prisma error `P2003: Foreign key constraint failed` when the customer is referenced in any historic `Sale` record (`Sale.customerId`).
- **Missing `deletedAt: null` in reads**:
  - `getAll()` (line 59): `await prisma.customer.findMany({ orderBy: { name: 'asc' } })` returns soft-deleted customers.
  - `getById()` (line 73): `await prisma.customer.findUnique({ where: { id } })` returns soft-deleted customers.

#### C. `src/main/services/category.service.ts`
- **Hard Delete & Flawed Check (lines 82–103)**:
  ```typescript
  87:  const productCount = await prisma.product.count({
  88:      where: { categoryId: id },
  89:  })
  90:  if (productCount > 0) {
  91:      return { success: false, error: 'Cannot delete category with products' }
  92:  }
  93:
  94:  await prisma.category.delete({
  95:      where: { id },
  96:  })
  ```
  Two critical bugs:
  1. `productCount` checks all products without filtering `deletedAt: null`. If products were soft-deleted, the category is permanently blocked from deletion.
  2. If `productCount` were bypassed or 0, `prisma.category.delete` executes a hard delete. Any soft-deleted product row in the SQLite `Product` table still references `categoryId`, triggering `P2003: Foreign key constraint failed` and crashing the transaction.
- **Missing `deletedAt: null` in reads**:
  - `getAll()` (line 39): `await prisma.category.findMany({ orderBy: { name: 'asc' } })` returns soft-deleted categories.
  - Missing `getById()` method entirely.

#### D. `src/main/services/supplier.service.ts`
- **Hard Delete & Flawed Check (lines 92–114)**:
  ```typescript
  97:  const productCount = await prisma.product.count({
  98:      where: { supplierId: id },
  99:  })
  100: if (productCount > 0) {
  101:     return { success: false, error: 'Cannot delete supplier with associated products' }
  102: }
  103:
  104: await prisma.supplier.delete({
  105:     where: { id },
  106: })
  ```
  Two critical bugs:
  1. `productCount` does not filter `deletedAt: null`.
  2. Even if `productCount === 0`, if the supplier has any `PurchaseOrder` or `SupplierReturn`, `prisma.supplier.delete` triggers an immediate SQLite FK `RESTRICT` error crash.
- **Missing `deletedAt: null` in reads**:
  - `getAll()` (line 47): `await prisma.supplier.findMany({ orderBy: { name: 'asc' } })` returns soft-deleted suppliers.
  - `getById()` (line 61): `await prisma.supplier.findUnique({ where: { id } })` returns soft-deleted suppliers.

#### E. `src/main/services/product.service.ts`
- **Destructive Deletion Cascade (lines 170–195)**:
  ```typescript
  175: await prisma.inventory.deleteMany({
  176:     where: { productId: id },
  177: })
  ...
  183: await prisma.product.delete({
  184:     where: { id },
  185: })
  ```
  Multiple critical crashes:
  1. `prisma.inventory.deleteMany`: If inventory has batches in `InventoryBatch`, SQLite throws FK RESTRICT error on `InventoryBatch.inventoryId`.
  2. `prisma.product.delete`: If product has ever appeared in `SaleItem`, `ReturnItem`, `SupplierReturnItem`, or `PurchaseOrderItem`, SQLite throws FK RESTRICT error.
- **Missing `deletedAt: null` in reads**:
  - `getAll()` (line 104): `await prisma.product.findMany({ include: { ... }, orderBy: { name: 'asc' } })` returns soft-deleted products.
  - `getById()` (line 126): `await prisma.product.findUnique({ where: { id } })` returns soft-deleted products.

### 1.3 Reference Architecture Already Implemented in Other Services
- `src/main/services/discount.service.ts`:
  - `getAll()` (line 46): `await prisma.discount.findMany({ where: { deletedAt: null }, ... })`
  - `validate()` (line 67): `if (!discount || discount.deletedAt) return { valid: false, error: 'Invalid discount code' }`
  - `delete()` (line 131): `await prisma.discount.update({ where: { id }, data: { deletedAt: new Date() } })`
- `src/main/services/purchaseOrder.service.ts`:
  - `getAll()` (line 56): `await prisma.purchaseOrder.findMany({ where: { deletedAt: null }, ... })`
  - `getById()` (line 85): `if (!order || order.deletedAt) return { success: false, error: 'Purchase order not found' }`
  - `delete()` (line 183): `await prisma.purchaseOrder.update({ where: { id }, data: { deletedAt: new Date() } })`

### 1.4 Existing Test Assertions in `tests/e2e/tier1-features/`
- `customers.spec.ts` (TC-CU8, lines 104–105): `expect(await prisma.customer.findUnique({ where: { id: tempId } })).toBeNull()`
- `categories.spec.ts` (TC-C6, lines 84–85): `expect(await prisma.category.findUnique({ where: { id: isolatedId } })).toBeNull()`
- `products.spec.ts` (TC-P7, lines 131–136): `expect(await prisma.product.findUnique({ where: { id: tempId } })).toBeNull()` and `expect(await prisma.inventory.findUnique({ where: { productId: tempId } })).toBeNull()`
- `suppliers.spec.ts` (TC-SP8, lines 117–118): `expect(await prisma.supplier.findUnique({ where: { id: tempId } })).toBeNull()`
- Boundary tests (`TC-CU-B3`, `TC-C-B2`, `TC-SP-B3`) expect `Failed to delete <entity>` when attempting to delete a non-existent or invalid ID.
- Cross-feature test `TC-X8` (`cross-feature.spec.ts`, lines 348–355): Attempts to delete category with product (fails), deletes product, then deletes category (must succeed).

---

## 2. Logic Chain

1. **Root Cause Identification**:
   - In SQLite via Prisma, all foreign key relationships without `@relation(..., onDelete: Cascade)` enforce `RESTRICT` at the database level.
   - Any service executing `prisma.<model>.delete({ where: { id } })` will trigger unhandled exception `P2003: Foreign key constraint failed` whenever foreign keys in child tables exist.
   - For POS/IMS, transactional records (`Sale`, `SaleItem`, `Return`, `SupplierReturn`, `PurchaseOrder`, `InventoryBatch`) must preserve historical referential integrity. Purging parent entities corrupts accounting and inventory logs.

2. **Soft-Delete Uniformity**:
   - `prisma/schema.prisma` already defines `deletedAt DateTime?` across all relevant tables (`User`, `Customer`, `Product`, `Category`, `Supplier`, `Inventory`, `InventoryBatch`, `Sale`, etc.).
   - Entities possessing `isActive` (`User`, `Customer`, `Product`, `Supplier`) must set both `deletedAt: new Date()` and `isActive: false` upon deletion.
   - `Category` does not have `isActive`; its update mutation must set only `deletedAt: new Date()`.
   - `Product` deletion must additionally soft-delete linked inventory records (`prisma.inventory.updateMany({ where: { productId: id, deletedAt: null }, data: { deletedAt: new Date() } })`).

3. **Read Query Filtration**:
   - Every read method (`getAll`, `getById`, `search`, and relational child counts) must filter `where: { deletedAt: null }`.
   - `CategoryService.delete` must count only active products (`where: { categoryId: id, deletedAt: null }`). If active products exist, it returns `{ success: false, error: 'Cannot delete category with products' }`. If all products in the category are soft-deleted or none exist, soft-deleting the category succeeds without FK constraint violation.
   - `SupplierService.delete` must count only active products (`where: { supplierId: id, deletedAt: null }`). Soft-deleting the supplier preserves references in historic `PurchaseOrder` and `SupplierReturn` tables without FK crashes.
   - `UserService.delete` prevents deleting `SHOP_OWNER`, and soft-deletes cashiers/admins while preserving `Sale.userId` audit trails.

4. **Preserving Boundary and Contract Compatibility**:
   - If a target entity ID is not found or has already been soft-deleted (`deletedAt !== null`), delete operations must reject the operation with `{ success: false, error: 'Failed to delete <entity>' }` (or `'User not found'` for UserService), preserving compatibility with the boundary test suite (`TC-CU-B3`, `TC-C-B2`, `TC-SP-B3`).
   - The Tier 1 feature tests (`TC-CU8`, `TC-C6`, `TC-P7`, `TC-SP8`) must be updated to assert the soft-delete contract (`deletedAt !== null`, entity excluded from `getAll()` and `getById()`) rather than expecting database hard-null removal.

---

## 3. Caveats

1. **Unique Key Behavior with Soft Deletes in SQLite**:
   - SQLite unique indexes (e.g., `User.email @unique`, `Category.name @unique`, `Product.sku @unique`) apply table-wide across both active and soft-deleted rows. If an entity is soft-deleted, creating a new entity with the exact same unique key will be rejected with `Email already exists`, `Category already exists`, or `SKU already exists`. This is expected behavior under the current schema without raw SQLite partial index migrations.
2. **Cloud Sync Consideration (Milestone M4 Preview)**:
   - Feature 26 ("Supabase Sync DDL & Soft Deletes") will synchronize soft-deleted records to PostgreSQL via the cloud sync pipeline. The `deletedAt` timestamp set in M2 serves as the sync delta marker.
3. **No Caveats on Other Entity Models**:
   - `Discount` and `PurchaseOrder` were already verified to follow the soft-delete pattern; no regressions or changes required there.

---

## 4. Conclusion & Precise Worker Implementation Blueprints

The Worker assigned to Milestone M2 Feature 9 must apply the following exact changes:

### Blueprint 1: `src/main/services/user.service.ts`

```typescript
// Replace lines 20-27 in UserService.create:
            if (data.role === 'SHOP_OWNER') {
                const existingOwner = await prisma.user.findFirst({
                    where: { role: 'SHOP_OWNER', deletedAt: null },
                })
                if (existingOwner) {
                    return { success: false, error: 'A Shop Owner already exists. Only one Shop Owner is allowed.' }
                }
            }

// Replace lines 58-81 in UserService.getAll:
    static async getAll(): Promise<ApiResponse<User[]>> {
        try {
            const prisma = getPrismaClient()
            const users = await prisma.user.findMany({
                where: { deletedAt: null },
                orderBy: { createdAt: 'desc' },
            })

            return {
                success: true,
                data: users.map((user) => ({
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    role: user.role as User['role'],
                    isActive: user.isActive,
                    createdAt: user.createdAt.toISOString(),
                    updatedAt: user.updatedAt.toISOString(),
                })),
            }
        } catch (error) {
            console.error('Get all users error:', error)
            return { success: false, error: 'Failed to fetch users' }
        }
    }

// Replace lines 83-110 in UserService.getById:
    static async getById(id: string): Promise<ApiResponse<User>> {
        try {
            const prisma = getPrismaClient()
            const user = await prisma.user.findFirst({
                where: { id, deletedAt: null },
            })

            if (!user) {
                return { success: false, error: 'User not found' }
            }

            return {
                success: true,
                data: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    role: user.role as User['role'],
                    isActive: user.isActive,
                    createdAt: user.createdAt.toISOString(),
                    updatedAt: user.updatedAt.toISOString(),
                },
            }
        } catch (error) {
            console.error('Get user by id error:', error)
            return { success: false, error: 'Failed to fetch user' }
        }
    }

// Replace lines 112-163 in UserService.update:
    static async update(id: string, data: UpdateUserInput): Promise<ApiResponse<User>> {
        try {
            const prisma = getPrismaClient()

            // Get the current user
            const currentUser = await prisma.user.findFirst({ where: { id, deletedAt: null } })
            if (!currentUser) {
                return { success: false, error: 'User not found' }
            }

            // Prevent changing SHOP_OWNER's role
            if (currentUser.role === 'SHOP_OWNER' && data.role && data.role !== 'SHOP_OWNER') {
                return { success: false, error: 'Cannot change the Shop Owner role. Transfer ownership first.' }
            }

            // Prevent promoting someone to SHOP_OWNER if one already exists
            if (data.role === 'SHOP_OWNER' && currentUser.role !== 'SHOP_OWNER') {
                const existingOwner = await prisma.user.findFirst({
                    where: { role: 'SHOP_OWNER', deletedAt: null },
                })
                if (existingOwner) {
                    return { success: false, error: 'A Shop Owner already exists. Only one Shop Owner is allowed.' }
                }
            }

            const updateData: Record<string, unknown> = { ...data }
            if (data.password) {
                updateData.password = await hashPassword(data.password)
            }

            const user = await prisma.user.update({
                where: { id },
                data: updateData,
            })

            return {
                success: true,
                data: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    role: user.role as User['role'],
                    isActive: user.isActive,
                    createdAt: user.createdAt.toISOString(),
                    updatedAt: user.updatedAt.toISOString(),
                },
            }
        } catch (error) {
            console.error('Update user error:', error)
            return { success: false, error: 'Failed to update user' }
        }
    }

// Replace lines 165-184 in UserService.delete:
    static async delete(id: string): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()

            const user = await prisma.user.findFirst({ where: { id, deletedAt: null } })
            if (!user) {
                return { success: false, error: 'User not found' }
            }

            if (user.role === 'SHOP_OWNER') {
                return { success: false, error: 'Cannot delete the Shop Owner account.' }
            }

            await prisma.user.update({
                where: { id },
                data: {
                    deletedAt: new Date(),
                    isActive: false,
                },
            })

            return { success: true, data: true }
        } catch (error) {
            console.error('Delete user error:', error)
            return { success: false, error: 'Failed to delete user' }
        }
    }
```

---

### Blueprint 2: `src/main/services/customer.service.ts`

```typescript
// Replace lines 56-68 in CustomerService.getAll:
    static async getAll(): Promise<ApiResponse<Customer[]>> {
        try {
            const prisma = getPrismaClient()
            const customers = await prisma.customer.findMany({
                where: { deletedAt: null },
                orderBy: { name: 'asc' },
            })

            return { success: true, data: customers.map(this.mapCustomer) }
        } catch (error) {
            console.error('Get all customers error:', error)
            return { success: false, error: 'Failed to fetch customers' }
        }
    }

// Replace lines 70-86 in CustomerService.getById:
    static async getById(id: string): Promise<ApiResponse<Customer>> {
        try {
            const prisma = getPrismaClient()
            const customer = await prisma.customer.findFirst({
                where: { id, deletedAt: null },
            })

            if (!customer) {
                return { success: false, error: 'Customer not found' }
            }

            return { success: true, data: this.mapCustomer(customer) }
        } catch (error) {
            console.error('Get customer by id error:', error)
            return { success: false, error: 'Failed to fetch customer' }
        }
    }

// Replace lines 88-103 in CustomerService.update:
    static async update(id: string, data: UpdateCustomerInput): Promise<ApiResponse<Customer>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.customer.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to update customer' }
            }

            const customer = await prisma.customer.update({
                where: { id },
                data,
            })

            this.fuseInstance = null
            return { success: true, data: this.mapCustomer(customer) }
        } catch (error) {
            console.error('Update customer error:', error)
            return { success: false, error: 'Failed to update customer' }
        }
    }

// Replace lines 105-118 in CustomerService.delete:
    static async delete(id: string): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.customer.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to delete customer' }
            }

            await prisma.customer.update({
                where: { id },
                data: {
                    deletedAt: new Date(),
                    isActive: false,
                },
            })

            this.fuseInstance = null
            return { success: true, data: true }
        } catch (error) {
            console.error('Delete customer error:', error)
            return { success: false, error: 'Failed to delete customer' }
        }
    }
```

---

### Blueprint 3: `src/main/services/category.service.ts`

```typescript
// Replace lines 36-56 in CategoryService.getAll:
    static async getAll(): Promise<ApiResponse<Category[]>> {
        try {
            const prisma = getPrismaClient()
            const categories = await prisma.category.findMany({
                where: { deletedAt: null },
                orderBy: { name: 'asc' },
            })

            return {
                success: true,
                data: categories.map((cat) => ({
                    id: cat.id,
                    name: cat.name,
                    createdAt: cat.createdAt.toISOString(),
                    updatedAt: cat.updatedAt.toISOString(),
                })),
            }
        } catch (error) {
            console.error('Get all categories error:', error)
            return { success: false, error: 'Failed to fetch categories' }
        }
    }

// Add CategoryService.getById:
    static async getById(id: string): Promise<ApiResponse<Category>> {
        try {
            const prisma = getPrismaClient()
            const category = await prisma.category.findFirst({
                where: { id, deletedAt: null },
            })

            if (!category) {
                return { success: false, error: 'Category not found' }
            }

            return {
                success: true,
                data: {
                    id: category.id,
                    name: category.name,
                    createdAt: category.createdAt.toISOString(),
                    updatedAt: category.updatedAt.toISOString(),
                },
            }
        } catch (error) {
            console.error('Get category by id error:', error)
            return { success: false, error: 'Failed to fetch category' }
        }
    }

// Replace lines 58-80 in CategoryService.update:
    static async update(id: string, data: Partial<CreateCategoryInput>): Promise<ApiResponse<Category>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.category.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to update category' }
            }

            const category = await prisma.category.update({
                where: { id },
                data,
            })

            return {
                success: true,
                data: {
                    id: category.id,
                    name: category.name,
                    createdAt: category.createdAt.toISOString(),
                    updatedAt: category.updatedAt.toISOString(),
                },
            }
        } catch (error) {
            console.error('Update category error:', error)
            return { success: false, error: 'Failed to update category' }
        }
    }

// Replace lines 82-103 in CategoryService.delete:
    static async delete(id: string): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.category.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to delete category' }
            }

            // Check if category has active products
            const productCount = await prisma.product.count({
                where: { categoryId: id, deletedAt: null },
            })
            if (productCount > 0) {
                return { success: false, error: 'Cannot delete category with products' }
            }

            await prisma.category.update({
                where: { id },
                data: { deletedAt: new Date() },
            })

            return { success: true, data: true }
        } catch (error) {
            console.error('Delete category error:', error)
            return { success: false, error: 'Failed to delete category' }
        }
    }
```

---

### Blueprint 4: `src/main/services/supplier.service.ts`

```typescript
// Replace lines 44-56 in SupplierService.getAll:
    static async getAll(): Promise<ApiResponse<Supplier[]>> {
        try {
            const prisma = getPrismaClient()
            const suppliers = await prisma.supplier.findMany({
                where: { deletedAt: null },
                orderBy: { name: 'asc' },
            })

            return { success: true, data: suppliers.map(this.mapSupplier) }
        } catch (error) {
            console.error('Get all suppliers error:', error)
            return { success: false, error: 'Failed to fetch suppliers' }
        }
    }

// Replace lines 58-74 in SupplierService.getById:
    static async getById(id: string): Promise<ApiResponse<Supplier>> {
        try {
            const prisma = getPrismaClient()
            const supplier = await prisma.supplier.findFirst({
                where: { id, deletedAt: null },
            })

            if (!supplier) {
                return { success: false, error: 'Supplier not found' }
            }

            return { success: true, data: this.mapSupplier(supplier) }
        } catch (error) {
            console.error('Get supplier by id error:', error)
            return { success: false, error: 'Failed to fetch supplier' }
        }
    }

// Replace lines 76-90 in SupplierService.update:
    static async update(id: string, data: UpdateSupplierInput): Promise<ApiResponse<Supplier>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.supplier.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to update supplier' }
            }

            const supplier = await prisma.supplier.update({
                where: { id },
                data,
            })

            return { success: true, data: this.mapSupplier(supplier) }
        } catch (error) {
            console.error('Update supplier error:', error)
            return { success: false, error: 'Failed to update supplier' }
        }
    }

// Replace lines 92-113 in SupplierService.delete:
    static async delete(id: string): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.supplier.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to delete supplier' }
            }

            // Check if supplier has active products
            const productCount = await prisma.product.count({
                where: { supplierId: id, deletedAt: null },
            })
            if (productCount > 0) {
                return { success: false, error: 'Cannot delete supplier with associated products' }
            }

            await prisma.supplier.update({
                where: { id },
                data: {
                    deletedAt: new Date(),
                    isActive: false,
                },
            })

            return { success: true, data: true }
        } catch (error) {
            console.error('Delete supplier error:', error)
            return { success: false, error: 'Failed to delete supplier' }
        }
    }
```

---

### Blueprint 5: `src/main/services/product.service.ts`

```typescript
// Replace lines 101-121 in ProductService.getAll:
    static async getAll(): Promise<ApiResponse<Product[]>> {
        try {
            const prisma = getPrismaClient()
            const products = await prisma.product.findMany({
                where: { deletedAt: null },
                include: {
                    category: true,
                    supplier: true,
                    inventory: true,
                },
                orderBy: { name: 'asc' },
            })

            return {
                success: true,
                data: products.map(this.mapProduct),
            }
        } catch (error) {
            console.error('Get all products error:', error)
            return { success: false, error: 'Failed to fetch products' }
        }
    }

// Replace lines 123-144 in ProductService.getById:
    static async getById(id: string): Promise<ApiResponse<Product>> {
        try {
            const prisma = getPrismaClient()
            const product = await prisma.product.findFirst({
                where: { id, deletedAt: null },
                include: {
                    category: true,
                    supplier: true,
                    inventory: true,
                },
            })

            if (!product) {
                return { success: false, error: 'Product not found' }
            }

            return { success: true, data: this.mapProduct(product) }
        } catch (error) {
            console.error('Get product by id error:', error)
            return { success: false, error: 'Failed to fetch product' }
        }
    }

// Replace lines 146-168 in ProductService.update:
    static async update(id: string, data: UpdateProductInput): Promise<ApiResponse<Product>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.product.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to update product' }
            }

            const product = await prisma.product.update({
                where: { id },
                data,
                include: {
                    category: true,
                    supplier: true,
                    inventory: true,
                },
            })

            // Invalidate Fuse cache
            this.fuseInstance = null

            return { success: true, data: this.mapProduct(product) }
        } catch (error) {
            console.error('Update product error:', error)
            return { success: false, error: 'Failed to update product' }
        }
    }

// Replace lines 170-195 in ProductService.delete:
    static async delete(id: string): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.product.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to delete product' }
            }

            // Soft-delete related inventory
            await prisma.inventory.updateMany({
                where: { productId: id, deletedAt: null },
                data: { deletedAt: new Date() },
            })

            // Cleanup notifications
            const { NotificationService } = await import('./notification.service')
            await NotificationService.deleteByProductId(id)

            // Soft-delete product
            await prisma.product.update({
                where: { id },
                data: {
                    deletedAt: new Date(),
                    isActive: false,
                },
            })

            // Invalidate Fuse cache
            this.fuseInstance = null

            return { success: true, data: true }
        } catch (error) {
            console.error('Delete product error:', error)
            return { success: false, error: 'Failed to delete product' }
        }
    }
```

---

### Blueprint 6: Updating Tier 1 Tests for Soft-Delete Contracts

Update lines in `tests/e2e/tier1-features/`:

1. **`customers.spec.ts` (TC-CU8, replace lines 104–105)**:
   ```typescript
            const check = await prisma.customer.findUnique({ where: { id: tempId } });
            expect(check).toBeDefined();
            expect(check?.deletedAt).toBeDefined();
            expect(check?.isActive).toBe(false);

            const readRes = await CustomerService.getById(tempId);
            expect(readRes.success).toBe(false);

            const allRes = await CustomerService.getAll();
            expect(allRes.data?.some(c => c.id === tempId)).toBe(false);
   ```

2. **`categories.spec.ts` (TC-C6, replace lines 84–85)**:
   ```typescript
            const check = await prisma.category.findUnique({ where: { id: isolatedId } });
            expect(check).toBeDefined();
            expect(check?.deletedAt).toBeDefined();

            const allRes = await CategoryService.getAll();
            expect(allRes.data?.some(c => c.id === isolatedId)).toBe(false);
   ```

3. **`suppliers.spec.ts` (TC-SP8, replace lines 117–118)**:
   ```typescript
            const check = await prisma.supplier.findUnique({ where: { id: tempId } });
            expect(check).toBeDefined();
            expect(check?.deletedAt).toBeDefined();
            expect(check?.isActive).toBe(false);

            const readRes = await SupplierService.getById(tempId);
            expect(readRes.success).toBe(false);

            const allRes = await SupplierService.getAll();
            expect(allRes.data?.some(s => s.id === tempId)).toBe(false);
   ```

4. **`products.spec.ts` (TC-P7, replace lines 130–137)**:
   ```typescript
            // Verify product is soft-deleted
            const checkProd = await prisma.product.findUnique({ where: { id: tempId } });
            expect(checkProd).toBeDefined();
            expect(checkProd?.deletedAt).toBeDefined();
            expect(checkProd?.isActive).toBe(false);

            const readRes = await ProductService.getById(tempId);
            expect(readRes.success).toBe(false);

            const allRes = await ProductService.getAll();
            expect(allRes.data?.some(p => p.id === tempId)).toBe(false);

            // Verify inventory is also soft-deleted
            const checkInv = await prisma.inventory.findUnique({ where: { productId: tempId } });
            expect(checkInv).toBeDefined();
            expect(checkInv?.deletedAt).toBeDefined();
   ```

---

## 5. Verification Method

To independently verify after implementation:

1. **Compilation Check**:
   ```bash
   npx tsc -b
   ```
   Must compile cleanly with 0 TypeScript errors.

2. **Run Existing Test Suite**:
   ```bash
   npx tsx tests/e2e/run-all.ts
   ```
   All 150 tests across 24 test suites must pass.

3. **Adversarial FK Crash Protection Verification**:
   Execute the 5 foreign key crash test scenarios:
   - Create customer with sale -> delete customer -> Verify operation succeeds, customer has `deletedAt !== null`, sale record preserved without SQLite P2003 error.
   - Create product with sale item and inventory batch -> delete product -> Verify operation succeeds, product and inventory have `deletedAt !== null`, sale item preserved without SQLite P2003 error.
   - Create category with soft-deleted product -> delete category -> Verify operation succeeds without SQLite P2003 error.
   - Create supplier with purchase order -> delete supplier -> Verify operation succeeds without SQLite P2003 error.
   - Create cashier user with sale -> delete user -> Verify operation succeeds without SQLite P2003 error. Verify shop owner deletion is blocked.

4. **Invalidation Conditions**:
   - Any service executing `prisma.<model>.delete` on `User`, `Customer`, `Product`, `Category`, or `Supplier`.
   - `prisma.category.update` attempting to set `isActive: false` (violating `schema.prisma`).
   - `getAll()` or `getById()` returning rows where `deletedAt !== null`.
