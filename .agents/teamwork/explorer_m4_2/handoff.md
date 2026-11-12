# Milestone 4-2 Exploration Report: Sales, Returns, Void & Clean Reports

**Agent**: `explorer_m4_2` (Milestone M4)  
**Parent Orchestrator Conversation ID**: `f992ad38-b65e-4104-bf38-822676860d5e`  
**Working Directory**: `E:/Bitgard/pos/.agents/teamwork/explorer_m4_2/`  
**Scope**: Features 19, 20, 21, 22 in `src/main/services/return.service.ts`, `src/main/services/sale.service.ts`, `src/renderer/pages/ReportsPage.tsx`, `src/shared/types/api.ts`, and `src/shared/schemas/index.ts`.

---

## 1. Observation

Direct code inspections across `E:/Bitgard/pos` identified the following concrete implementation gaps and line-by-line observations:

### Observation 1: Missing Item, Quantity & Void Validations in `ReturnService.create` (Feature 19)
- **File**: `E:/Bitgard/pos/src/main/services/return.service.ts`, lines 73–150
- **Existing Code**:
  ```ts
  const ret = await prisma.$transaction(async (tx) => {
      // Verify sale exists
      const sale = await tx.sale.findUnique({
          where: { id: data.saleId },
          include: { items: true },
      })

      if (!sale) {
          throw new Error('Sale not found')
      }

      // Determine if needs review (defective/expired reasons)
      const needsReview = data.reason && ['defective', 'expired', 'damaged', 'quality'].includes(data.reason.toLowerCase())
  ...
  ```
- **Flaws Observed**:
  1. **Voided Sale Validation Missing**: `sale.status === 'VOIDED'` is never checked. A cashier can return items and issue refunds from an already voided/cancelled sale.
  2. **Product Lineage Validation Missing**: `data.items` is not checked against `sale.items`. A customer can submit a return with arbitrary product IDs (`item.productId`) that were never part of the original sale.
  3. **Return Quantity Bounds Missing**: `sale.returns` is not retrieved. Prior returns on this sale are completely ignored. If a customer bought 5 units, returned 3, and subsequently attempts to return 4 units, the system currently allows it, resulting in 7 units refunded for an order of 5.
  4. **Duplicate Lines in Return Payload**: If `data.items` contains duplicate entries for the same `productId`, quantities are not aggregated before checking limits.
  5. **Keyword Matching Brittleness**: `['defective', 'expired', 'damaged', 'quality'].includes(data.reason.toLowerCase())` only matches exact single-word reasons. If the reason is `"Item is defective"` or `"Damaged seal"`, exact array inclusion returns `false`, causing damaged items to be immediately restocked into saleable inventory instead of quarantined for review.

### Observation 2: Review Status Guards in `ReturnService.rejectItem` & `approveItem` (Feature 20)
- **File**: `E:/Bitgard/pos/src/main/services/return.service.ts`, lines 248–286 (`approveItem`) and lines 289–358 (`rejectItem`)
- **Existing Code in `rejectItem`**:
  ```ts
  const existingItem = await tx.returnItem.findUnique({
      where: { id: itemId }
  })

  if (!existingItem) {
      throw new Error('Item not found')
  }

  if (existingItem.reviewStatus !== 'PENDING') {
      throw new Error('Only pending items can be rejected')
  }
  ```
- **Existing Code in `approveItem`**:
  ```ts
  static async approveItem(itemId: string, notes?: string): Promise<ApiResponse<ReturnItem>> {
      try {
          const prisma = getPrismaClient()

          const item = await prisma.returnItem.update({
              where: { id: itemId },
              data: {
                  reviewStatus: 'APPROVED',
                  reviewedAt: new Date(),
                  reviewNotes: notes,
              },
              include: { product: true }
          })
  ```
- **Flaws Observed**:
  1. `ReturnService.rejectItem` guards against non-`PENDING` items, but does not resolve active low stock or out of stock alerts after restoring inventory.
  2. `ReturnService.approveItem` completely lacks the `reviewStatus === 'PENDING'` guard and lacks transaction safety. If invoked on an already rejected or approved item, it overwrites the status unconditionally.

