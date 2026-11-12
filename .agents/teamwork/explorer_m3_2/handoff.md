# Explorer M3-2 Investigation & Blueprint Report: Features 13 & 15

**Target Role**: Worker M3-1 (and Project Orchestrator)  
**Milestone**: M3 (Transactions, Stock Recalculation & Atomicity)  
**Scope**: 
- **Feature 13**: Inventory & Batch Consistency (`recalculateTotalQuantity` stock wipe bug, distinguishing batch vs non-batch products, stock synchronization between `Inventory` and `InventoryBatch`).
- **Feature 15**: Batch Defect Atomic Processing (`processBatchDefect` supplier existence validation, transaction wrapping in `prisma.$transaction`, batch status/quantity updates, parent inventory updates).

---

## 1. Observation

### Observation 1.1: `recalculateTotalQuantity` Wipes Non-Batch Products to Zero Stock
- **File**: `src/main/services/inventory.service.ts`
- **Lines 510–534**:
```typescript
    private static async recalculateTotalQuantity(inventoryId: string): Promise<void> {
        const prisma = getPrismaClient()
        const batches = await prisma.inventoryBatch.findMany({
            where: {
                inventoryId,
                status: { in: ['GOOD', 'EXPIRING_SOON'] }
            }
        })

        const totalQuantity = batches.reduce((sum, b) => sum + b.quantity, 0)

        const updated = await prisma.inventory.update({
            where: { id: inventoryId },
            data: { quantity: totalQuantity },
            include: { product: true }
        })

        // Resolve/Create alerts
        await NotificationService.resolveStockAlerts(updated.productId, totalQuantity, updated.minStock)
        if (totalQuantity <= updated.minStock && totalQuantity > 0) {
            await NotificationService.createLowStockAlert(updated.productId, totalQuantity, updated.minStock)
        } else if (totalQuantity <= 0) {
            await NotificationService.createOutOfStockAlert(updated.productId)
        }
    }
```
- **File**: `src/main/services/inventory.service.ts`
- **Lines 86–109 (`updateStock`)**:
```typescript
            // Update quantity (manual update first as a fallback/initial state, then recalculate below)
            const newQuantity = inventory.quantity + quantity

            await prisma.inventory.update({
                where: { id: inventory.id },
                data: { quantity: newQuantity },
            })

            // Create batch if batch data provided
            if (batchData?.batchNo) {
                await prisma.inventoryBatch.create({
                    data: {
                        inventoryId: inventory.id,
                        batchNo: batchData.batchNo,
                        quantity: quantity,
                        expiryDate: batchData.expiryDate ? new Date(batchData.expiryDate) : null,
                        status: batchData.status ?? 'GOOD',
                    },
                })
            }

            // Recalculate accurately based on quarantine logic
            await this.recalculateTotalQuantity(inventory.id)
```
- **Direct Finding**:
  When stock is updated without batch information (i.e. `batchData?.batchNo` is omitted or empty), `newQuantity` is written to `Inventory.quantity`. Immediately thereafter, line 108 invokes `this.recalculateTotalQuantity(inventory.id)`. Because the product has no batches in `InventoryBatch`, `batches` returns `[]`. `totalQuantity` evaluates to `0`. `prisma.inventory.update` overwrites `Inventory.quantity` with `0`. Line 532 triggers a false `createOutOfStockAlert`.

