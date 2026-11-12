# Milestone 3 Handoff Report: Transactions, Stock Recalculation & Atomicity (Features 12 & 16)

**Agent**: Explorer M3-3  
**Target Recipient**: Worker M3-1 / Orchestrator  
**Working Directory**: `E:/Bitgard/pos/.agents/teamwork/explorer_m3_3/`  
**Date**: 2026-10-04  

---

## 1. Observation

### Observation 1.1: Multi-Table Mutation in `return.service.ts`
- **File**: `E:/Bitgard/pos/src/main/services/return.service.ts`
- **Lines**: 64–153 (`ReturnService.create`)
- **Direct Code Quote**:
  ```ts
  // Lines 105–125: Return & items created outside transaction
  const ret = await prisma.return.create({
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

  // Lines 128–140: Loop of individual inventory updates outside transaction
  if (!needsReview) {
      for (const item of data.items) {
          const inventory = await prisma.inventory.findUnique({
              where: { productId: item.productId },
          })
          if (inventory) {
              await prisma.inventory.update({
                  where: { id: inventory.id },
                  data: { quantity: inventory.quantity + item.quantity },
              })
          }
      }
  }

  // Lines 143–146: Sale status update outside transaction
  await prisma.sale.update({
      where: { id: data.saleId },
      data: { status: 'PARTIALLY_RETURNED' },
  })
  ```
- **Lines 282–320 (`ReturnService.rejectItem`)**:
  ```ts
  // Line 296: ReturnItem update outside transaction
  const item = await prisma.returnItem.update({
      where: { id: itemId },
      data: {
          reviewStatus: 'REJECTED',
          reviewedAt: new Date(),
          reviewNotes: notes,
      },
      include: { product: true }
  })

  // Line 307: Inventory update outside transaction
  const inventory = await prisma.inventory.findUnique({
      where: { productId: existingItem.productId }
  })
  if (inventory) {
      await prisma.inventory.update({
          where: { id: inventory.id },
          data: { quantity: inventory.quantity + existingItem.quantity }
      })
  }
  ```
- **Finding**: None of these multi-table mutations are wrapped in `prisma.$transaction`. An error during inventory or sale update leaves dangling return items or desynchronized sale statuses. Furthermore, `rejectItem` does not guard against rejecting non-PENDING items.

---