### Observation 3: Double Restock Inflation & Missing Transaction in `SaleService.void` (Feature 21)
- **File**: `E:/Bitgard/pos/src/main/services/sale.service.ts`, lines 297–350
- **Existing Code**:
  ```ts
  static async void(id: string): Promise<ApiResponse<Sale>> {
      try {
          const prisma = getPrismaClient()

          const existingSale = await prisma.sale.findUnique({
              where: { id },
              include: { items: true },
          })

          if (!existingSale) {
              return { success: false, error: 'Sale not found' }
          }

          if (existingSale.status === 'VOIDED') {
              return { success: false, error: 'Sale already voided' }
          }

          // Restore inventory
          for (const item of existingSale.items) {
              const inventory = await prisma.inventory.findUnique({
                  where: { productId: item.productId },
              })
              if (inventory) {
                  const newQuantity = inventory.quantity + item.quantity
                  await prisma.inventory.update({
                      where: { id: inventory.id },
                      data: { quantity: newQuantity },
                  })
                  ...
  ```
- **Flaws Observed**:
  1. **No Atomicity Wrapper**: Multiple inventory updates and the sale update execute as un-bracketed sequential queries without `prisma.$transaction`. An unexpected crash leaves some items restored and others not, with the sale status still `COMPLETED`.
  2. **Inventory Duplication on Previously Returned Sales**: `existingSale.returns` is not queried. If a customer bought 10 items and previously returned 4 items (which were already restocked by `ReturnService.create`), voiding the sale restores all 10 items again (`newQuantity = inventory.quantity + 10`). Overall, 14 items are restored for a 10-item sale, inflating inventory stock by 4 units.
  3. Voiding a fully returned sale (where 10 of 10 items were returned) restores 10 units of ghost inventory.

### Observation 4: Financial Metrics Contamination in Reports (Feature 22)
- **Files**:
  - `E:/Bitgard/pos/src/main/services/sale.service.ts`, lines 351–376 (`getByDateRange`)
  - `E:/Bitgard/pos/src/renderer/pages/ReportsPage.tsx`, lines 80–136 (`loadReport`)
- **Existing Code in `SaleService.getByDateRange`**:
  ```ts
  static async getByDateRange(startDate: string, endDate: string): Promise<ApiResponse<Sale[]>> {
      try {
          const prisma = getPrismaClient()
          const sales = await prisma.sale.findMany({
              where: {
                  createdAt: {
                      gte: new Date(startDate),
                      lte: new Date(endDate),
                  },
              },
  ```
- **Existing Code in `ReportsPage.tsx`**:
  ```ts
  if (result.success && result.data) {
      const sales = result.data

      // Calculate totals
      const totalRevenue = _.sumBy(sales, 'total') || 0
      const totalTransactions = sales.length
      const averageSale = totalTransactions > 0 ? totalRevenue / totalTransactions : 0
  ```
- **Flaws Observed**:
  1. `SaleService.getByDateRange` queries all sales strictly by date without filtering out `status: 'VOIDED'` and without filtering out soft-deleted records (`deletedAt: null`).
  2. `ReportsPage.tsx` computes `totalRevenue`, `totalTransactions`, `paymentBreakdown`, `chartData`, and `topProducts` directly over the returned array without checking `sale.status !== 'VOIDED'`. Cancelled and voided transactions are tallied as active income.

### Observation 5: Incomplete `SaleStatus` Schema & Type Definitions
- **Files**:
  - `E:/Bitgard/pos/src/shared/types/api.ts`, line 131:
    `export type SaleStatus = 'COMPLETED' | 'VOIDED' | 'PENDING'`
  - `E:/Bitgard/pos/src/shared/schemas/index.ts`, line 30:
    `export const SaleStatusSchema = z.enum(['COMPLETED', 'VOIDED', 'PENDING'])`
  - `E:/Bitgard/pos/prisma/schema.prisma`, line 147:
    `status String @default("COMPLETED") // COMPLETED, VOIDED, PENDING, PARTIALLY_RETURNED`