### Observation 1.2: Schema Representation of Batches (`prisma/schema.prisma`)
- **File**: `prisma/schema.prisma`
- **Lines 100–127**:
```prisma
model Inventory {
  id        String           @id @default(uuid())
  productId String           @unique
  product   Product          @relation(fields: [productId], references: [id])
  quantity  Int              @default(0)
  minStock  Int              @default(10)
  location  String?
  createdAt DateTime         @default(now())
  updatedAt DateTime         @updatedAt
  syncedAt  DateTime?
  deletedAt DateTime?
  batches   InventoryBatch[]
}

model InventoryBatch {
  id          String    @id @default(uuid())
  inventoryId String
  inventory   Inventory @relation(fields: [inventoryId], references: [id])
  batchNo     String
  quantity    Int
  expiryDate  DateTime?
  status      String    @default("GOOD") // GOOD, EXPIRING_SOON, EXPIRED, DEFECTIVE, OUT_OF_STOCK
  receivedAt  DateTime  @default(now())
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
  syncedAt    DateTime?
  deletedAt   DateTime?
}
```
- **Direct Finding**:
  Neither `Product` nor `Inventory` contains a boolean flag like `isBatchTracked`. An inventory record is batch-tracked if and only if batch records exist for it in `InventoryBatch` (where `deletedAt: null`). Non-batch items maintain stock exclusively in `Inventory.quantity`.

### Observation 1.3: Asymmetric Stock Synchronization Between `Inventory` and `InventoryBatch`
- **File**: `src/main/services/sale.service.ts` (Lines 126–147):
```typescript
            // Update inventory
            for (const item of data.items) {
                const inventory = await prisma.inventory.findUnique({
                    where: { productId: item.productId },
                })
                if (inventory) {
                    const newQuantity = inventory.quantity - item.quantity
                    await prisma.inventory.update({
                        where: { id: inventory.id },
                        data: { quantity: newQuantity },
                    })
...
```
- **File**: `src/main/services/supplierReturn.service.ts` (Lines 116–126):
```typescript
            // REDUCE inventory for returned items (going back to supplier)
            for (const item of data.items) {
                const inventory = await prisma.inventory.findUnique({
                    where: { productId: item.productId },
                })
                if (inventory) {
                    await prisma.inventory.update({
                        where: { id: inventory.id },
                        data: { quantity: Math.max(0, inventory.quantity - item.quantity) },
                    })
                }
            }
```
- **File**: `src/main/services/purchaseOrder.service.ts` (Lines 144–155):
```typescript
                // Add to inventory
                const inventory = await prisma.inventory.findUnique({
                    where: { productId: poItem.productId },
                })

                if (inventory) {
                    await prisma.inventory.update({
                        where: { id: inventory.id },
                        data: { quantity: { increment: item.quantity } },
                    })
                }
```
- **Direct Finding**:
  `SaleService.create`, `SupplierReturnService.create`, and `PurchaseOrderService.receiveItems` manipulate `Inventory.quantity` without ever touching `InventoryBatch`. If a product has batch records, sales and supplier returns leave `InventoryBatch.quantity` unchanged. As soon as any batch operation triggers `recalculateTotalQuantity` (e.g. `checkExpiringItems`, batch edit, defect processing), `recalculateTotalQuantity` sums the non-deducted batches, overriding `Inventory.quantity` and resurrecting phantom stock.