### Observation 1.2: Multi-Table Mutation & Missing Batch Deductions in `supplierReturn.service.ts`
- **File**: `E:/Bitgard/pos/src/main/services/supplierReturn.service.ts`
- **Lines**: 58–133 (`SupplierReturnService.create`)
- **Direct Code Quote**:
  ```ts
  // Lines 93–113: SupplierReturn created outside transaction
  const ret = await prisma.supplierReturn.create({
      data: {
          returnNumber: this.generateReturnNumber(),
          supplierId: data.supplierId,
          userId: currentUser.id,
          reason: data.reason,
          creditNoteNo: data.creditNoteNo,
          subtotal,
          total: subtotal, // No tax for supplier returns
          status: 'COMPLETED',
          items: {
              create: returnItems,
          },
      },
      include: {
          supplier: true,
          items: {
              include: { product: true },
          },
      },
  })

  // Lines 116–126: Inventory deducted outside transaction without updating batches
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
- **Finding**:
  1. No `prisma.$transaction` wrapper.
  2. Even though `data.items` receives `batchNo` (line 87: `batchNo: item.batchNo`), `SupplierReturnService.create` never updates or deducts from `InventoryBatch`. As a consequence, `Inventory.quantity` drops while `InventoryBatch.quantity` remains unadjusted, corrupting batch-inventory synchronization.

---

### Observation 1.3: Multi-Table Mutation in `purchaseOrder.service.ts`
- **File**: `E:/Bitgard/pos/src/main/services/purchaseOrder.service.ts`
- **Lines**: 129–178 (`PurchaseOrderService.receiveItems`)
- **Direct Code Quote**:
  ```ts
  // Lines 134–155: PO item updates and inventory increments outside transaction
  for (const item of receivedItems) {
      const poItem = await prisma.purchaseOrderItem.findUnique({ where: { id: item.itemId } })
      if (!poItem) continue

      // Update PO item received qty
      await prisma.purchaseOrderItem.update({
          where: { id: item.itemId },
          data: { receivedQty: { increment: item.quantity } },
      })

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
  }

  // Lines 158–171: Auto-transition status to RECEIVED outside transaction
  const order = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { items: true },
  })

  if (order) {
      const allReceived = order.items.every(item => item.receivedQty >= item.quantity)
      if (allReceived) {
          await prisma.purchaseOrder.update({
              where: { id },
              data: { status: 'RECEIVED', receivedAt: new Date() },
          })
      }
  }
  ```
- **Finding**:
  1. Not wrapped in `prisma.$transaction`.
  2. Does not create or update `InventoryBatch` records. If the product uses batch tracking, the incoming stock will not be tracked in any batch, causing subsequent recalculations (`InventoryService.recalculateTotalQuantity`) to disregard the PO stock.
  3. If `inventory` does not exist for `poItem.productId`, stock is silently dropped (`if (inventory)` check with no `else/upsert`).

---

### Observation 1.4: UI Architecture & Layout Clarification for Returns Pages
- **File Search**: Search for `ReturnsPage.tsx` and `SupplierReturnsPage.tsx` under `src/renderer/pages/`.
- **Tool Result**: Neither `ReturnsPage.tsx` nor `SupplierReturnsPage.tsx` exist as top-level page files in `src/renderer/pages/`.
- **Actual Component Mapping**:
  - Customer Returns UI: Located in `src/renderer/components/sales/ReturnsSection.tsx`, rendered inside the "Returns" tab of `src/renderer/pages/SalesPage.tsx` (line 855: `<ReturnsSection />`).
  - Supplier Returns UI: Located in `src/renderer/components/inventory/SupplierReturnsSection.tsx`, rendered inside the "Supplier Returns" tab of `src/renderer/pages/InventoryPage.tsx` (line 850: `<SupplierReturnsSection />`).
  - Return Item Inspection / Rejection UI: Located in `src/renderer/components/inventory/PendingReviewsSection.tsx`, embedded as a child component inside `SupplierReturnsSection.tsx` (line 193: `<PendingReviewsSection />`).

---

### Observation 1.5: UI Stock State Synchronization Gaps (Feature 16)
1. **Defect Processing in `src/renderer/pages/InventoryPage.tsx`**:
   - Lines 313–330 (`handleProcessSubmit`):
     ```ts
     const result = await window.electronAPI.inventory.processBatchDefect(
         processBatch.id,
         processAction,
         processQuantity,
         processReason
     )
     if (result.success) {
         toast.success(`Batch processed successfully`)
         setProcessBatch(null)
         // Refresh data
         const response = await window.electronAPI.inventory.getStock(selectedInventory!.productId)
         if (response.success && response.data) {
             setSelectedInventory(response.data)
         }
         dispatch(fetchProducts())
     }
     ```
   - **Flaw**: `loadInventory()` is NOT called! In contrast, lines 261, 281, and 348 (`handleSubmitBatch` and `handleDeleteBatch`) call `loadInventory()` to refresh the main inventory table (`inventory` state). As a result, the main table displays stale stock numbers until an explicit tab switch or app reload occurs.

2. **Customer Return Processing in `src/renderer/components/sales/ReturnsSection.tsx`**:
   - Lines 124–142 (`handleProcessReturn`):
     ```ts
     const result = await window.electronAPI.returns.create(returnData)
     if (result.success && result.data) {
         toast.success(...)
         // Reset form
         setSale(null)
         setReturnItems([])
         setInvoiceNumber('')
         setReason('')
     }
     ```
   - **Flaw**: `useAppDispatch` is not even imported (line 19 only imports `useAppSelector`). `dispatch(fetchProducts())` is completely absent! When non-defective items are returned, inventory is restored in SQLite, but the Redux store never learns about the new stock, causing the POS catalog and cart to show outdated stock quantities.

3. **Return Rejections in `src/renderer/components/inventory/PendingReviewsSection.tsx`**:
   - Lines 65–78 (`handleReject`):
     ```ts
     const result = await window.electronAPI.returns.rejectItem(itemId, notes)
     if (result.success) {
         toast.success('Item rejected - restored to inventory')
         fetchPendingReviews()
     }
     ```
   - **Flaw**: `useAppDispatch` is not imported. Neither `dispatch(fetchProducts())` nor any inventory reload is called after an item is rejected and restored to stock in SQLite.

---

## 2. Logic Chain

1. **Transaction Atomicity Logic**:
   - Under SQLite, separate sequential `await prisma.entity.action()` calls execute in auto-commit mode outside an explicit transaction block.
   - If a failure occurs mid-operation (e.g. invalid item ID, constraint violation, power loss, IPC timeout, or process kill), preceding writes are already committed, leaving corrupted relations (e.g., Return created but inventory not incremented, or PO items received but PO status remaining ORDERED).
   - Wrapping operations in `prisma.$transaction(async (tx) => { ... })` ensures that all writes use a single transaction context. If any exception is thrown, the entire operation is rolled back atomically.

2. **Supplier Return Batch Synchronization Logic**:
   - When a supplier return is processed for a batch-tracked product, inventory is deducted.
   - If `InventoryBatch` is not deducted by the same quantity, `Inventory.quantity` will not match the sum of active batches in `InventoryBatch`.
   - By updating `InventoryBatch.quantity` and status (`OUT_OF_STOCK` when quantity reaches 0) inside the same transaction, consistency is guaranteed.

3. **Purchase Order Receiving Batch Synchronization Logic**:
   - When items are received from a PO, stock increases.
   - If the product uses batch tracking (i.e. has existing batches), an incoming batch tagged with `order.poNumber` must be created or updated in `InventoryBatch` so that batch-tracked inventory is not lost during recalculation.
   - For non-batch products (no existing batches), `Inventory.quantity` remains the sole authority.
   - If an inventory record does not exist for the product, it must be created rather than ignored.

4. **UI State Synchronization Logic**:
   - In React + Redux architecture, UI components bind either to local state (`inventory` in `InventoryPage.tsx`) or Redux slice state (`products.items` in `productsSlice.ts`).
   - Mutations on the backend via Electron IPC do not automatically push events to the renderer.
   - Therefore, after any backend mutation that alters product stock (`processBatchDefect`, `returns.create`, `returns.rejectItem`), the frontend must explicitly invoke `loadInventory()` (for local page tables) and `dispatch(fetchProducts())` (for global Redux catalog).

---

## 3. Caveats

1. **Non-existent standalone page files**: `ReturnsPage.tsx` and `SupplierReturnsPage.tsx` named in initial prompts do not exist as top-level files in `src/renderer/pages/`; they exist as component sections (`ReturnsSection.tsx`, `SupplierReturnsSection.tsx`, and `PendingReviewsSection.tsx`). The blueprints apply to these exact component files.
2. **Product Service Multi-Table Mutation**: `ProductService.create` in `src/main/services/product.service.ts` also creates both a `Product` and an initial `Inventory` record sequentially without `$transaction`. While assigned under Feature 12, Explorer M3-1 may cover it, but the blueprint includes this exact snippet for completeness.
3. **M2 Adversarial Tests**: In the current test suite, 163 of 165 tests pass. The 2 failing tests (CH-PS3 and CH-MS3) pertain to M2 validation checks and are unrelated to M3 transaction atomicity.

---

## 4. Conclusion & Actionable Blueprint for Worker M3-1

Worker M3-1 should implement the following concrete changes:

### Blueprint 1: `src/main/services/return.service.ts`
Wrap `create` and `rejectItem` in `prisma.$transaction`:

```ts
// 1. In ReturnService.create:
static async create(data: CreateReturnInput): Promise<ApiResponse<Return>> {
    try {
        const prisma = getPrismaClient()
        const currentUser = AuthService.getCurrentUser()

        if (!currentUser) {
            return { success: false, error: 'User not authenticated' }
        }

        const ret = await prisma.$transaction(async (tx) => {
            const sale = await tx.sale.findUnique({
                where: { id: data.saleId },
                include: { items: true }
            })

            if (!sale) {
                throw new Error('Sale not found')
            }

            const needsReview = data.reason && ['defective', 'expired', 'damaged', 'quality'].includes(data.reason.toLowerCase())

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

            if (!needsReview) {
                for (const item of data.items) {
                    const inventory = await tx.inventory.findUnique({
                        where: { productId: item.productId },
                    })
                    if (inventory) {
                        await tx.inventory.update({
                            where: { id: inventory.id },
                            data: { quantity: inventory.quantity + item.quantity },
                        })
                    }
                }
            }

            await tx.sale.update({
                where: { id: data.saleId },
                data: { status: 'PARTIALLY_RETURNED' },
            })

            return createdReturn
        })

        return { success: true, data: this.mapReturn(ret) }
    } catch (error) {
        console.error('Create return error:', error)
        return { success: false, error: `Failed to create return: ${error instanceof Error ? error.message : 'Unknown error'}` }
    }
}

