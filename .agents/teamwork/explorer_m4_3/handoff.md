# Handoff Report: Explorer M4-3 (Features 24, 25, 26)

**Milestone**: M4 (Sales, Cart, Returns & Validation Bounds)  
**Author**: Explorer M4-3  
**Target Recipient**: Worker M4-1 / Orchestrator  
**Date**: 2026-10-04T16:55:00Z  

---

## 1. Observation

### Feature 24: Atomic PO Generation & Validation Bounds
- **Target File**: `src/main/services/purchaseOrder.service.ts`
- **Line 10-13 (`create`)**:
  ```typescript
  // Generate PO number
  const count = await prisma.purchaseOrder.count()
  const poNumber = `PO-${String(count + 1).padStart(6, '0')}`
  ```
  - `create` does not execute inside a database transaction (`prisma.$transaction`).
  - PO generation relies on a raw record count `count + 1`. If POs were hard-deleted or created concurrently, `count + 1` produces colliding PO numbers, violating the `@unique` constraint on `PurchaseOrder.poNumber` in `prisma/schema.prisma` (line 330).
  - Supplier existence is not validated before inserting, resulting in database foreign key errors rather than graceful API error responses.
- **Lines 144-155 (`receiveItems`)**:
  ```typescript
  // Update received quantities for each item
  for (const item of receivedItems) {
      if (item.quantity <= 0) continue

      const poItem = await tx.purchaseOrderItem.findUnique({ where: { id: item.itemId } })
      if (!poItem) continue

      // Update PO item received qty
      await tx.purchaseOrderItem.update({
          where: { id: item.itemId },
          data: { receivedQty: { increment: item.quantity } },
      })
  ```
  - Negative quantity: `if (item.quantity <= 0) continue` silently ignores negative numbers (e.g. `quantity = -5`) rather than rejecting invalid input. Note: Boundary test `TC-PO-B6` in `tests/e2e/tier2-boundaries/purchaseOrders-boundaries.spec.ts` requires `quantity === 0` to succeed cleanly as a no-op, but negative numbers must be rejected.
  - Exceeding ordered limits: There is **no boundary check** on `poItem.receivedQty + item.quantity <= poItem.quantity`. If an item ordered has quantity `10`, receiving `50` or receiving `8` twice allows `receivedQty` to reach `16` or `50`, inflating warehouse inventory without bound and distorting replenishment records.

---

### Feature 25: Reports Chart Print Selector
- **Target File**: `src/renderer/pages/ReportsPage.tsx`
- **Lines 164-165 (`handlePrint`)**:
  ```typescript
  const chartSvg = printRef.current.querySelector('.recharts-wrapper svg')
  const chartHtml = chartSvg ? chartSvg.outerHTML : ''
  ```
- **Lines 480-521 (rendered chart in `ReportsPage.tsx`)**:
  ```tsx
  <Chart
      key={`report-${chartMode}-${reportData.chartData.length}`}
      options={{ ... }}
      series={[{ name: 'Revenue', data: reportData.chartData.map(d => d.revenue) }]}
      type="area"
      height={300}
  />
  ```
  - The application uses `react-apexcharts` (`ApexCharts`), which renders container class `.apexcharts-canvas` containing `<svg>`.
  - The print query selector targets `.recharts-wrapper svg`, which returns `null`.
  - Consequently, `chartHtml` is always `""`, and print export template on line 270:
    `${chartHtml || '<p>Chart not available</p>'}`
    always outputs `<p>Chart not available</p>`.

---

### Feature 26: Supabase Sync DDL & Soft Deletes
- **Target Files**:
  1. `src/main/database/supabase.client.ts`
  2. `src/main/services/sync.service.ts`
  3. `initial-sync.js`, `enable-rls.js`, `check-sync.js`
- **Lines 111-340 of `src/main/database/supabase.client.ts` (`TABLE_CREATE_STATEMENTS`)**:
  - Contains DDL for `SyncQueue`, `SyncStatus`, `User`, `Category`, `Supplier`, `Product`, `Inventory`, `InventoryBatch`, `Customer`, `Sale`, `SaleItem`, `Return`, `ReturnItem`, `SupplierReturn`, `SupplierReturnItem`, and `Notification`.
  - **Completely missing**: `Discount`, `PurchaseOrder`, `PurchaseOrderItem`, and `License`.