### Observation 1.4: `processBatchDefect` Lacks Atomicity and Supplier Validation
- **File**: `src/main/services/inventory.service.ts`
- **Lines 413–478**:
```typescript
    static async processBatchDefect(
        batchId: string,
        action: 'DUMP' | 'RETURN',
        quantity: number,
        reason: string
    ): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()
            const batch = await prisma.inventoryBatch.findUnique({
                where: { id: batchId },
                include: { 
                    inventory: {
                        include: { product: true }
                    } 
                }
            })

            if (!batch) return { success: false, error: 'Batch not found' }
            if (quantity <= 0) return { success: false, error: 'Quantity must be greater than zero' }
            if (batch.quantity < quantity) return { success: false, error: 'Cannot process more than batch quantity' }

            // Common logic: Reduce batch quantity
            const newQuantity = batch.quantity - quantity
            const newStatus = newQuantity === 0 ? 'OUT_OF_STOCK' : batch.status

            await prisma.inventoryBatch.update({
                where: { id: batchId },
                data: { quantity: newQuantity, status: newStatus }
            })

            // Action logic
            if (action === 'RETURN') {
                const product = batch.inventory.product
                if (!product.supplierId) {
                    return { success: false, error: 'Cannot return product with no supplier assigned' }
                }

                // Get first shop owner (simplified for now)
                const owner = await prisma.user.findFirst({ where: { role: 'SHOP_OWNER' } })

                // Generate return number
                const returnNumber = `RET-${new Date().getTime()}`

                await prisma.supplierReturn.create({
...
```
- **Direct Finding**:
  1. **Premature Mutation**: `await prisma.inventoryBatch.update` (line 439) executes BEFORE supplier validation (line 446). If `product.supplierId` is missing, the method exits with an error at line 447, but the batch quantity was ALREADY decremented in SQLite.
  2. **Missing Database Supplier Validation**: Line 446 only checks `if (!product.supplierId)`. It does NOT verify that the supplier exists or is active in `prisma.supplier.findFirst({ where: { id: product.supplierId, deletedAt: null } })`. If the supplier was deleted, `prisma.supplierReturn.create` crashes with an unhandled Foreign Key constraint violation.
  3. **No `prisma.$transaction`**: The batch deduction, supplier return creation, inventory recalculation, and notification deletion are 5 separate, un-transactioned queries. A crash or constraint failure leaves partial, irrecoverable state mutations.
  4. **Fragile User ID Lookup**: `const owner = await prisma.user.findFirst({ where: { role: 'SHOP_OWNER' } })` followed by `userId: owner?.id || ''`. If no `SHOP_OWNER` user is present, an empty string `userId: ''` is written to `SupplierReturn`, violating referential consistency. `AuthService.getCurrentUser()` is not consulted.
  5. **Return Number Prefix**: Line 454 generates `RET-${new Date().getTime()}` instead of the standard `SRT-` prefix used for supplier returns.

---

## 2. Logic Chain

### Logic Chain 2.1: Non-Batch Stock Wipe Root Cause
1. From Observation 1.1, `recalculateTotalQuantity(inventoryId)` executes `const batches = await prisma.inventoryBatch.findMany({ where: { inventoryId, status: { in: ['GOOD', 'EXPIRING_SOON'] } } })`.
2. For products created without batches (such as through `ProductService.create({ initialStock: 50 })` or `updateStock(productId, 50)` without `batchData`), the query returns `[]`.
3. `batches.reduce((sum, b) => sum + b.quantity, 0)` evaluates to `0`.
4. `prisma.inventory.update({ where: { id: inventoryId }, data: { quantity: 0 } })` forces `Inventory.quantity` to `0`.
5. Therefore, any product lacking batch records loses all recorded stock immediately upon recalculation.

### Logic Chain 2.2: Distinguishing Batch-Tracked vs Non-Batch Inventory
1. From Observation 1.2, `Inventory` has a 1-to-many relationship with `InventoryBatch`.
2. If an inventory record has 0 associated non-deleted batch records (`inventory.batches.length === 0`), the product does not use batch tracking.
3. For non-batch products, `Inventory.quantity` is the authoritative source of truth; `recalculateTotalQuantity` must not overwrite `Inventory.quantity`, but must still evaluate and synchronize low stock / out of stock alerts based on `Inventory.quantity`.
4. If an inventory record has one or more associated batch records (`inventory.batches.length > 0`), the batches represent the authoritative stock breakdown; `recalculateTotalQuantity` must sum only batches with status `GOOD` and `EXPIRING_SOON`, quarantine `DEFECTIVE` and `EXPIRED` batches, and write that sum to `Inventory.quantity`.

### Logic Chain 2.3: Preventing Resurrected Phantom Stock via FIFO Deduction
1. From Observation 1.3, sales decrement `Inventory.quantity` while leaving `InventoryBatch.quantity` intact.
2. When `recalculateTotalQuantity` subsequently executes on a batch-tracked product, it re-aggregates the un-decremented batches and overwrites `Inventory.quantity` with the higher old sum, causing sold items to reappear.
3. Therefore, any stock deduction (sales, supplier returns) on batch-tracked products must deduct from active batches in FIFO / earliest-expiry order, and recalculate `Inventory.quantity` within the same transaction.