- **Flaws Observed**:
  Both `src/shared/types/api.ts` and `src/shared/schemas/index.ts` omit `'PARTIALLY_RETURNED'`. Any Zod validation or strict typecheck against a sale returned from `ReturnService.create` risks validation errors or compile discrepancies.

---

## 2. Logic Chain

1. **Sale Integrity During Returns (Feature 19)**:
   - When a customer purchases goods, items and quantities are recorded in `SaleItem`.
   - A return creates financial liability (refund) and physical movement (restock or defect quarantine).
   - If a sale is `VOIDED`, all valid goods have already been accounted for; allowing returns creates fraudulent double refunds.
   - If a customer attempts to return an item whose `productId` is not in `sale.items`, it is invalid stock.
   - If cumulative returned quantity across all prior returns plus the current return exceeds the original sold quantity, stock and money are generated out of thin air.
   - Therefore, `ReturnService.create` must atomically load the sale with its `items` and prior `returns`, validate product ownership, calculate net returnable quantity (`sold - priorReturned`), check that `requestedQty <= remainingReturnable`, and transition the sale status to `'PARTIALLY_RETURNED'`.

2. **Idempotency in Defect Review (Feature 20)**:
   - When defective items are returned, stock is quarantined (`reviewStatus = 'PENDING'`).
   - If rejected, the item is considered good, stock is restored, and status becomes `'REJECTED'`.
   - If the rejection endpoint can be executed multiple times on the same item, each execution adds `item.quantity` to inventory.
   - Therefore, `rejectItem` (and `approveItem`) must strictly enforce that the item's current `reviewStatus` is `'PENDING'`, throwing a clear error on any subsequent invocation.

3. **Net Inventory Restoration on Void (Feature 21)**:
   - When a sale is voided, items that the customer holds are returned to store inventory.
   - If the customer already returned $k$ units through `ReturnService.create`, those $k$ units were already processed (restocked or quarantined).
   - If `SaleService.void` blindly restores the full original sold quantity $n$, total restored quantity becomes $k + n > n$.
   - The correct restoration quantity per product is $\max(0, \text{soldQty} - \text{priorReturnedQty})$.
   - If $\text{soldQty} - \text{priorReturnedQty} = 0$ (all units were returned), exactly 0 units are restored.
   - All updates must be enclosed in `prisma.$transaction` to guarantee database atomicity.

4. **Accurate Revenue Analytics (Feature 22)**:
   - Voided transactions represent annulled contracts where no goods were transferred and no money was collected.
   - Including `VOIDED` sales in `getByDateRange` distorts gross revenue, transaction counts, average order value, and product sales ranking.
   - Implementing a two-tier defense (excluding `status: { not: 'VOIDED' }` and `deletedAt: null` in `SaleService.getByDateRange`, and applying `sales.filter(s => s.status !== 'VOIDED')` in `ReportsPage.tsx`) guarantees that report metrics accurately reflect true operational revenue.

---

## 3. Caveats

1. **Batch Tracking on Returned & Voided Stock**:
   Neither SQLite nor Supabase stores specific batch associations for standard sale lines unless batch tracking is enabled. For products with batches, `inventory.quantity` is updated directly, and `InventoryService.recalculateTotalQuantity` preserves stock levels when batches are not configured.
2. **Defective Return Review Lifecycle**:
   Defective return items that are rejected restore saleable inventory, whereas approved items transition to `'APPROVED'` without inventory restock (they are routed to supplier returns via `SupplierReturnService`). This is the intended architecture confirmed by M3 tests.
3. **No Caveats on Implementation Paths**:
   All database tables, foreign keys, and existing controllers support the proposed changes without schema migrations.

---

## 4. Conclusion & Concrete Blueprints for Worker M4-1

The identified issues represent critical validation and data integrity bugs that cause inventory duplication, fraudulent returns, and financial misreporting.

