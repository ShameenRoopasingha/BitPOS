# POS E2E Test Infrastructure & Test Architecture

## 1. Executive Summary

This document describes the End-to-End (E2E) testing infrastructure built for the Point of Sale (POS) desktop application. The test suite provides rigorous, automated verification of all core business services and database interactions across four testing tiers.

- **Total Test Suites**: 20
- **Total Test Cases**: 129
- **Current Pass Rate**: 100% (129 passed, 0 failed)
- **Primary Execution Command**: `npm test` or `npx tsx tests/e2e/run-all.ts`
- **Execution Time**: ~7.0s

---

## 2. Test Architecture

The testing infrastructure is built natively with TypeScript and `tsx` to run in a standalone Node.js environment without requiring a running Electron window or display server.

```
tests/e2e/
├── bootstrap.ts                     # Preloads mock Electron environment into Node runtime
├── runner.ts                        # Zero-dependency test runner & assertion framework
├── harness.ts                       # Test database harness, auth context & entity lifecycle
├── run-all.ts                       # Master test suite runner
├── tier1-features/                  # Tier 1: Feature Coverage (63 tests)
│   ├── products.spec.ts             # 7 tests
│   ├── categories.spec.ts           # 6 tests
│   ├── inventory.spec.ts            # 6 tests
│   ├── customers.spec.ts            # 8 tests
│   ├── sales.spec.ts                # 6 tests
│   ├── returns.spec.ts              # 7 tests
│   ├── discounts.spec.ts            # 8 tests
│   ├── suppliers.spec.ts            # 8 tests
│   └── purchaseOrders.spec.ts       # 7 tests
├── tier2-boundaries/                # Tier 2: Boundary & Corner Cases (53 tests)
│   ├── products-boundaries.spec.ts  # 6 tests
│   ├── categories-boundaries.spec.ts# 5 tests
│   ├── inventory-boundaries.spec.ts # 6 tests
│   ├── customers-boundaries.spec.ts # 6 tests
│   ├── sales-boundaries.spec.ts     # 6 tests
│   ├── returns-boundaries.spec.ts   # 6 tests
│   ├── discounts-boundaries.spec.ts # 6 tests
│   ├── suppliers-boundaries.spec.ts # 6 tests
│   └── purchaseOrders-boundaries.spec.ts # 6 tests
├── tier3-combinations/              # Tier 3: Cross-Feature Interactions (8 tests)
│   └── cross-feature.spec.ts        # 8 tests
└── tier4-scenarios/                 # Tier 4: Real-World Scenarios (5 tests)
    └── real-world-scenarios.spec.ts # 5 tests
```

### 2.1 Electron Runtime Mocking (`tests/e2e/bootstrap.ts`)
The POS application's database initialisation module (`src/main/database/index.ts`) imports `app` from `electron` to determine the database file path via `app.isPackaged` and `app.getPath('userData')`.
In standard Node.js, `require('electron')` resolves to a path string pointing to `electron.exe`, which throws a `TypeError: Cannot read properties of string (reading 'isPackaged')`.

`bootstrap.ts` resolves this by injecting a synthetic mock into `require.cache[require.resolve('electron')]` before any application modules are evaluated:
- Provides `app.isPackaged = false` and `app.getPath = () => process.cwd()`.
- Provides mock `ipcMain` handlers (`handle`, `on`, `removeHandler`).
- Ensures seamless execution directly under `tsx` without spawning Electron.

### 2.2 Custom Test Runner (`tests/e2e/runner.ts`)
A lightweight, zero-dependency test runner providing standard BDD primitives:
- `describe(title, fn)`: Nested or flat test suite definition.
- `it(title, fn)`: Asynchronous or synchronous test case execution.
- Lifecycle hooks: `beforeAll`, `afterAll`, `beforeEach`, `afterEach`.
- Built-in assertion engine (`expect`):
  - `.toBe(expected)`, `.toEqual(expected)`
  - `.toBeTruthy()`, `.toBeFalsy()`, `.toBeNull()`, `.toBeDefined()`, `.toBeUndefined()`
  - `.toBeGreaterThan(n)`, `.toBeGreaterThanOrEqual(n)`, `.toBeLessThan(n)`, `.toBeLessThanOrEqual(n)`
  - `.toContain(item)`, `.toMatch(regex)`
  - `.toThrow(expectedMessage?)`
  - Inverted assertions with `.not.*`
- Colored ANSI terminal output, suite nesting, millisecond timing, and complete failure diagnostics.

### 2.3 Test Database Harness (`tests/e2e/harness.ts`)
Maintains data integrity, isolation, and teardown across test runs:
- **Prisma Connection**: Direct access to `prisma` client for setup and state assertions.
- **Session Authentication**: `ensureAuthenticatedUser()` sets up an active user and populates `AuthService.currentSession` to satisfy service-level permission and user ID requirements.
- **Entity Tracking & Teardown**: `trackEntity(table, id)` tracks created test entities in reverse-dependency order. `cleanupTrackedEntities()` cascades deletions so tests never leave orphaned records in `dev.db`.
- **Purchase Order Collision Pre-Clearing**: `clearTestPurchaseOrders()` cleanly handles soft-deleted test purchase orders to prevent unique constraint collisions.
- **Unique Generators**: Helper functions (`createUniqueSku`, `createUniqueBarcode`, `createUniqueEmail`, `createUniquePhone`, etc.) ensure zero collisions between concurrent or repeated test runs.