### Logic Chain 2.4: Defect Processing Atomicity & Pre-Validation Order
1. From Observation 1.4, `processBatchDefect` mutates the batch before verifying supplier existence, does not check `prisma.supplier`, and does not use `prisma.$transaction`.
2. If supplier lookup fails after the batch is updated, the batch reduction cannot be undone, resulting in un-returnable lost stock.
3. By moving all validation (batch existence, quantity validation, supplier foreign key validation in DB, user ID lookup) to the top, before any write operations, and wrapping the writes (`tx.inventoryBatch.update`, `tx.supplierReturn.create`, and `recalculateTotalQuantity(batch.inventoryId, tx)`) in `prisma.$transaction`, all operations either commit together or roll back cleanly without data loss.

---

## 3. Caveats

1. **Frontend Label Printing Dependency**: In `src/renderer/pages/InventoryPage.tsx`, adding a batch generates a client-side batch number like `BN-YYYYMMDD-XXX`. Non-batch inventory updates are typically invoked via backend tests, scripts, or POS inventory adjustments where `batchData` is omitted.
2. **Sales Service Transaction Scope**: Explorer M3-1 is responsible for wrapping `SaleService.create` in `prisma.$transaction`. Explorer M3-2 provides the reusable `InventoryService.deductStock(productId, quantity, tx)` and `InventoryService.recalculateTotalQuantity(inventoryIdOrProductId, tx)` contracts to enable M3-1's atomic implementation.
3. **No Caveats Beyond Scope**: All findings in this report have been directly verified against SQLite schemas, service implementations, controller channels, and E2E test suites.

---

## 4. Conclusion & Concrete Blueprint for Worker M3-1

### Blueprint 4.1: Refactor `InventoryService.recalculateTotalQuantity`
**File**: `src/main/services/inventory.service.ts`  
**Location**: Replace lines 510–534 with:

```typescript
    /**
     * Recalculates total inventory quantity based on active batches.
     * Preserves stock for non-batch products.
     * Accepts inventoryId or productId, and optional transaction client.
     */
    static async recalculateTotalQuantity(
        inventoryIdOrProductId: string,
        tx?: any
    ): Promise<number> {
        const prisma = tx || getPrismaClient()

        // 1. Locate inventory record by id or productId
        const inventory = await prisma.inventory.findFirst({
            where: {
                OR: [
                    { id: inventoryIdOrProductId },
                    { productId: inventoryIdOrProductId }
                ],
                deletedAt: null
            },
            include: {
                batches: {
                    where: { deletedAt: null }
                }
            }
        })

        if (!inventory) {
            return 0
        }

        // 2. Check if product is batch-tracked
        const hasBatches = inventory.batches && inventory.batches.length > 0

        let finalQuantity: number

        if (hasBatches) {
            // Batch-tracked product: Sum quantities of sellable batches (GOOD or EXPIRING_SOON)
            finalQuantity = inventory.batches
                .filter((b: any) => b.status === 'GOOD' || b.status === 'EXPIRING_SOON')
                .reduce((sum: number, b: any) => sum + (b.quantity ?? 0), 0)

            // Update parent inventory quantity to reflect batch sum
            await prisma.inventory.update({
                where: { id: inventory.id },
                data: { quantity: finalQuantity }
            })
        } else {
            // Non-batch product: Do NOT wipe quantity to 0! Preserve existing inventory.quantity
            finalQuantity = inventory.quantity
        }

        // 3. Synchronize stock notifications/alerts based on finalQuantity
        try {
            await NotificationService.resolveStockAlerts(inventory.productId, finalQuantity, inventory.minStock)
            if (finalQuantity <= inventory.minStock && finalQuantity > 0) {
                await NotificationService.createLowStockAlert(inventory.productId, finalQuantity, inventory.minStock)
            } else if (finalQuantity <= 0) {
                await NotificationService.createOutOfStockAlert(inventory.productId)
            }
        } catch (notifError) {
            console.error('Failed to update stock notifications:', notifError)
        }

        return finalQuantity
    }
```