Below are the exact code blueprints ready for Worker M4-1 implementation:

### Blueprint 1: `src/shared/types/api.ts`
**Change**: Update `SaleStatus` to include `'PARTIALLY_RETURNED'`.
```typescript
// Line 131 in src/shared/types/api.ts:
export type SaleStatus = 'COMPLETED' | 'VOIDED' | 'PENDING' | 'PARTIALLY_RETURNED'
```

### Blueprint 2: `src/shared/schemas/index.ts`
**Change**: Update `SaleStatusSchema` to include `'PARTIALLY_RETURNED'`.
```typescript
// Line 30 in src/shared/schemas/index.ts:
export const SaleStatusSchema = z.enum(['COMPLETED', 'VOIDED', 'PENDING', 'PARTIALLY_RETURNED'])
```

### Blueprint 3: `src/main/services/return.service.ts`
**Changes**:
1. In `ReturnService.create`:
   - Validate sale exists and is not voided (`sale.status === 'VOIDED'` throws error).
   - Validate sale status is returnable (`'COMPLETED' | 'PARTIALLY_RETURNED'`).
   - Validate input quantities are positive numbers.
   - Pre-aggregate requested items by `productId`.
   - Validate all products were in the original sale (`sale.items`).
   - Query prior returns on this sale and compute prior returned quantities per product.
   - Validate `requestedQty <= (soldQty - priorReturnedQty)`.
   - Use phrase-aware keyword matching for defect/review status (`'defective', 'expired', 'damaged', 'quality'`).
   - Transition sale status to `'PARTIALLY_RETURNED'`.
   - Resolve stock alerts post-transaction if stock was restocked.
2. In `ReturnService.rejectItem`:
   - Ensure `existingItem.reviewStatus === 'PENDING'` check is intact.
   - Resolve stock alerts post-transaction.
3. In `ReturnService.approveItem`:
   - Add guard: `if (existingItem.reviewStatus !== 'PENDING') return { success: false, error: 'Only pending items can be approved' }`.

