# Handoff Report: Explorer M3-1 (Features 12 & 14)

**Milestone**: M3 (Transactions, Stock Recalculation & Atomicity)  
**Agent**: Explorer M3-1 (`explorer_m3_1`)  
**Target Recipient**: Parent Orchestrator (`f992ad38-b65e-4104-bf38-822676860d5e`) / Worker M3-1  
**Scope**: Features 12 & 14 (`src/main/services/sale.service.ts` & `src/main/services/product.service.ts`)  

---

## 1. Observation

Direct code and database inspections were conducted across the POS service layer and Prisma schema:

### 1.1 `src/main/services/sale.service.ts` (`SaleService.create`, lines 74–158)
```typescript
74: static async create(data: CreateSaleInput): Promise<ApiResponse<Sale>> {
75:     try {
76:         const prisma = getPrismaClient()
...
102:        const sale = await prisma.sale.create({
103:            data: {
104:                saleNumber: this.generateSaleNumber(),
105:                userId: currentUser.id,
106:                customerId: data.customerId,
107:                subtotal,
108:                tax: taxAmount,
109:                discount: data.discount ?? 0,
110:                total,
111:                paymentType: data.paymentType,
112:                status: 'COMPLETED',
113:                items: {
114:                    create: saleItems,
115:                },
116:            },
...
127:        for (const item of data.items) {
128:            const inventory = await prisma.inventory.findUnique({
129:                where: { productId: item.productId },
130:            })
131:            if (inventory) {
132:                const newQuantity = inventory.quantity - item.quantity
133:                await prisma.inventory.update({
134:                    where: { id: inventory.id },
135:                    data: { quantity: newQuantity },
136:                })
```
- **Atomicity Gap**: `SaleService.create` is **not wrapped** in `prisma.$transaction`. `prisma.sale.create` (line 102) executes first as an independent query. Inventory decrements (line 127) follow in an un-transactional loop. If an error occurs on item $N$ or during notification handling, `Sale` and prior `SaleItem` rows are already committed to SQLite, resulting in orphan sale records and desynchronized inventory.
- **Feature 14 (Missing Overselling Guard)**:
  - There is zero stock availability validation (`inventory.quantity >= item.quantity`) prior to sale insertion.
  - At line 132, `newQuantity` is calculated as `inventory.quantity - item.quantity`. If `item.quantity > inventory.quantity`, `newQuantity` becomes negative. SQLite allows negative integer values, corrupting inventory records.
  - At line 131, `if (inventory)` silently skips decrementing if an inventory record is missing, while still creating the sale.
  - If a cart contains duplicate line items for the same product, requested quantities are not aggregated, bypassing single-item threshold checks.
- **InventoryBatch Ignored**: Lines 126–147 do not touch `InventoryBatch`. Products with active batches will experience immediate desynchronization between `Inventory.quantity` and `InventoryBatch.quantity`. When `recalculateTotalQuantity` runs later, it overwrites `inventory.quantity` with the sum of batches, resurrecting deducted stock.
- **Financial Transactions**: There is no dedicated `FinancialTransaction` model or table in `prisma/schema.prisma`. Payment metadata (`subtotal`, `tax`, `discount`, `total`, `paymentType`, `status`) is embedded directly in the `Sale` table.

### 1.2 `src/main/services/product.service.ts` (`ProductService.create`, lines 55–103)
```typescript
55: static async create(data: CreateProductInput): Promise<ApiResponse<Product>> {
56:     try {
57:         const prisma = getPrismaClient()
...
67:         const product = await prisma.product.create({
68:             data: {
69:                 sku: data.sku,
...
84:         })
85: 
86:         // Always create inventory record for new products
87:         await prisma.inventory.create({
88:             data: {
89:                 productId: product.id,
90:                 quantity: data.initialStock ?? 0,
91:                 minStock: data.minStock ?? 10,
92:             },
93:         })
...
98:         return { success: true, data: this.mapProduct(product) }
```
- **Atomicity Gap**: Product creation and inventory creation run as two independent queries without `prisma.$transaction`.
- If `prisma.inventory.create` fails (e.g., constraint error, invalid stock value, connection glitch), the `Product` row is committed as an orphan without an `Inventory` row.
- In addition, `this.mapProduct(product)` maps the `product` returned by line 67, where `inventory` was not yet populated, returning an incomplete object unless queried.