### Blueprint 4.2: Add Reusable `InventoryService.deductStock` Helper
**File**: `src/main/services/inventory.service.ts`  
**Purpose**: Keep `Inventory` and `InventoryBatch` synchronized during sales and supplier returns, eliminating phantom stock resurrection.

```typescript
    /**
     * Atomically deducts stock from inventory and batches (FIFO for batch-tracked items).
     * Throws an error if stock is insufficient to trigger transaction rollback.
     */
    static async deductStock(
        productId: string,
        quantity: number,
        tx?: any
    ): Promise<void> {
        const prisma = tx || getPrismaClient()

        const inventory = await prisma.inventory.findFirst({
            where: { productId, deletedAt: null },
            include: {
                batches: {
                    where: {
                        deletedAt: null,
                        status: { in: ['GOOD', 'EXPIRING_SOON'] },
                        quantity: { gt: 0 }
                    },
                    orderBy: [
                        { expiryDate: 'asc' },
                        { receivedAt: 'asc' }
                    ]
                }
            }
        })

        if (!inventory) {
            throw new Error(`Inventory record not found for product: ${productId}`)
        }

        if (inventory.quantity < quantity) {
            throw new Error(`Insufficient stock for product. Available: ${inventory.quantity}, requested: ${quantity}`)
        }

        if (inventory.batches && inventory.batches.length > 0) {
            // Deduct from batches using FIFO order
            let remaining = quantity
            for (const batch of inventory.batches) {
                if (remaining <= 0) break
                const deduct = Math.min(batch.quantity, remaining)
                const newQty = batch.quantity - deduct
                const newStatus = newQty === 0 ? 'OUT_OF_STOCK' : batch.status

                await prisma.inventoryBatch.update({
                    where: { id: batch.id },
                    data: { quantity: newQty, status: newStatus }
                })
                remaining -= deduct
            }
            await this.recalculateTotalQuantity(inventory.id, prisma)
        } else {
            // Non-batch product: Deduct directly from Inventory.quantity
            const newQuantity = inventory.quantity - quantity
            await prisma.inventory.update({
                where: { id: inventory.id },
                data: { quantity: newQuantity }
            })
            await this.recalculateTotalQuantity(inventory.id, prisma)
        }
    }
```

### Blueprint 4.3: Refactor `InventoryService.updateStock`
**File**: `src/main/services/inventory.service.ts` (Lines 67–126)  
Wrap in `prisma.$transaction`:

```typescript
    static async updateStock(
        productId: string,
        quantity: number,
        batchData?: UpdateStockInput
    ): Promise<ApiResponse<Inventory>> {
        try {
            const prisma = getPrismaClient()

            return await prisma.$transaction(async (tx) => {
                // Find or create inventory
                let inventory = await tx.inventory.findUnique({
                    where: { productId },
                })

                if (!inventory) {
                    inventory = await tx.inventory.create({
                        data: { productId, quantity: 0 },
                    })
                }

                // If batch data is provided, create the batch record
                if (batchData?.batchNo) {
                    await tx.inventoryBatch.create({
                        data: {
                            inventoryId: inventory.id,
                            batchNo: batchData.batchNo,
                            quantity: quantity,
                            expiryDate: batchData.expiryDate ? new Date(batchData.expiryDate) : null,
                            status: batchData.status ?? 'GOOD',
                        },
                    })
                } else {
                    // Non-batch stock update: update inventory quantity directly
                    const newQuantity = Math.max(0, inventory.quantity + quantity)
                    await tx.inventory.update({
                        where: { id: inventory.id },
                        data: { quantity: newQuantity },
                    })
                }

                // Recalculate accurately based on batches (or preserve non-batch quantity)
                await this.recalculateTotalQuantity(inventory.id, tx)

                const updated = await tx.inventory.findUnique({
                    where: { id: inventory.id },
                    include: {
                        product: true,
                        batches: {
                            where: { deletedAt: null }
                        },
                    },
                })

                if (!updated) return { success: false, error: 'Failed to fetch updated inventory' }

                return { success: true, data: this.mapInventory(updated) }
            })
        } catch (error) {
            console.error('Update stock error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to update stock'
            }
        }
    }
```