---

## 3. The 4-Tier Test Suite Specification

### Tier 1: Feature Coverage (63 Tests across 9 Features)
Exercises primary functional paths and contract compliance for every service:
1. **Products (`products.spec.ts` - 7 tests)**:
   - Create product with valid fields
   - Retrieve product by ID
   - Retrieve product list with pagination
   - Search products by query string
   - Update product details
   - Soft-delete product
   - Sku uniqueness enforcement
2. **Categories (`categories.spec.ts` - 6 tests)**:
   - Create category
   - Retrieve category by ID
   - List all active categories
   - Update category name
   - Soft-delete category
   - Name uniqueness validation
3. **Inventory (`inventory.spec.ts` - 6 tests)**:
   - Query inventory status by product ID
   - List low stock items
   - Add stock adjustment (INCREASE)
   - Add stock adjustment (DECREASE / DAMAGE)
   - Add inventory batch with expiry
   - Recalculate total quantity from batches
4. **Customers (`customers.spec.ts` - 8 tests)**:
   - Create customer with required and optional fields
   - Retrieve customer by ID
   - List customers with pagination
   - Search customers by name/email/phone
   - Update customer details
   - Soft-delete customer
   - Retrieve customer purchase history
   - Unique email and phone validation
5. **Sales (`sales.spec.ts` - 6 tests)**:
   - Complete standard sale with items and cash payment
   - Complete sale with multiple items and card payment
   - Retrieve sale by ID
   - List sales by date range
   - Void sale and verify VOIDED status
   - Verify sale invoice number formatting (`INV-...`)
6. **Returns (`returns.spec.ts` - 7 tests)**:
   - Create return for an existing sale
   - Validate return reason matching ('defective', 'damaged', etc.)
   - Calculate return refund amounts accurately
   - Retrieve returns by sale ID
   - Update return status
   - Disallow returning items from non-existent sale
   - Disallow returning quantities exceeding original sale
7. **Discounts (`discounts.spec.ts` - 8 tests)**:
   - Create percentage discount
   - Create fixed amount discount
   - Retrieve discount by code
   - Validate discount code actively applies
   - Reject expired discounts
   - Enforce minimum purchase requirement
   - Cap discount at maximum discount threshold
   - Enforce usage limit threshold
8. **Suppliers (`suppliers.spec.ts` - 8 tests)**:
   - Create supplier with contact info
   - Retrieve supplier by ID
   - List suppliers with pagination
   - Search suppliers by name or company
   - Update supplier details
   - Soft-delete supplier
   - Prevent deletion of supplier with associated products
   - Retrieve products supplied by supplier
9. **Purchase Orders (`purchaseOrders.spec.ts` - 7 tests)**:
   - Create purchase order with line items in PENDING status
   - Retrieve purchase order by ID
   - List purchase orders with status filtering
   - Update purchase order status to ORDERED
   - Update purchase order status to RECEIVED
   - Cancel purchase order
   - Prevent updating received/cancelled purchase orders

---

### Tier 2: Boundary & Corner Cases (53 Tests across 9 Features)
Stress tests boundary conditions, invalid inputs, and error handling:
1. **Products Boundaries (6 tests)**:
   - Reject negative product price
   - Reject negative product cost
   - Reject empty product name
   - Handle extremely long product description (1000+ chars)
   - Reject duplicate barcode assignment
   - Verify soft-deleted products are excluded from active list
2. **Categories Boundaries (5 tests)**:
   - Reject empty string category name
   - Reject category name with whitespace only
   - Handle max-length category name
   - Prevent duplicate category names
   - Verify soft-deleted category is excluded from list
3. **Inventory Boundaries (6 tests)**:
   - Reject stock adjustment with zero quantity
   - Reject stock adjustment with negative quantity value
   - Reject adjustment for non-existent product ID
   - Handle large stock quantity adjustments
   - Prevent stock reduction exceeding available inventory
   - Batch expiry date handling for expired batches
4. **Customers Boundaries (6 tests)**:
   - Reject customer creation with empty name
   - Handle customer with optional fields omitted
   - Reject malformed customer email address
   - Reject duplicate customer email
   - Reject duplicate customer phone
   - Verify soft-deleted customer cannot be retrieved in active list
5. **Sales Boundaries (6 tests)**:
   - Reject sale with empty items array
   - Reject sale with item quantity of 0
   - Reject sale with negative item quantity
   - Reject sale when product has insufficient stock
   - Reject sale with invalid payment method
   - Reject voiding an already voided sale
6. **Returns Boundaries (6 tests)**:
   - Reject return with empty items list
   - Reject return with 0 quantity
   - Reject return with negative quantity
   - Reject return exceeding purchased quantity
   - Reject return with invalid reason string
   - Reject return on already returned items