- **Lines 448-450 of `src/main/services/sync.service.ts` (`getUnsyncedRecords`)**:
  ```typescript
  const whereClause: any = {
      deletedAt: null
  };
  ```
  - `getUnsyncedRecords` explicitly enforces `deletedAt: null`. When an entity is soft-deleted locally (`deletedAt = new Date()`), this query completely excludes the deleted record. Thus, soft-deleted records are never pushed to Supabase, and deletions never propagate to cloud storage.
  - Furthermore, `License` in `prisma/schema.prisma` does not have `deletedAt`, `updatedAt`, or `syncedAt` (it has `lastSyncAt`). Executing `whereClause` on `License` throws Prisma unknown field errors.
  - `PurchaseOrderItem` does not have `updatedAt`, but line 446 does not include it in the exclude list, causing queries for `updatedAt > syncTime` to fail on `PurchaseOrderItem`.
- **Lines 481-486 of `src/main/services/sync.service.ts` (`RELATION_FIELDS`)**:
  - Contains `'purchaseOrders'` but does not contain `'purchaseOrder'` (singular relation from `PurchaseOrderItem` to `PurchaseOrder`), which would cause Supabase upsert to fail if relation properties are present on objects.
- **Lines 414-421 of `src/main/services/sync.service.ts` (`pullTable`)**:
  ```typescript
  let query = `SELECT * FROM "${tableName}" WHERE "deletedAt" IS NULL`
  if (lastSync) {
      query += ` AND "updatedAt" > $1`
  }
  ```
  - Fails on `License` because `License` lacks `deletedAt` and `updatedAt`.
  - Also prevents pulling cloud soft-deletions on incremental syncs.

---

## 2. Logic Chain

1. **Feature 24 Logic**:
   - `PurchaseOrderService.create` must guarantee unique sequential PO numbers matching format `/^PO-\d+/` even when earlier records were deleted or concurrent operations happen.
   - Wrapping `create` in `tx.$transaction` and querying `tx.purchaseOrder.findFirst({ orderBy: { createdAt: 'desc' } })` ensures the highest sequence number is determined atomically. Checking against existing records with a uniqueness loop prevents unique constraint collisions.
   - In `receiveItems`, items with `quantity < 0` must be rejected immediately (`throw new Error('Received quantity cannot be negative')`).
   - Boundary condition `quantity === 0` must remain a no-op to pass `TC-PO-B6`.
   - Ghost/unrecognized item IDs not belonging to the PO must be safely skipped to pass `TC-PO-B5`.
   - Pre-aggregating requested quantities per line item and verifying that `poItem.receivedQty + newQty <= poItem.quantity` enforces the ordered limit bounds, guaranteeing inventory cannot be over-received.

2. **Feature 25 Logic**:
   - ApexCharts renders inside `.apexcharts-canvas`.
   - Updating `.querySelector('.recharts-wrapper svg')` to `.querySelector('.apexcharts-canvas svg')` (or multi-selector `.apexcharts-canvas svg, .recharts-wrapper svg`) enables `handlePrint` to find the rendered SVG.
   - The SVG's `outerHTML` will be populated into `chartHtml`, correctly rendering the chart image in the 80mm thermal receipt/report print window.

3. **Feature 26 Logic**:
   - Cloud schema parity requires `Discount`, `PurchaseOrder`, `PurchaseOrderItem`, and `License` in Supabase PostgreSQL DDL (`TABLE_CREATE_STATEMENTS`).
   - For soft deletes to propagate:
     - `getUnsyncedRecords` in `sync.service.ts` must remove `whereClause.deletedAt = null` and match records whose `updatedAt > syncTime` OR `deletedAt > syncTime` OR `syncedAt = null`.
     - When pushed, Supabase `ON CONFLICT ("id") DO UPDATE SET ... "deletedAt" = EXCLUDED."deletedAt"` receives the non-null `deletedAt`, propagating the soft deletion to the cloud.
     - Tables without `updatedAt` (`SaleItem`, `ReturnItem`, `SupplierReturnItem`, `PurchaseOrderItem`, `Notification`) and `License` must have tailored where clauses and pull clauses to avoid referencing non-existent columns.
     - `'purchaseOrder'` must be added to `RELATION_FIELDS`.

---

## 3. Implementation Blueprints for Worker M4-1

### Blueprint 1: Feature 24 — `src/main/services/purchaseOrder.service.ts`