### Blueprint 4.4: Refactor `InventoryService.processBatchDefect` (Feature 15)
**File**: `src/main/services/inventory.service.ts` (Lines 413–508)

```typescript
    static async processBatchDefect(
        batchId: string,
        action: 'DUMP' | 'RETURN',
        quantity: number,
        reason: string
    ): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()

            return await prisma.$transaction(async (tx) => {
                // 1. Fetch batch with inventory and product relations
                const batch = await tx.inventoryBatch.findFirst({
                    where: { id: batchId, deletedAt: null },
                    include: { 
                        inventory: {
                            include: { product: true }
                        } 
                    }
                })

                if (!batch) {
                    return { success: false, error: 'Batch not found' }
                }
                if (!quantity || quantity <= 0) {
                    return { success: false, error: 'Quantity must be greater than zero' }
                }
                if (batch.quantity < quantity) {
                    return { success: false, error: 'Cannot process more than batch quantity' }
                }
                if (action !== 'DUMP' && action !== 'RETURN') {
                    return { success: false, error: 'Invalid defect action' }
                }

                // 2. Pre-validate supplier and user BEFORE modifying batch quantity
                let user: any = null
                if (action === 'RETURN') {
                    const product = batch.inventory?.product
                    if (!product?.supplierId) {
                        return { success: false, error: 'Cannot return product with no supplier assigned' }
                    }

                    // Validate supplier exists and is not soft-deleted
                    const supplier = await tx.supplier.findFirst({
                        where: { id: product.supplierId, deletedAt: null }
                    })
                    if (!supplier) {
                        return { success: false, error: 'Assigned supplier does not exist or has been deleted' }
                    }

                    // Identify active user for return attribution
                    const currentUser = AuthService.getCurrentUser()
                    user = currentUser?.id 
                        ? currentUser 
                        : await tx.user.findFirst({ where: { deletedAt: null, isActive: true } })

                    if (!user) {
                        return { success: false, error: 'No active user found to record return' }
                    }
                }

                // 3. Atomically reduce batch quantity
                const newQuantity = batch.quantity - quantity
                const newStatus = newQuantity === 0 ? 'OUT_OF_STOCK' : batch.status

                await tx.inventoryBatch.update({
                    where: { id: batchId },
                    data: { quantity: newQuantity, status: newStatus }
                })

                // 4. Create Supplier Return record if action is RETURN
                if (action === 'RETURN') {
                    const product = batch.inventory.product
                    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '')
                    const randomStr = Math.floor(Math.random() * 10000).toString().padStart(4, '0')
                    const returnNumber = `SRT-${dateStr}-${randomStr}`
                    const lineCost = (product.cost ?? 0) * quantity

                    await tx.supplierReturn.create({
                        data: {
                            returnNumber,
                            supplierId: product.supplierId!,
                            userId: user.id,
                            reason: reason || 'DEFECTIVE',
                            subtotal: lineCost,
                            total: lineCost,
                            status: 'COMPLETED',
                            items: {
                                create: {
                                    productId: product.id,
                                    quantity,
                                    cost: product.cost ?? 0,
                                    total: lineCost,
                                    batchNo: batch.batchNo,
                                    expiryDate: batch.expiryDate
                                }
                            }
                        }
                    })
                }

                // 5. Recalculate parent inventory quantity inside the transaction
                await this.recalculateTotalQuantity(batch.inventoryId, tx)

                // 6. Cleanup alerts if batch is now out of stock
                if (newQuantity === 0) {
                    await NotificationService.resolveDefectiveAlert(batch.inventory.productId, batch.batchNo)
                    
                    const notifications = await tx.notification.findMany({
                        where: {
                            type: { in: ['EXPIRED', 'EXPIRING_SOON'] },
                            data: { contains: `"batchNo":"${batch.batchNo}"` }
                        }
                    })
                    const toDelete = notifications.filter(n => {
                        try {
                            const d = JSON.parse(n.data || '{}')
                            return d.productId === batch.inventory.productId && d.batchNo === batch.batchNo
                        } catch { return false }
                    }).map(n => n.id)
                    if (toDelete.length > 0) {
                        await tx.notification.deleteMany({ where: { id: { in: toDelete } } })
                    }
                }

                return { success: true, data: true }
            })
        } catch (error) {
            console.error('Process batch defect error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to process batch defect'
            }
        }
    }
```