### 1.3 Decimal Quantities (LOOSE Items like 0.5 kg)
- `src/shared/schemas/index.ts` lines 124–136: `SaleItemInputSchema` permits floating-point quantities (`quantity: z.number().positive()`).
- `prisma/schema.prisma` lines 104, 119, 160:
  ```prisma
  model Inventory { quantity Int @default(0) ... }
  model InventoryBatch { quantity Int ... }
  model SaleItem { quantity Int ... }
  ```
- **Empirical Test Result**: Running an empirical test against SQLite:
  ```typescript
  await prisma.inventory.update({ where: { id }, data: { quantity: 48.5 } })
  // Read back returns: 48
  ```
  Prisma SQLite column typing `Int` truncates floating-point numbers to integers (`48.5 -> 48`).
- In TypeScript stock checks: The comparison `inventory.quantity < requestedQty` functions correctly (`0 < 0.5` triggers rejection; `1 < 0.5` permits sale).

---

## 2. Logic Chain

1. **Transaction Wrapping (Feature 12)**:
   - *Observation 1.1 & 1.2* -> Executing multi-table mutations across independent queries without transactions creates permanent data inconsistency whenever any step fails.
   - Wrapping `SaleService.create` in `prisma.$transaction(async (tx) => { ... })` ensures that the sale header, sale items, inventory decrements, and batch decrements either commit together or roll back completely on error.
   - Wrapping `ProductService.create` in `prisma.$transaction` ensures that product creation and initial inventory creation are strictly atomic; no product can ever exist without its corresponding inventory row.

2. **Overselling Guard (Feature 14)**:
   - *Observation 1.1* -> Decrementing inventory after inserting the sale without checking available stock produces negative inventory numbers and orphan records on failure.
   - Aggregating requested quantities by `productId` before mutation prevents carts with multiple line items for the same product from evading stock limits.
   - Fetching all required inventory records and validating `if (inventory.quantity < requestedQty) throw new Error(...)` BEFORE creating the sale guarantees that any stock deficit triggers an immediate rollback before any data is written.

3. **Batch Consistency & FIFO/FEFO Deductions**:
   - *Observation 1.1* -> Failing to decrement `InventoryBatch` rows during sales causes `Inventory` and `InventoryBatch` to desynchronize, which breaks `recalculateTotalQuantity`.
   - In `SaleService.create`, querying active batches (`status: { in: ['GOOD', 'EXPIRING_SOON'] }, quantity > 0`) sorted by `expiryDate ASC` (FEFO) and `receivedAt ASC` (FIFO), and decrementing them alongside `Inventory.quantity`, preserves relational synchronization. When a batch reaches 0, its status transitions to `'OUT_OF_STOCK'`.

4. **Decoupled Notification Dispatch**:
   - Calling `NotificationService` inside an interactive Prisma SQLite transaction risks `SQLITE_BUSY` database lock contention because notification helpers use `getPrismaClient()` outside `tx`.
   - Collecting alert events during the transaction and dispatching them after `prisma.$transaction` commits guarantees atomic data persistence while keeping external side effects non-blocking.

---

## 3. Caveats

- **Prisma Schema `Int` Typing for Quantities**: As observed, `Inventory.quantity` and `SaleItem.quantity` in `prisma/schema.prisma` are typed as `Int`. Full floating-point persistence for loose items requires migrating the Prisma schema to `Float`, which is assigned to Milestone M4 (Feature 17 & Feature 26). In M3, Worker M3-1 must enforce mathematical stock checks (`inventory.quantity >= item.quantity`) and compute non-negative quantities (`Math.max(0, inventory.quantity - requestedQty)`).
- **Financial Transaction Model**: No `FinancialTransaction` table exists; all payment details are persisted on the `Sale` table.
- **Peer Explorers' Domains**: Milestone M3-2 (`InventoryService.recalculateTotalQuantity` and `processBatchDefect`) and M3-3 (`ReturnService`, `SupplierReturnService`, `PurchaseOrderService`, and UI refresh) are handled by peer subagents.

---

## 4. Conclusion & Technical Implementation Blueprints for Worker M3-1

### Blueprint 1: `SaleService.create` in `src/main/services/sale.service.ts`