#### Full Replacement Code for `ReturnService.create`, `approveItem`, and `rejectItem`:
```typescript
    static async create(data: CreateReturnInput): Promise<ApiResponse<Return>> {
        try {
            const prisma = getPrismaClient()
            const currentUser = AuthService.getCurrentUser()

            if (!currentUser) {
                return { success: false, error: 'User not authenticated' }
            }

            if (!data.items || data.items.length === 0) {
                return { success: false, error: 'Return must contain at least one item' }
            }

            const alertEvents: Array<{ productId: string; newQuantity: number; minStock: number }> = []

            const ret = await prisma.$transaction(async (tx) => {
                // 1. Verify sale exists and retrieve items and prior returns
                const sale = await tx.sale.findUnique({
                    where: { id: data.saleId },
                    include: {
                        items: true,
                        returns: {
                            include: { items: true },
                        },
                    },
                })

                if (!sale) {
                    throw new Error('Sale not found')
                }

                // 2. Validate sale is not voided or in invalid state
                if (sale.status === 'VOIDED') {
                    throw new Error('Cannot return items from a voided sale')
                }

                if (sale.status !== 'COMPLETED' && sale.status !== 'PARTIALLY_RETURNED') {
                    throw new Error(`Cannot return items from a sale with status ${sale.status}`)
                }

                // 3. Aggregate requested return quantities by productId
                const requestedReturnMap = new Map<string, number>()
                for (const item of data.items) {
                    if (item.quantity <= 0 || !Number.isFinite(item.quantity)) {
                        throw new Error(`Invalid return quantity: ${item.quantity}`)
                    }
                    if (item.price < 0 || !Number.isFinite(item.price)) {
                        throw new Error(`Invalid item price: ${item.price}`)
                    }
                    const current = requestedReturnMap.get(item.productId) ?? 0
                    requestedReturnMap.set(item.productId, current + item.quantity)
                }

                // 4. Map original sold items by productId
                const soldQtyMap = new Map<string, number>()
                for (const saleItem of sale.items) {
                    const current = soldQtyMap.get(saleItem.productId) ?? 0
                    soldQtyMap.set(saleItem.productId, current + saleItem.quantity)
                }

                // 5. Verify returned items belong to original sale
                for (const [productId] of requestedReturnMap) {
                    if (!soldQtyMap.has(productId)) {
                        throw new Error(`Item with productId ${productId} was not part of the original sale`)
                    }
                }

                // 6. Calculate prior returned quantities per productId
                const priorReturnedQtyMap = new Map<string, number>()
                if (sale.returns) {
                    for (const priorReturn of sale.returns) {
                        for (const priorItem of priorReturn.items) {
                            const current = priorReturnedQtyMap.get(priorItem.productId) ?? 0
                            priorReturnedQtyMap.set(priorItem.productId, current + priorItem.quantity)
                        }
                    }
                }

                // 7. Validate requested return quantity <= (sold - priorReturned)
                for (const [productId, reqQty] of requestedReturnMap) {
                    const originalSold = soldQtyMap.get(productId) ?? 0
                    const priorReturned = priorReturnedQtyMap.get(productId) ?? 0
                    const remainingReturnable = originalSold - priorReturned

                    if (reqQty > remainingReturnable) {
                        throw new Error(
                            `Return quantity (${reqQty}) exceeds remaining returnable quantity (${remainingReturnable}) for product ${productId}`
                        )
                    }
                }

                // 8. Determine review status (phrase-aware matching for defective keywords)
                const reasonLower = (data.reason || '').toLowerCase().trim()
                const needsReview = Boolean(
                    data.reason && ['defective', 'expired', 'damaged', 'quality'].some((kw) => reasonLower.includes(kw))
                )

                // 9. Calculate totals
                let subtotal = 0
                const returnItems = data.items.map((item) => {
                    const itemTotal = item.price * item.quantity
                    subtotal += itemTotal
                    return {
                        id: randomUUID(),
                        productId: item.productId,
                        quantity: item.quantity,
                        price: item.price,
                        total: itemTotal,
                        reviewStatus: needsReview ? 'PENDING' : 'NOT_APPLICABLE',
                    }
                })

                const taxAmount = subtotal * data.tax
                const total = subtotal + taxAmount

                // 10. Create return record with items
                const createdReturn = await tx.return.create({
                    data: {
                        returnNumber: this.generateReturnNumber(),
                        saleId: data.saleId,
                        userId: currentUser.id,
                        reason: data.reason,
                        subtotal,
                        tax: taxAmount,
                        total,
                        status: 'COMPLETED',
                        items: {
                            create: returnItems,
                        },
                    },
                    include: {
                        sale: true,
                        items: {
                            include: { product: true },
                        },
                    },
                })

                // 11. Restock inventory for non-defective items
                if (!needsReview) {
                    for (const [productId, reqQty] of requestedReturnMap) {
                        const inventory = await tx.inventory.findUnique({
                            where: { productId },
                        })
                        if (inventory) {
                            const newQuantity = inventory.quantity + reqQty
                            await tx.inventory.update({
                                where: { id: inventory.id },
                                data: { quantity: newQuantity },
                            })
                            alertEvents.push({
                                productId,
                                newQuantity,
                                minStock: inventory.minStock,
                            })
                        }
                    }
                }

                // 12. Transition sale status to PARTIALLY_RETURNED
                await tx.sale.update({
                    where: { id: data.saleId },
                    data: { status: 'PARTIALLY_RETURNED' },
                })

                return createdReturn
            })

            // 13. Decouple post-transaction notifications
            if (alertEvents.length > 0) {
                const { NotificationService } = await import('./notification.service')
                for (const alert of alertEvents) {
                    try {
                        await NotificationService.resolveStockAlerts(alert.productId, alert.newQuantity, alert.minStock)
                    } catch (notifErr) {
                        console.warn('Post-return notification warning:', notifErr)
                    }
                }
            }

            return { success: true, data: this.mapReturn(ret) }
        } catch (error) {
            console.error('Create return error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to create return',
            }
        }
    }

    // Approve item as defective/expired - mark for supplier return
    static async approveItem(itemId: string, notes?: string): Promise<ApiResponse<ReturnItem>> {
        try {
            const prisma = getPrismaClient()

            const existingItem = await prisma.returnItem.findUnique({
                where: { id: itemId }
            })

            if (!existingItem) {
                return { success: false, error: 'Item not found' }
            }

            if (existingItem.reviewStatus !== 'PENDING') {
                return { success: false, error: 'Only pending items can be approved' }
            }

            const item = await prisma.returnItem.update({
                where: { id: itemId },
                data: {
                    reviewStatus: 'APPROVED',
                    reviewedAt: new Date(),
                    reviewNotes: notes,
                },
                include: { product: true }
            })

            return {
                success: true,
                data: {
                    id: item.id,
                    returnId: item.returnId,
                    productId: item.productId,
                    product: item.product ? {
                        id: item.product.id,
                        name: item.product.name,
                        sku: item.product.sku,
                    } : undefined,
                    quantity: item.quantity,
                    price: item.price,
                    total: item.total,
                    reviewStatus: item.reviewStatus as any,
                    reviewedAt: item.reviewedAt?.toISOString(),
                    reviewNotes: item.reviewNotes || undefined,
                }
            }
        } catch (error) {
            console.error('Approve item error:', error)
            return { success: false, error: 'Failed to approve item' }
        }
    }

    // Reject item - restore to inventory
    static async rejectItem(itemId: string, notes?: string): Promise<ApiResponse<ReturnItem>> {
        try {
            const prisma = getPrismaClient()
            let alertEvent: { productId: string; newQuantity: number; minStock: number } | null = null

            const item = await prisma.$transaction(async (tx) => {
                const existingItem = await tx.returnItem.findUnique({
                    where: { id: itemId }
                })

                if (!existingItem) {
                    throw new Error('Item not found')
                }

                if (existingItem.reviewStatus !== 'PENDING') {
                    throw new Error('Only pending items can be rejected')
                }

                // Update item status
                const updatedItem = await tx.returnItem.update({
                    where: { id: itemId },
                    data: {
                        reviewStatus: 'REJECTED',
                        reviewedAt: new Date(),
                        reviewNotes: notes,
                    },
                    include: { product: true }
                })

                // Restore inventory (customer was wrong, item is fine)
                const inventory = await tx.inventory.findUnique({
                    where: { productId: existingItem.productId }
                })
                if (inventory) {
                    const newQuantity = inventory.quantity + existingItem.quantity
                    await tx.inventory.update({
                        where: { id: inventory.id },
                        data: { quantity: newQuantity }
                    })
                    alertEvent = {
                        productId: existingItem.productId,
                        newQuantity,
                        minStock: inventory.minStock,
                    }
                }

                return updatedItem
            })

            // Resolve alerts post-transaction
            if (alertEvent) {
                try {
                    const { NotificationService } = await import('./notification.service')
                    await NotificationService.resolveStockAlerts(alertEvent.productId, alertEvent.newQuantity, alertEvent.minStock)
                } catch (notifErr) {
                    console.warn('Post-reject notification warning:', notifErr)
                }
            }

            return {
                success: true,
                data: {
                    id: item.id,
                    returnId: item.returnId,
                    productId: item.productId,
                    product: item.product ? {
                        id: item.product.id,
                        name: item.product.name,
                        sku: item.product.sku,
                    } : undefined,
                    quantity: item.quantity,
                    price: item.price,
                    total: item.total,
                    reviewStatus: item.reviewStatus as any,
                    reviewedAt: item.reviewedAt?.toISOString(),
                    reviewNotes: item.reviewNotes || undefined,
                }
            }
        } catch (error) {
            console.error('Reject item error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to reject item'
            }
        }
    }
```