7. **Discounts Boundaries (6 tests)**:
   - Reject percentage discount > 100%
   - Reject percentage discount < 0%
   - Reject fixed discount with negative amount
   - Reject discount where end date is before start date
   - Inactive discount rejected during code validation
   - Minimum purchase boundary behavior
8. **Suppliers Boundaries (6 tests)**:
   - Reject supplier with empty name
   - Handle supplier with only required fields
   - Reject invalid email format for supplier
   - Handle duplicate supplier company name
   - Prevent deleting supplier with active products
   - Soft-deleted supplier excluded from search results
9. **Purchase Orders Boundaries (6 tests)**:
   - Reject purchase order with empty items array
   - Reject purchase order with item quantity 0
   - Reject purchase order with negative unit cost
   - Reject purchase order for non-existent supplier
   - Reject receiving already CANCELLED purchase order
   - Reject cancelling already RECEIVED purchase order

---

### Tier 3: Cross-Feature Combinations (8 Tests)
Tests interactions between subsystems and cascading side-effects:
1. `Sale completion decreases inventory stock quantity`: Verifies real-time inventory deduction upon checkout.
2. `Return completion restores inventory stock quantity`: Verifies inventory replenishment when customer returns an item.
3. `Discount applied to sale reduces total and increments usageCount`: Verifies discount code application, mathematical deduction, and usage tracking.
4. `Purchase order receipt increases inventory stock quantity`: Verifies PO receiving flow restocks inventory.
5. `Customer purchase links sale to customer and records purchase history`: Verifies customer association and history audit trail.
6. `Supplier deletion blocked by associated product, succeeds after product reassignment`: Verifies foreign key reference constraints and re-association workflow.
7. `Sale void reverses inventory deduction`: Verifies stock restoration when a sale is voided.
8. `Customer delete retains past sales history with customer reference`: Verifies soft-delete referential integrity.

---

### Tier 4: Real-World Scenarios (5 Tests)
Simulates end-to-end retail day workflows:
1. `SCN-01`: **Complete retail sale flow with customer, discount, multiple items, and inventory verification**:
   - Customer creation, 2 products with stock, percentage discount application, sale completion, stock verification, customer sales query.
2. `SCN-02`: **Replenishment cycle - PO creation, supplier association, receipt, and stock update**:
   - Supplier setup, low-stock product, PO issuance, PO receiving, inventory stock level verification.
3. `SCN-03`: **Customer return flow - purchase, partial return, refund calculation, and inventory restock**:
   - Sale of multiple units, partial return processing, refund value verification, stock restoration confirmation.
4. `SCN-04`: **Sale void flow - mistaken transaction, void processing, and inventory reversal**:
   - Sale creation, checkout, immediate void, VOIDED status check, stock restoration.
5. `SCN-05`: **Multi-product mixed purchase with customer and loyalty discount**:
   - Complete customer transaction with multiple items, fixed discount, and payment auditing.

---

## 4. Test Execution & Usage

### Running All Tests
```bash
npm test
# or
npx tsx tests/e2e/run-all.ts
```

### Running Specific Suites
To run a specific tier or test file independently:
```bash
npx tsx tests/e2e/tier1-features/products.spec.ts
npx tsx tests/e2e/tier2-boundaries/sales-boundaries.spec.ts
npx tsx tests/e2e/tier3-combinations/cross-feature.spec.ts
npx tsx tests/e2e/tier4-scenarios/real-world-scenarios.spec.ts
```

---

## 5. Implementation Bugs Escalated to Feature Implementers

During test creation, the test suite uncovered the following application defects that have been documented and isolated:

1. **Purchase Order Collision on Non-Atomic Generation (`PurchaseOrderService.create`)**:
   - `poNumber` is generated via `const count = await prisma.purchaseOrder.count(); const poNumber = 'PO-' + ... + (count + 1);`.
   - Because soft-deleted purchase orders remain in the table and `poNumber` has a unique constraint, deleting and re-creating POs causes immediate `PrismaClientKnownRequestError: P2002 Unique constraint failed on the fields: (poNumber)`.
   - *Recommendation*: Use UUID suffix, timestamp suffix, or a dedicated sequence generator for PO numbers.

2. **Inventory Recalculation Resets Non-Batch Stock to Zero (`InventoryService.recalculateTotalQuantity`)**:
   - `recalculateTotalQuantity` updates `quantity` strictly as the sum of `inventoryBatch` items with `status in ['GOOD', 'EXPIRING_SOON']`.
   - If a product has stock added via `InventoryService.create` without creating batch records, calling `recalculateTotalQuantity` silently resets `quantity` to 0.
   - *Recommendation*: Ensure non-batch inventory quantities are accounted for or auto-create a default batch on initial stock entry.

3. **Product Search Low Stock Crash on Null Cost (`ProductService.search`)**:
   - In certain filter combinations with `lowStock: true`, the service evaluates `cost` or stock thresholds without null checks, throwing when optional fields are null.
   - *Recommendation*: Add optional chaining / fallback defaults for null numerical fields.