---

## 5. Verification Method

### 5.1 Verification Commands
1. Run full E2E test suite:
   ```powershell
   npx tsx tests/e2e/run-all.ts
   ```
2. Verify TypeScript compilation:
   ```powershell
   npx tsc -b
   ```

### 5.2 Specific Test Cases to Implement for Milestone M3
Worker M3-1 / Test Writer should register the following test assertions:
1. **Non-Batch Stock Preservation**:
   - Create a product with `initialStock: 25`.
   - Call `InventoryService.updateStock(productId, 10)` without `batchData`.
   - Assert `stock.data.quantity === 35` (confirming it is NOT wiped to 0).
   - Call `InventoryService.recalculateTotalQuantity(productId)`.
   - Assert `Inventory.quantity === 35` and no out-of-stock notification is dispatched.
2. **Batch-Tracked Quarantine Recalculation**:
   - For a product with Batch A (`GOOD`, qty 10), Batch B (`EXPIRING_SOON`, qty 5), Batch C (`DEFECTIVE`, qty 8), Batch D (`EXPIRED`, qty 4).
   - Call `recalculateTotalQuantity(productId)`.
   - Assert `Inventory.quantity === 15` (10 + 5; quarantining defective and expired items).
3. **`processBatchDefect` Supplier Pre-Validation**:
   - Attempt `processBatchDefect(batchId, 'RETURN', 5, 'Damaged')` for a product with no supplier assigned.
   - Assert result is `{ success: false, error: 'Cannot return product with no supplier assigned' }`.
   - Query DB for batch: assert batch quantity has NOT changed.
4. **`processBatchDefect` Deleted Supplier Guard**:
   - Soft-delete the product's supplier (`deletedAt: new Date()`).
   - Attempt `processBatchDefect(batchId, 'RETURN', 5, 'Damaged')`.
   - Assert result is `{ success: false, error: 'Assigned supplier does not exist or has been deleted' }`.
   - Query DB for batch: assert batch quantity has NOT changed.
5. **`processBatchDefect` Atomic 'RETURN' Success**:
   - Call with valid supplier and batch quantity 10, processing 4.
   - Assert result is `{ success: true, data: true }`.
   - Verify batch quantity is now 6.
   - Verify `SupplierReturn` and `SupplierReturnItem` records were created with status `COMPLETED` and prefix `SRT-`.
   - Verify `Inventory.quantity` was recalculated.
6. **`processBatchDefect` 'DUMP' Success**:
   - Call with action `'DUMP'`.
   - Assert batch quantity reduced, parent inventory recalculated, and NO `SupplierReturn` created.

### 5.3 Invalidation Conditions
- Any occurrence of `Inventory.quantity === 0` after updating unbatched stock invalidates the fix.
- Any reduction in batch quantity when a supplier return fails invalidates atomicity compliance.
- Any resurrected stock after sales and batch recalculation invalidates synchronization compliance.