---

### Blueprint 4: `src/main/services/sale.service.ts`
**Changes**:
1. In `SaleService.void`:
   - Wrap in `prisma.$transaction(async (tx) => { ... })`.
   - Include `returns: { include: { items: true } }`.
   - Calculate total returned per product across all prior returns.
   - Calculate net items remaining: $\max(0, \text{sold} - \text{returned})$.
   - Only restore inventory for $\text{netRemaining} > 0$.
   - Update sale status to `'VOIDED'`.
   - Decouple alert notifications after transaction resolves.
2. In `SaleService.getByDateRange`:
   - Filter `status: { not: 'VOIDED' }`.
   - Filter `deletedAt: null`.

#### Full Replacement Code for `SaleService.void` and `SaleService.getByDateRange`:
```typescript
    static async void(id: string): Promise<ApiResponse<Sale>> {
        try {
            const prisma = getPrismaClient()
            const alertEvents: Array<{ productId: string; newQuantity: number; minStock: number }> = []

            const voidedSale = await prisma.$transaction(async (tx) => {
                const existingSale = await tx.sale.findUnique({
                    where: { id },
                    include: {
                        items: true,
                        returns: {
                            include: { items: true },
                        },
                    },
                })

                if (!existingSale) {
                    throw new Error('Sale not found')
                }

                if (existingSale.status === 'VOIDED') {
                    throw new Error('Sale already voided')
                }

                // 1. Calculate cumulative returned quantity per product across all prior returns
                const returnedQtyMap = new Map<string, number>()
                if (existingSale.returns) {
                    for (const ret of existingSale.returns) {
                        for (const retItem of ret.items) {
                            const current = returnedQtyMap.get(retItem.productId) ?? 0
                            returnedQtyMap.set(retItem.productId, current + retItem.quantity)
                        }
                    }
                }

                // 2. Aggregate sold quantity per product
                const soldQtyMap = new Map<string, number>()
                for (const item of existingSale.items) {
                    const current = soldQtyMap.get(item.productId) ?? 0
                    soldQtyMap.set(item.productId, current + item.quantity)
                }

                // 3. Restore inventory ONLY for net items remaining (sold - returned)
                for (const [productId, soldQty] of soldQtyMap.entries()) {
                    const returnedQty = returnedQtyMap.get(productId) ?? 0
                    const netQtyToRestore = Math.max(0, soldQty - returnedQty)

                    if (netQtyToRestore > 0) {
                        const inventory = await tx.inventory.findUnique({
                            where: { productId },
                        })
                        if (inventory) {
                            const newQuantity = inventory.quantity + netQtyToRestore
                            await tx.inventory.update({
                                where: { id: inventory.id },
                                data: { quantity: newQuantity },
                            })

                            alertEvents.push({
                                productId,
                                newQuantity,
                                minStock: inventory.minStock,
                            })
                        }
                    }
                }

                // 4. Update sale status to VOIDED
                const updatedSale = await tx.sale.update({
                    where: { id },
                    data: { status: 'VOIDED' },
                    include: {
                        user: true,
                        customer: true,
                        items: {
                            include: { product: true },
                        },
                    },
                })

                return updatedSale
            })

            // 5. Decouple post-void notifications
            if (alertEvents.length > 0) {
                const { NotificationService } = await import('./notification.service')
                for (const alert of alertEvents) {
                    try {
                        await NotificationService.resolveStockAlerts(alert.productId, alert.newQuantity, alert.minStock)
                    } catch (notifErr) {
                        console.warn('Post-void notification warning:', notifErr)
                    }
                }
            }

            return { success: true, data: this.mapSale(voidedSale) }
        } catch (error) {
            console.error('Void sale error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to void sale',
            }
        }
    }

    static async getByDateRange(startDate: string, endDate: string): Promise<ApiResponse<Sale[]>> {
        try {
            const prisma = getPrismaClient()
            const sales = await prisma.sale.findMany({
                where: {
                    createdAt: {
                        gte: new Date(startDate),
                        lte: new Date(endDate),
                    },
                    status: { not: 'VOIDED' },
                    deletedAt: null,
                },
                include: {
                    user: true,
                    customer: true,
                    items: {
                        include: { product: true },
                    },
                },
                orderBy: { createdAt: 'desc' },
            })

            return { success: true, data: sales.map(this.mapSale) }
        } catch (error) {
            console.error('Get sales by date range error:', error)
            return { success: false, error: 'Failed to fetch sales' }
        }
    }
```