#### Step 1.1: Replace `create` method
```typescript
    static async create(data: CreatePurchaseOrderInput): Promise<ApiResponse<PurchaseOrder>> {
        try {
            const prisma = getPrismaClient()

            const created = await prisma.$transaction(async (tx) => {
                // 1. Verify supplier existence
                const supplier = await tx.supplier.findFirst({
                    where: { id: data.supplierId, deletedAt: null },
                })
                if (!supplier) {
                    throw new Error('Supplier not found')
                }

                // 2. Validate items and verify products exist
                for (const item of data.items) {
                    if (item.quantity <= 0 || !Number.isFinite(item.quantity)) {
                        throw new Error(`Invalid item quantity: ${item.quantity}`)
                    }
                    if (item.unitCost < 0 || !Number.isFinite(item.unitCost)) {
                        throw new Error(`Invalid unit cost: ${item.unitCost}`)
                    }
                    const product = await tx.product.findFirst({
                        where: { id: item.productId, deletedAt: null },
                    })
                    if (!product) {
                        throw new Error(`Product not found: ${item.productId}`)
                    }
                }

                // 3. Atomically generate unique PO number
                const latest = await tx.purchaseOrder.findFirst({
                    orderBy: { createdAt: 'desc' },
                    select: { poNumber: true },
                })
                let nextSeq = 1
                if (latest?.poNumber) {
                    const match = latest.poNumber.match(/^PO-(\d+)$/)
                    if (match) {
                        nextSeq = parseInt(match[1], 10) + 1
                    }
                }
                const totalCount = await tx.purchaseOrder.count()
                nextSeq = Math.max(nextSeq, totalCount + 1)

                let poNumber = `PO-${String(nextSeq).padStart(6, '0')}`
                while (await tx.purchaseOrder.findUnique({ where: { poNumber } })) {
                    nextSeq++
                    poNumber = `PO-${String(nextSeq).padStart(6, '0')}`
                }

                // 4. Calculate totals
                let subtotal = 0
                const items = data.items.map((item) => {
                    const total = item.quantity * item.unitCost
                    subtotal += total
                    return { ...item, total }
                })
                const tax = data.tax || 0
                const total = subtotal + tax

                // 5. Create PO and items atomically
                return await tx.purchaseOrder.create({
                    data: {
                        poNumber,
                        supplierId: data.supplierId,
                        subtotal,
                        tax,
                        total,
                        notes: data.notes,
                        items: {
                            create: items,
                        },
                    },
                    include: {
                        supplier: true,
                        items: true,
                    },
                })
            })

            return {
                success: true,
                data: this.mapPurchaseOrder(created),
            }
        } catch (error) {
            console.error('Create purchase order error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to create purchase order',
            }
        }
    }
```