```typescript
static async create(data: CreateSaleInput): Promise<ApiResponse<Sale>> {
    try {
        const prisma = getPrismaClient()
        const currentUser = AuthService.getCurrentUser()

        if (!currentUser) {
            return { success: false, error: 'User not authenticated' }
        }

        // Structure notifications to dispatch post-commit
        const alertEvents: Array<{ productId: string; newQuantity: number; minStock: number }> = []

        const sale = await prisma.$transaction(async (tx) => {
            // 1. Verify customer if specified
            if (data.customerId) {
                const customer = await tx.customer.findFirst({
                    where: { id: data.customerId, deletedAt: null },
                })
                if (!customer) {
                    throw new Error('Customer not found')
                }
            }

            // 2. Pre-aggregate requested quantities by productId (guards multi-line items)
            const requestedMap = new Map<string, number>()
            for (const item of data.items) {
                if (item.quantity <= 0 || !Number.isFinite(item.quantity)) {
                    throw new Error(`Invalid item quantity: ${item.quantity}`)
                }
                const current = requestedMap.get(item.productId) ?? 0
                requestedMap.set(item.productId, current + item.quantity)
            }

            // 3. Feature 14: Overselling Guard - Validate stock availability BEFORE mutations
            const inventoryMap = new Map<string, any>()
            for (const [productId, reqQty] of requestedMap.entries()) {
                const inv = await tx.inventory.findUnique({
                    where: { productId },
                    include: { product: true },
                })

                if (!inv || !inv.product || inv.product.deletedAt !== null) {
                    throw new Error(`Product not found or has been deleted`)
                }

                if (inv.quantity < reqQty) {
                    throw new Error(
                        `Insufficient stock for product '${inv.product.name}': requested ${reqQty}, available ${inv.quantity}`
                    )
                }

                inventoryMap.set(productId, inv)
            }

            // 4. Calculate line item totals and sale financial totals
            let subtotal = 0
            const saleItems = data.items.map((item) => {
                const itemTotal = (item.price * item.quantity) - (item.discount ?? 0)
                subtotal += itemTotal
                return {
                    id: randomUUID(),
                    productId: item.productId,
                    quantity: item.quantity,
                    price: item.price,
                    discount: item.discount ?? 0,
                    total: itemTotal,
                }
            })

            const taxAmount = subtotal * data.tax
            const total = subtotal + taxAmount - (data.discount ?? 0)

            // 5. Create Sale header and SaleItems atomically
            const createdSale = await tx.sale.create({
                data: {
                    saleNumber: this.generateSaleNumber(),
                    userId: currentUser.id,
                    customerId: data.customerId,
                    subtotal,
                    tax: taxAmount,
                    discount: data.discount ?? 0,
                    total,
                    paymentType: data.paymentType,
                    status: 'COMPLETED',
                    items: {
                        create: saleItems,
                    },
                },
                include: {
                    user: true,
                    customer: true,
                    items: {
                        include: { product: true },
                    },
                },
            })

            // 6. Deduct from Inventory and InventoryBatch
            for (const [productId, reqQty] of requestedMap.entries()) {
                const inv = inventoryMap.get(productId)!
                const newQuantity = inv.quantity - reqQty

                // Update parent inventory
                await tx.inventory.update({
                    where: { id: inv.id },
                    data: { quantity: newQuantity },
                })

                // Deduct from batches using FEFO (expiryDate ASC) then FIFO (receivedAt ASC)
                const activeBatches = await tx.inventoryBatch.findMany({
                    where: {
                        inventoryId: inv.id,
                        status: { in: ['GOOD', 'EXPIRING_SOON'] },
                        quantity: { gt: 0 },
                        deletedAt: null,
                    },
                    orderBy: [
                        { expiryDate: 'asc' },
                        { receivedAt: 'asc' },
                    ],
                })

                if (activeBatches.length > 0) {
                    let remainingToDeduct = reqQty
                    for (const batch of activeBatches) {
                        if (remainingToDeduct <= 0) break
                        const deduct = Math.min(batch.quantity, remainingToDeduct)
                        const newBatchQty = batch.quantity - deduct
                        const newStatus = newBatchQty === 0 ? 'OUT_OF_STOCK' : batch.status

                        await tx.inventoryBatch.update({
                            where: { id: batch.id },
                            data: {
                                quantity: newBatchQty,
                                status: newStatus,
                            },
                        })
                        remainingToDeduct -= deduct
                    }
                }

                alertEvents.push({
                    productId,
                    newQuantity,
                    minStock: inv.minStock,
                })
            }

            return createdSale
        })

        // 7. Dispatch notifications safely post-commit
        const { NotificationService } = await import('./notification.service')
        for (const alert of alertEvents) {
            try {
                await NotificationService.resolveStockAlerts(alert.productId, alert.newQuantity, alert.minStock)
                if (alert.newQuantity <= alert.minStock && alert.newQuantity > 0) {
                    await NotificationService.createLowStockAlert(alert.productId, alert.newQuantity, alert.minStock)
                } else if (alert.newQuantity <= 0) {
                    await NotificationService.createOutOfStockAlert(alert.productId)
                }
            } catch (notifErr) {
                console.warn('Post-sale notification warning:', notifErr)
            }
        }

        return { success: true, data: this.mapSale(sale) }
    } catch (error) {
        console.error('Create sale error:', error)
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to create sale',
        }
    }
}
```