---

### Blueprint 5: `src/renderer/pages/ReportsPage.tsx`
**Change**: In `loadReport`, filter `result.data.filter((s) => s.status !== 'VOIDED')` before calculating revenue, transaction metrics, payment methods, trends, and top products.

#### Replacement in `ReportsPage.tsx` (lines 89–96):
```typescript
            if (result.success && result.data) {
                // Feature 22: Ensure voided transactions are excluded from report summaries
                const sales = result.data.filter((s) => s.status !== 'VOIDED')

                // Calculate totals
                const totalRevenue = _.sumBy(sales, 'total') || 0
                const totalTransactions = sales.length
                const averageSale = totalTransactions > 0 ? totalRevenue / totalTransactions : 0
```

---

## 5. Verification Method

### 1. Static Verification
Inspect each modified file to confirm:
- `src/main/services/return.service.ts`:
  - `sale.status === 'VOIDED'` check present.
  - `soldQtyMap` and `priorReturnedQtyMap` calculations present.
  - `requestedQty > remainingReturnable` check present.
  - `rejectItem` guards `existingItem.reviewStatus !== 'PENDING'`.
  - `approveItem` guards `existingItem.reviewStatus !== 'PENDING'`.
- `src/main/services/sale.service.ts`:
  - `SaleService.void` wraps in `prisma.$transaction`.
  - Net restore calculation: `Math.max(0, soldQty - returnedQty)`.
  - `SaleService.getByDateRange` filters `status: { not: 'VOIDED' }` and `deletedAt: null`.