#### Step 1.2: Replace `receiveItems` method
```typescript
    static async receiveItems(
        id: string,
        receivedItems: Array<{ itemId: string; quantity: number; batchNo?: string; expiryDate?: string }>
    ): Promise<ApiResponse<PurchaseOrder>> {
        try {
            const prisma = getPrismaClient()

            const updatedOrder = await prisma.$transaction(async (tx) => {
                const order = await tx.purchaseOrder.findUnique({
                    where: { id },
                    include: { items: true },
                })

                if (!order || order.deletedAt) {
                    throw new Error('Purchase order not found')
                }

                if (order.status === 'CANCELLED') {
                    throw new Error('Cannot receive items for a cancelled purchase order')
                }

                // 1. Boundary & quantity validation
                const itemMap = new Map(order.items.map((i) => [i.id, i]))
                const plannedReceived = new Map<string, number>()

                for (const item of receivedItems) {
                    if (!Number.isFinite(item.quantity) || item.quantity < 0) {
                        throw new Error('Received quantity cannot be negative')
                    }
                    if (item.quantity === 0) continue

                    const poItem = itemMap.get(item.itemId)
                    if (!poItem) {
                        // TC-PO-B5: Non-existent item IDs are ignored safely
                        continue
                    }

                    const currentTotal = plannedReceived.get(item.itemId) ?? poItem.receivedQty
                    const newTotal = currentTotal + item.quantity

                    if (newTotal > poItem.quantity) {
                        throw new Error(
                            `Received quantity (${newTotal}) exceeds ordered quantity (${poItem.quantity}) for item ${poItem.id}`
                        )
                    }
                    plannedReceived.set(item.itemId, newTotal)
                }

                // 2. Process valid items
                for (const item of receivedItems) {
                    if (item.quantity <= 0) continue

                    const poItem = itemMap.get(item.itemId)
                    if (!poItem) continue

                    // Update PO item received qty
                    await tx.purchaseOrderItem.update({
                        where: { id: item.itemId },
                        data: { receivedQty: { increment: item.quantity } },
                    })

                    // Add to inventory (find or create)
                    let inventory = await tx.inventory.findUnique({
                        where: { productId: poItem.productId },
                    })

                    if (!inventory) {
                        inventory = await tx.inventory.create({
                            data: {
                                productId: poItem.productId,
                                quantity: item.quantity,
                                minStock: 10,
                            },
                        })
                    } else {
                        await tx.inventory.update({
                            where: { id: inventory.id },
                            data: { quantity: { increment: item.quantity } },
                        })
                    }

                    // Create InventoryBatch if batch data is supplied or product has existing batches
                    if (item.batchNo) {
                        await tx.inventoryBatch.create({
                            data: {
                                inventoryId: inventory.id,
                                batchNo: item.batchNo,
                                quantity: item.quantity,
                                expiryDate: item.expiryDate ? new Date(item.expiryDate) : null,
                                status: 'GOOD',
                            },
                        })
                    } else {
                        const existingBatchesCount = await tx.inventoryBatch.count({
                            where: { inventoryId: inventory.id, deletedAt: null },
                        })
                        if (existingBatchesCount > 0) {
                            await tx.inventoryBatch.create({
                                data: {
                                    inventoryId: inventory.id,
                                    batchNo: `${order.poNumber}`,
                                    quantity: item.quantity,
                                    status: 'GOOD',
                                },
                            })
                        }
                    }
                }

                // 3. Auto-transition to RECEIVED if all items fully received
                const freshItems = await tx.purchaseOrderItem.findMany({
                    where: { purchaseOrderId: id },
                })
                const allReceived = freshItems.every((i) => i.receivedQty >= i.quantity)
                if (allReceived) {
                    await tx.purchaseOrder.update({
                        where: { id },
                        data: { status: 'RECEIVED', receivedAt: new Date() },
                    })
                }

                const finalOrder = await tx.purchaseOrder.findUnique({
                    where: { id },
                    include: { supplier: true, items: true },
                })

                return finalOrder!
            })

            return {
                success: true,
                data: this.mapPurchaseOrder(updatedOrder),
            }
        } catch (error) {
            console.error('Receive purchase order items error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to receive items',
            }
        }
    }
```

---

### Blueprint 2: Feature 25 — `src/renderer/pages/ReportsPage.tsx`

#### Step 2.1: Fix chart selector on line 164
**Before**:
```typescript
const chartSvg = printRef.current.querySelector('.recharts-wrapper svg')
const chartHtml = chartSvg ? chartSvg.outerHTML : ''
```
**After**:
```typescript
const chartSvg = printRef.current.querySelector('.apexcharts-canvas svg, .recharts-wrapper svg')
const chartHtml = chartSvg ? chartSvg.outerHTML : ''
```

---

### Blueprint 3: Feature 26 — Supabase Sync DDL & Soft Deletes

#### Step 3.1: Update `src/main/database/supabase.client.ts`
Append the following table definitions to `TABLE_CREATE_STATEMENTS`:
```sql
-- Discounts & Promotions
CREATE TABLE IF NOT EXISTS "Discount" (
    "id" TEXT PRIMARY KEY,
    "code" TEXT UNIQUE NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" FLOAT NOT NULL,
    "minPurchase" FLOAT,
    "maxDiscount" FLOAT,
    "startDate" TIMESTAMP,
    "endDate" TIMESTAMP,
    "isActive" BOOLEAN DEFAULT TRUE,
    "usageLimit" INTEGER,
    "usageCount" INTEGER DEFAULT 0,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "updatedAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

-- Purchase Orders
CREATE TABLE IF NOT EXISTS "PurchaseOrder" (
    "id" TEXT PRIMARY KEY,
    "poNumber" TEXT UNIQUE NOT NULL,
    "supplierId" TEXT NOT NULL REFERENCES "Supplier"("id"),
    "subtotal" FLOAT NOT NULL,
    "tax" FLOAT DEFAULT 0,
    "total" FLOAT NOT NULL,
    "status" TEXT DEFAULT 'DRAFT',
    "notes" TEXT,
    "orderedAt" TIMESTAMP,
    "receivedAt" TIMESTAMP,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "updatedAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "PurchaseOrderItem" (
    "id" TEXT PRIMARY KEY,
    "purchaseOrderId" TEXT NOT NULL REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE,
    "productId" TEXT NOT NULL REFERENCES "Product"("id"),
    "quantity" INTEGER NOT NULL,
    "unitCost" FLOAT NOT NULL,
    "receivedQty" INTEGER DEFAULT 0,
    "total" FLOAT NOT NULL,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

-- App Licensing & Subscription
CREATE TABLE IF NOT EXISTS "License" (
    "id" TEXT PRIMARY KEY DEFAULT 'singleton',
    "tier" TEXT NOT NULL,
    "cycle" TEXT DEFAULT 'MONTHLY',
    "expiresAt" TIMESTAMP NOT NULL,
    "signature" TEXT NOT NULL,
    "lastSyncAt" TIMESTAMP DEFAULT NOW()
);
```