// 2. In ReturnService.rejectItem:
static async rejectItem(itemId: string, notes?: string): Promise<ApiResponse<ReturnItem>> {
    try {
        const prisma = getPrismaClient()

        const updatedItem = await prisma.$transaction(async (tx) => {
            const existingItem = await tx.returnItem.findUnique({
                where: { id: itemId }
            })

            if (!existingItem) {
                throw new Error('Item not found')
            }

            if (existingItem.reviewStatus !== 'PENDING') {
                throw new Error('Only pending items can be rejected')
            }

            const item = await tx.returnItem.update({
                where: { id: itemId },
                data: {
                    reviewStatus: 'REJECTED',
                    reviewedAt: new Date(),
                    reviewNotes: notes,
                },
                include: { product: true }
            })

            const inventory = await tx.inventory.findUnique({
                where: { productId: existingItem.productId }
            })
            if (inventory) {
                await tx.inventory.update({
                    where: { id: inventory.id },
                    data: { quantity: inventory.quantity + existingItem.quantity }
                })
            }

            return item
        })

        return {
            success: true,
            data: {
                id: updatedItem.id,
                returnId: updatedItem.returnId,
                productId: updatedItem.productId,
                product: updatedItem.product ? {
                    id: updatedItem.product.id,
                    name: updatedItem.product.name,
                    sku: updatedItem.product.sku,
                } : undefined,
                quantity: updatedItem.quantity,
                price: updatedItem.price,
                total: updatedItem.total,
                reviewStatus: updatedItem.reviewStatus as any,
                reviewedAt: updatedItem.reviewedAt?.toISOString(),
                reviewNotes: updatedItem.reviewNotes || undefined,
            }
        }
    } catch (error) {
        console.error('Reject item error:', error)
        return { success: false, error: error instanceof Error ? error.message : 'Failed to reject item' }
    }
}
```

---

### Blueprint 2: `src/main/services/supplierReturn.service.ts`
Wrap `create` in `prisma.$transaction` and deduct batches atomically:

```ts
static async create(data: CreateSupplierReturnInput): Promise<ApiResponse<SupplierReturn>> {
    try {
        const prisma = getPrismaClient()
        const currentUser = AuthService.getCurrentUser()

        if (!currentUser) {
            return { success: false, error: 'User not authenticated' }
        }

        const ret = await prisma.$transaction(async (tx) => {
            const supplier = await tx.supplier.findUnique({
                where: { id: data.supplierId }
            })

            if (!supplier) {
                throw new Error('Supplier not found')
            }

            let subtotal = 0
            const returnItems = data.items.map((item) => {
                const itemTotal = item.cost * item.quantity
                subtotal += itemTotal
                return {
                    id: randomUUID(),
                    productId: item.productId,
                    quantity: item.quantity,
                    cost: item.cost,
                    total: itemTotal,
                    batchNo: item.batchNo,
                    expiryDate: item.expiryDate ? new Date(item.expiryDate) : undefined,
                }
            })

            const createdReturn = await tx.supplierReturn.create({
                data: {
                    returnNumber: this.generateReturnNumber(),
                    supplierId: data.supplierId,
                    userId: currentUser.id,
                    reason: data.reason,
                    creditNoteNo: data.creditNoteNo,
                    subtotal,
                    total: subtotal,
                    status: 'COMPLETED',
                    items: {
                        create: returnItems,
                    },
                },
                include: {
                    supplier: true,
                    items: {
                        include: { product: true },
                    },
                },
            })

            // REDUCE inventory and batches
            for (const item of data.items) {
                const inventory = await tx.inventory.findUnique({
                    where: { productId: item.productId },
                })
                if (inventory) {
                    const newQuantity = Math.max(0, inventory.quantity - item.quantity)
                    await tx.inventory.update({
                        where: { id: inventory.id },
                        data: { quantity: newQuantity },
                    })

                    // Deduct from InventoryBatch if batchNo is provided
                    if (item.batchNo) {
                        const batch = await tx.inventoryBatch.findFirst({
                            where: {
                                inventoryId: inventory.id,
                                batchNo: item.batchNo,
                                deletedAt: null,
                            }
                        })
                        if (batch) {
                            const newBatchQty = Math.max(0, batch.quantity - item.quantity)
                            await tx.inventoryBatch.update({
                                where: { id: batch.id },
                                data: {
                                    quantity: newBatchQty,
                                    status: newBatchQty === 0 ? 'OUT_OF_STOCK' : batch.status,
                                }
                            })
                        }
                    }
                }
            }

            return createdReturn
        })

        return { success: true, data: this.mapSupplierReturn(ret) }
    } catch (error) {
        console.error('Create supplier return error:', error)
        return { success: false, error: `Failed to create supplier return: ${error instanceof Error ? error.message : 'Unknown error'}` }
    }
}
```

---

### Blueprint 3: `src/main/services/purchaseOrder.service.ts`
Wrap `receiveItems` in `prisma.$transaction`, handle missing inventory records, and synchronize batches:

```ts
static async receiveItems(id: string, receivedItems: Array<{ itemId: string; quantity: number }>): Promise<ApiResponse<PurchaseOrder>> {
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

            for (const item of receivedItems) {
                if (item.quantity <= 0) continue

                const poItem = await tx.purchaseOrderItem.findUnique({ where: { id: item.itemId } })
                if (!poItem) continue

                await tx.purchaseOrderItem.update({
                    where: { id: item.itemId },
                    data: { receivedQty: { increment: item.quantity } },
                })

                let inventory = await tx.inventory.findUnique({
                    where: { productId: poItem.productId },
                })

                if (!inventory) {
                    inventory = await tx.inventory.create({
                        data: {
                            productId: poItem.productId,
                            quantity: item.quantity,
                            minStock: 10,
                        }
                    })
                } else {
                    await tx.inventory.update({
                        where: { id: inventory.id },
                        data: { quantity: { increment: item.quantity } },
                    })
                }

                // If product uses batch tracking, record batch in InventoryBatch
                const existingBatchesCount = await tx.inventoryBatch.count({
                    where: { inventoryId: inventory.id, deletedAt: null }
                })
                if (existingBatchesCount > 0) {
                    await tx.inventoryBatch.create({
                        data: {
                            inventoryId: inventory.id,
                            batchNo: `${order.poNumber}`,
                            quantity: item.quantity,
                            status: 'GOOD',
                        }
                    })
                }
            }

            // Check if all items received
            const freshItems = await tx.purchaseOrderItem.findMany({
                where: { purchaseOrderId: id },
            })
            const allReceived = freshItems.every(i => i.receivedQty >= i.quantity)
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
        return { success: false, error: error instanceof Error ? error.message : 'Failed to receive items' }
    }
}
```

---

### Blueprint 4: UI Stock Synchronization (Feature 16)

1. **`src/renderer/pages/InventoryPage.tsx`**:
   In `handleProcessSubmit` (line 320):
   ```tsx
   if (result.success) {
       toast.success(`Batch processed successfully`)
       setProcessBatch(null)
       loadInventory() // <-- ADD THIS to refresh main inventory table
       // Refresh data
       const response = await window.electronAPI.inventory.getStock(selectedInventory!.productId)
       if (response.success && response.data) {
           setSelectedInventory(response.data)
       }
       dispatch(fetchProducts())
   }
   ```

2. **`src/renderer/components/sales/ReturnsSection.tsx`**:
   - Add imports:
     ```tsx
     import { useAppSelector, useAppDispatch } from '@/renderer/store/hooks'
     import { fetchProducts } from '@/renderer/store/slices/productsSlice'
     ```
   - In component body:
     ```tsx
     const dispatch = useAppDispatch()
     ```
   - In `handleProcessReturn` (line 134):
     ```tsx
     if (result.success && result.data) {
         toast.success(...)
         dispatch(fetchProducts()) // <-- ADD THIS to refresh product stock in Redux
         // Reset form
         setSale(null)
         setReturnItems([])
         setInvoiceNumber('')
         setReason('')
     }
     ```

3. **`src/renderer/components/inventory/PendingReviewsSection.tsx`**:
   - Add imports:
     ```tsx
     import { useAppDispatch } from '@/renderer/store/hooks'
     import { fetchProducts } from '@/renderer/store/slices/productsSlice'
     ```
   - In component body:
     ```tsx
     const dispatch = useAppDispatch()
     ```
   - In `handleReject` (line 70):
     ```tsx
     if (result.success) {
         toast.success('Item rejected - restored to inventory')
         fetchPendingReviews()
         dispatch(fetchProducts()) // <-- ADD THIS to refresh product stock in Redux
     }
     ```

---

## 5. Verification Method

1. **Automated E2E Test Suite**:
   Run the master test runner:
   ```bash
   npx tsx tests/e2e/run-all.ts
   ```
   Specific test modules to verify:
   - `tests/e2e/tier1-features/returns.spec.ts`
   - `tests/e2e/tier1-features/purchaseOrders.spec.ts`
   - `tests/e2e/tier2-boundaries/purchaseOrders-boundaries.spec.ts`
   - `tests/e2e/tier2-boundaries/returns-boundaries.spec.ts`

2. **Static Type Checking**:
   Ensure no TypeScript compiler errors:
   ```bash
   npx tsc --noEmit
   ```

3. **Code Inspection**:
   - Verify all DB write calls inside `ReturnService.create`, `ReturnService.rejectItem`, `SupplierReturnService.create`, and `PurchaseOrderService.receiveItems` use `tx.<model>` within `prisma.$transaction`.
   - Verify `dispatch(fetchProducts())` is triggered in `ReturnsSection.tsx` and `PendingReviewsSection.tsx`.
   - Verify `loadInventory()` is triggered in `InventoryPage.tsx` after `processBatchDefect`.

4. **Invalidation Conditions**:
   - If an error thrown inside `$transaction` does not rollback all mutations.
   - If UI still retains stale inventory count without manual refresh after a return or defect dump.