- `src/renderer/pages/ReportsPage.tsx`:
  - Filters `sales.filter(s => s.status !== 'VOIDED')`.
- `src/shared/types/api.ts` & `src/shared/schemas/index.ts`:
  - `SaleStatus` and `SaleStatusSchema` include `'PARTIALLY_RETURNED'`.

### 2. Empirical Test Execution
Worker M4-1 and Challenger M4-1 will execute the test harness:
```powershell
npx ts-node tests/e2e/run-all.ts
```
Expected result: All 20 existing suites pass (100%), with no regressions in `returns.spec.ts`, `sales.spec.ts`, `returns-boundaries.spec.ts`, `cross-feature.spec.ts`, and `real-world-scenarios.spec.ts`.

### 3. Concrete Adversarial Assertions
1. **Return on Voided Sale Rejection**:
   - Create sale -> void sale -> attempt return -> assert `success === false` and `error === 'Cannot return items from a voided sale'`.
2. **Return Quantity Bounds Rejection**:
   - Create sale of 5 units -> return 3 units -> attempt return of 3 units -> assert `success === false` and `error` contains `exceeds remaining returnable quantity (2)`.
3. **Double Rejection Idempotency**:
   - Create defective return item -> call `rejectItem` (succeeds, stock increases) -> call `rejectItem` again -> assert `success === false` and stock does not increase.
4. **Void After Partial Return Stock Protection**:
   - Initial stock 50 -> sell 10 (stock 40) -> return 3 non-defective (stock 43) -> void sale -> assert net 7 items restored -> verify final stock is exactly 50 (NOT 53).
5. **Clean Reports Void Exclusion**:
   - Create 1 completed sale ($100) and 1 voided sale ($200) -> call `SaleService.getByDateRange` -> assert only 1 sale returned with revenue $100.

### 4. Invalidation Conditions
This report would be invalidated if:
- `SaleStatus` were refactored into a separate state table rather than an enum string.
- Sales were designed never to be voided once partial returns are accepted (in POS standards, sales can be voided/cancelled by manager with net refund).