#### Step 3.2: Update `src/main/services/sync.service.ts`
1. **Add `'purchaseOrder'` to `RELATION_FIELDS`** (lines 481-486):
```typescript
    private static readonly RELATION_FIELDS = new Set([
        'category', 'product', 'user', 'customer', 'supplier', 'inventory',
        'sale', 'items', 'batches', 'sales', 'products', 'supplierReturns',
        'returns', 'returnItems', 'saleItems', 'supplierReturnItems', 'return',
        'purchaseOrders', 'purchaseOrder'
    ])
```

2. **Update `getUnsyncedRecords` to include soft deletes and handle License/PurchaseOrderItem** (lines 440-470):
```typescript
    private async getUnsyncedRecords(tableName: SyncTable, lastSyncTime?: Date): Promise<any[]> {
        const prismaTable = this.getPrismaTable(tableName)
        if (!prismaTable) return []

        const syncTime = lastSyncTime ?? await this.getLastSyncTime() ?? new Date(0)

        // License has custom singleton structure without standard sync timestamps
        if (tableName === 'License') {
            return (prismaTable as any).findMany({
                take: 1
            })
        }

        const hasUpdatedAt = !['SaleItem', 'ReturnItem', 'SupplierReturnItem', 'PurchaseOrderItem', 'Notification'].includes(tableName)
        
        // Push both active and soft-deleted records updated/deleted since last sync
        const whereClause: any = {}
        
        if (hasUpdatedAt) {
            whereClause.OR = [
                { syncedAt: null },
                { updatedAt: { gt: syncTime } },
                { deletedAt: { gt: syncTime } }
            ]
        } else {
            whereClause.OR = [
                { syncedAt: null },
                { deletedAt: { gt: syncTime } }
            ]
        }

        return (prismaTable as any).findMany({
            where: whereClause,
            take: 500
        })
    }
```

3. **Update `pullTable` to handle License and pull soft deletions** (lines 410-438):
```typescript
    private async pullTable(tableName: SyncTable, lastSyncTime?: Date | null): Promise<number> {
        const lastSync = lastSyncTime !== undefined ? lastSyncTime : await this.getLastSyncTime()

        let query = `SELECT * FROM "${tableName}"`
        const params: any[] = []

        if (tableName === 'License') {
            if (lastSync) {
                query += ` WHERE "lastSyncAt" > $1`
                params.push(lastSync.toISOString())
            }
        } else {
            const hasUpdatedAt = !['SaleItem', 'ReturnItem', 'SupplierReturnItem', 'PurchaseOrderItem', 'Notification'].includes(tableName)
            if (lastSync) {
                if (hasUpdatedAt) {
                    query += ` WHERE ("updatedAt" > $1 OR "deletedAt" > $1)`
                } else {
                    query += ` WHERE ("createdAt" > $1 OR "deletedAt" > $1)`
                }
                params.push(lastSync.toISOString())
            } else {
                query += ` WHERE "deletedAt" IS NULL`
            }
        }

        query += ` LIMIT 500`

        try {
            const result = await executeQuery(query, params)

            if (result.rows.length === 0) return 0

            console.log(`Pulling ${result.rows.length} ${tableName} records...`)

            await this.upsertManyToLocal(tableName, result.rows)

            return result.rows.length
        } catch {
            return 0
        }
    }
```