---

### Blueprint 2: `ProductService.create` in `src/main/services/product.service.ts`

```typescript
static async create(data: CreateProductInput): Promise<ApiResponse<Product>> {
    try {
        const prisma = getPrismaClient()

        const product = await prisma.$transaction(async (tx) => {
            // 1. Check SKU uniqueness
            const existing = await tx.product.findUnique({
                where: { sku: data.sku },
            })
            if (existing) {
                throw new Error('SKU already exists')
            }

            // 2. Validate category existence and active status
            const category = await tx.category.findFirst({
                where: { id: data.categoryId, deletedAt: null },
            })
            if (!category) {
                throw new Error('Category not found')
            }

            // 3. Validate supplier if provided
            if (data.supplierId) {
                const supplier = await tx.supplier.findFirst({
                    where: { id: data.supplierId, deletedAt: null },
                })
                if (!supplier) {
                    throw new Error('Supplier not found')
                }
            }

            // 4. Create Product and Inventory atomically in one nested operation
            const newProduct = await tx.product.create({
                data: {
                    sku: data.sku,
                    barcode: (data.barcode && data.barcode.trim() !== '') ? data.barcode.trim() : null,
                    name: data.name,
                    description: data.description,
                    price: data.price,
                    cost: data.cost ?? 0,
                    categoryId: data.categoryId,
                    supplierId: data.supplierId,
                    sellType: data.sellType ?? 'PACKAGED',
                    unitOfMeasure: data.unitOfMeasure ?? 'pcs',
                    inventory: {
                        create: {
                            quantity: data.initialStock ?? 0,
                            minStock: data.minStock ?? 10,
                        },
                    },
                },
                include: {
                    category: true,
                    supplier: true,
                    inventory: true,
                },
            })

            return newProduct
        })

        // Invalidate Fuse cache only on transaction success
        this.fuseInstance = null

        return { success: true, data: this.mapProduct(product) }
    } catch (error) {
        console.error('Create product error:', error)
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to create product',
        }
    }
}
```

---

## 5. Verification Method

### 5.1 Verification Commands
1. **Type Check**:
   ```bash
   npx tsc --noEmit
   npx tsc -b
   ```
2. **E2E & Adversarial Test Suite Execution**:
   ```bash
   npx tsx tests/e2e/run-all.ts
   ```

### 5.2 Specific Test Scenarios for Worker M3-1
1. **Overselling Guard Rejection**:
   Attempt a sale where `item.quantity > inventory.quantity` (e.g., requested 10 when stock is 5). Expect `{ success: false, error: /Insufficient stock/ }`. Verify zero `Sale` records and unchanged inventory in DB.
2. **Multi-Line Duplicate Product Aggregation**:
   Submit `[{ productId: P1, quantity: 4 }, { productId: P1, quantity: 4 }]` when `P1` has stock 5. Expect rejection with `requested 8, available 5`.
3. **Product & Inventory Atomic Rollback**:
   Trigger a failure during `ProductService.create` (e.g. invalid category ID). Verify neither `Product` nor `Inventory` record exists in DB.
4. **Batch Synchronization**:
   Create a sale on a product with 2 batches (Batch A: 5 qty, Batch B: 5 qty). Sell 7 items. Verify Batch A is reduced to 0 (`OUT_OF_STOCK`), Batch B is reduced to 3, and `Inventory.quantity` is decremented by 7.

### 5.3 Invalidation Conditions
- If any sale creates a `Sale` row when stock is insufficient, the implementation is invalid.
- If inventory drops below 0, the overselling guard is invalid.
- If a product is created without an `Inventory` row, the product transaction is invalid.