4. **Update `markAsSynced` and `markManySynced` to handle `License`**:
```typescript
    private async markAsSynced(tableName: SyncTable, recordId: string): Promise<void> {
        const prismaTable = this.getPrismaTable(tableName)
        if (!prismaTable) return

        const syncField = tableName === 'License' ? 'lastSyncAt' : 'syncedAt'
        await (prismaTable as any).update({
            where: { id: recordId },
            data: { [syncField]: new Date() }
        })
    }

    private async markManySynced(tableName: SyncTable, recordIds: string[]): Promise<void> {
        if (recordIds.length === 0) return
        const prismaTable = this.getPrismaTable(tableName)
        if (!prismaTable) return

        const syncField = tableName === 'License' ? 'lastSyncAt' : 'syncedAt'
        await (prismaTable as any).updateMany({
            where: { id: { in: recordIds } },
            data: { [syncField]: new Date() }
        })
    }
```

#### Step 3.3: Update utility scripts
- In `initial-sync.js`:
  - Add `{ name: 'Discount', prisma: 'discount' }`, `{ name: 'PurchaseOrder', prisma: 'purchaseOrder' }`, `{ name: 'PurchaseOrderItem', prisma: 'purchaseOrderItem' }`, `{ name: 'License', prisma: 'license' }` to `tables`.
  - Add `'purchaseOrder'` to `excludeFields`.
- In `enable-rls.js`:
  - Add `'Discount'`, `'PurchaseOrder'`, `'PurchaseOrderItem'`, `'License'` to `tables`.
- In `check-sync.js`:
  - Add `'Discount'`, `'PurchaseOrder'`, `'PurchaseOrderItem'`, `'License'` to `tables`.

---

## 4. Caveats
1. `initial-sync.js`, `enable-rls.js`, and `check-sync.js` contain hardcoded database credentials used for ad-hoc cloud initialization. Changing them does not affect the production app runtime, which uses `src/main/database/supabase.client.ts` and `process.env.SUPABASE_DATABASE_URL`.
2. Existing tests in `tests/e2e/tier1-features/purchaseOrders.spec.ts` test partial receipts and status transitions; new boundary tests should specifically verify:
   - Negative quantity in `receiveItems` returns `{ success: false }`.
   - Receiving quantity exceeding `poItem.quantity` returns `{ success: false }`.
   - PO creation with 5 concurrent calls does not generate duplicate `poNumber`.

---

## 5. Conclusion
- **Feature 24**: Fully specified atomic transaction wrapping, collision-safe PO number generation matching `/^PO-\d+/`, negative receive rejection, and ordered quantity limit enforcement.
- **Feature 25**: Identified the root cause of the print chart missing bug (ApexCharts SVG selector vs Recharts wrapper) with a one-line drop-in fix.
- **Feature 26**: Specified complete PostgreSQL DDL for `Discount`, `PurchaseOrder`, `PurchaseOrderItem`, and `License`, and eliminated the `deletedAt: null` filter in `getUnsyncedRecords` so soft deletes propagate to the cloud.

---

## 6. Verification Method

1. **Type Checking & Build**:
   ```bash
   npx tsc -b
   ```
   Must pass with 0 errors.

2. **Run Purchase Order Test Suites**:
   ```bash
   npx tsx tests/e2e/run-all.ts
   ```
   All Tier 1, Tier 2, Tier 3, and Tier 4 purchase order specs (`TC-PO1` through `TC-PO6`, `TC-PO-B1` through `TC-PO-B6`, and scenarios) must pass.

3. **Verify Boundary Conditions**:
   - Call `PurchaseOrderService.receiveItems(poId, [{ itemId, quantity: -1 }])` -> Expect `success === false`.
   - Call `PurchaseOrderService.receiveItems(poId, [{ itemId, quantity: poItem.quantity + 1 }])` -> Expect `success === false`.
   - Call `PurchaseOrderService.receiveItems(poId, [{ itemId, quantity: 0 }])` -> Expect `success === true`.

4. **Verify Chart Print Selector**:
   - Inspect `src/renderer/pages/ReportsPage.tsx` at line 164; confirm selector is `.apexcharts-canvas svg, .recharts-wrapper svg`.
   - In UI or mock DOM test, ensure `chartSvg` resolves to non-null when ApexCharts `<div class="apexcharts-canvas"><svg>...</svg></div>` is present.

5. **Verify Supabase Sync Parity**:
   - Inspect `TABLE_CREATE_STATEMENTS` in `src/main/database/supabase.client.ts`; confirm `Discount`, `PurchaseOrder`, `PurchaseOrderItem`, and `License` table statements exist.
   - Inspect `getUnsyncedRecords` in `src/main/services/sync.service.ts`; confirm `whereClause` includes `{ deletedAt: { gt: syncTime } }` instead of hardcoding `deletedAt: null`.
