# Proposed Code Changes for Worker M2

## 1. `src/shared/schemas/index.ts`

```typescript
// Replace lines 61-83 with:
// ============================================
// PRODUCT SCHEMAS
// ============================================

export const CreateProductSchema = z.object({
    sku: z.string().min(1, 'SKU is required'),
    barcode: z.string().optional().nullable(),
    name: z.string().min(2, 'Name must be at least 2 characters'),
    description: z.string().optional().nullable(),
    price: z.number().positive('Price must be positive'),
    cost: z.number().nonnegative('Cost must be non-negative'),
    categoryId: z.string().uuid('Invalid category ID'),
    supplierId: z.string().uuid('Invalid supplier ID').optional().nullable(),
    sellType: z.enum(['PACKAGED', 'LOOSE']).default('PACKAGED'),
    unitOfMeasure: z.string().default('pcs'),
    initialStock: z.number().int().nonnegative().optional(),
    minStock: z.number().int().nonnegative().optional(),
})

export const UpdateProductSchema = z.object({
    sku: z.string().min(1).optional(),
    barcode: z.string().optional().nullable(),
    name: z.string().min(2).optional(),
    description: z.string().optional().nullable(),
    price: z.number().positive().optional(),
    cost: z.number().nonnegative().optional(),
    categoryId: z.string().uuid().optional(),
    supplierId: z.string().uuid().nullable().optional(),
    sellType: z.enum(['PACKAGED', 'LOOSE']).optional(),
    unitOfMeasure: z.string().optional(),
    isActive: z.boolean().optional(),
})

// Replace lines 118-132 with:
// ============================================
// SALE SCHEMAS
// ============================================

export const SaleItemInputSchema = z.object({
    productId: z.string().uuid('Invalid product ID'),
    quantity: z.number().positive('Quantity must be positive'),
    price: z.number().nonnegative('Price must be non-negative'),
    discount: z.number().nonnegative().optional(),
})

export const CreateSaleSchema = z.object({
    customerId: z.string().uuid().optional().nullable(),
    items: z.array(SaleItemInputSchema).min(1, 'At least one item is required'),
    tax: z.number().nonnegative('Tax must be non-negative'),
    discount: z.number().nonnegative().optional(),
    paymentType: PaymentTypeSchema,
})

// Replace lines 137-153 with:
// ============================================
// CUSTOMER SCHEMAS
// ============================================

export const CreateCustomerSchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters'),
    email: z.string().email('Invalid email').optional().nullable(),
    phone: z.string().optional().nullable(),
    address: z.string().optional().nullable(),
    notes: z.string().optional().nullable(),
    nid: z.string().optional().nullable(),
    isActive: z.boolean().default(true).optional(),
})

export const UpdateCustomerSchema = z.object({
    name: z.string().min(2).optional(),
    email: z.string().email().optional().nullable(),
    phone: z.string().optional().nullable(),
    address: z.string().optional().nullable(),
    notes: z.string().optional().nullable(),
    nid: z.string().optional().nullable(),
    isActive: z.boolean().optional(),
})

// Add after line 178:
// ============================================
// RETURN SCHEMAS
// ============================================

export const ReturnItemInputSchema = z.object({
    productId: z.string().uuid('Invalid product ID'),
    quantity: z.number().positive('Quantity must be positive'),
    price: z.number().nonnegative('Price must be non-negative'),
})

export const CreateReturnSchema = z.object({
    saleId: z.string().uuid('Invalid sale ID'),
    reason: z.string().optional().nullable(),
    items: z.array(ReturnItemInputSchema).min(1, 'At least one item is required'),
    tax: z.number().nonnegative('Tax must be non-negative'),
})

// ============================================
// SUPPLIER RETURN SCHEMAS
// ============================================

export const SupplierReturnItemInputSchema = z.object({
    productId: z.string().uuid('Invalid product ID'),
    quantity: z.number().positive('Quantity must be positive'),
    cost: z.number().nonnegative('Cost must be non-negative'),
    batchNo: z.string().optional().nullable(),
    expiryDate: z.string().optional().nullable(),
})

export const CreateSupplierReturnSchema = z.object({
    supplierId: z.string().uuid('Invalid supplier ID'),
    reason: z.string().min(1, 'Reason is required'),
    creditNoteNo: z.string().optional().nullable(),
    items: z.array(SupplierReturnItemInputSchema).min(1, 'At least one item is required'),
})

// ============================================
// DISCOUNT SCHEMAS
// ============================================

export const DiscountTypeSchema = z.enum(['PERCENTAGE', 'FIXED'])

export const CreateDiscountSchema = z.object({
    code: z.string().min(1, 'Discount code is required'),
    name: z.string().min(1, 'Discount name is required'),
    type: DiscountTypeSchema,
    value: z.number().positive('Value must be positive'),
    minPurchase: z.number().nonnegative('Minimum purchase must be non-negative').optional().nullable(),
    maxDiscount: z.number().nonnegative('Maximum discount must be non-negative').optional().nullable(),
    startDate: z.string().optional().nullable(),
    endDate: z.string().optional().nullable(),
    usageLimit: z.number().int().positive('Usage limit must be a positive integer').optional().nullable(),
})

// ============================================
// PURCHASE ORDER SCHEMAS
// ============================================

export const PurchaseOrderItemInputSchema = z.object({
    productId: z.string().uuid('Invalid product ID'),
    quantity: z.number().positive('Quantity must be positive'),
    unitCost: z.number().nonnegative('Unit cost must be non-negative'),
})

export const CreatePurchaseOrderSchema = z.object({
    supplierId: z.string().uuid('Invalid supplier ID'),
    items: z.array(PurchaseOrderItemInputSchema).min(1, 'At least one item is required'),
    tax: z.number().nonnegative('Tax must be non-negative').optional(),
    notes: z.string().optional().nullable(),
})

// In TYPE EXPORTS, append:
export type ReturnItemInput = z.infer<typeof ReturnItemInputSchema>
export type CreateReturnInput = z.infer<typeof CreateReturnSchema>
export type SupplierReturnItemInput = z.infer<typeof SupplierReturnItemInputSchema>
export type CreateSupplierReturnInput = z.infer<typeof CreateSupplierReturnSchema>
export type CreateDiscountInput = z.infer<typeof CreateDiscountSchema>
export type PurchaseOrderItemInput = z.infer<typeof PurchaseOrderItemInputSchema>
export type CreatePurchaseOrderInput = z.infer<typeof CreatePurchaseOrderSchema>
```

---

## 2. `src/shared/types/api.ts`

```typescript
// In CreateCustomerInput (lines 272-280), add isActive?: boolean:
export interface CreateCustomerInput {
    name: string
    email?: string | null
    phone?: string | null
    address?: string | null
    notes?: string | null
    nid?: string | null
    isActive?: boolean
}
```

---

## 3. `src/main/services/product.service.ts`

```typescript
// In mapProduct (lines 9-52), add barcode, fallback cost, sellType, unitOfMeasure:
    private static mapProduct(product: any): Product {
        return {
            id: product.id,
            sku: product.sku,
            barcode: product.barcode ?? undefined,
            name: product.name,
            description: product.description,
            price: product.price,
            cost: product.cost ?? 0,
            categoryId: product.categoryId,
            category: product.category ? {
                id: product.category.id,
                name: product.category.name,
                createdAt: product.category.createdAt.toISOString(),
                updatedAt: product.category.updatedAt.toISOString(),
            } : undefined,
            supplierId: product.supplierId,
            supplier: product.supplier ? {
                id: product.supplier.id,
                name: product.supplier.name,
                contactName: product.supplier.contactName,
                email: product.supplier.email,
                phone: product.supplier.phone,
                address: product.supplier.address,
                notes: product.supplier.notes,
                isActive: product.supplier.isActive,
                createdAt: product.supplier.createdAt.toISOString(),
                updatedAt: product.supplier.updatedAt.toISOString(),
            } : undefined,
            sellType: product.sellType || 'PACKAGED',
            unitOfMeasure: product.unitOfMeasure || 'pcs',
            isActive: product.isActive,
            inventory: product.inventory ? {
                id: product.inventory.id,
                productId: product.inventory.productId,
                quantity: product.inventory.quantity,
                minStock: product.inventory.minStock,
                location: product.inventory.location,
                createdAt: product.inventory.createdAt.toISOString(),
                updatedAt: product.inventory.updatedAt.toISOString(),
            } : undefined,
            createdAt: product.createdAt.toISOString(),
            updatedAt: product.updatedAt.toISOString(),
        }
    }

// In create (lines 66-76), persist barcode, sellType, unitOfMeasure, cost fallback:
            const product = await prisma.product.create({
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
                },
                include: {
                    category: true,
                    supplier: true,
                },
            })

// In update (lines 149-160), handle barcode empty string safely:
            const updateData: any = { ...data }
            if (data.barcode !== undefined) {
                updateData.barcode = (data.barcode && data.barcode.trim() !== '') ? data.barcode.trim() : null
            }

            const product = await prisma.product.update({
                where: { id },
                data: updateData,
                include: {
                    category: true,
                    supplier: true,
                    inventory: true,
                },
            })

// In search (lines 210-216), add barcode to Fuse keys:
            if (!this.fuseInstance) {
                this.fuseInstance = new Fuse(result.data, {
                    keys: ['name', 'sku', 'barcode', 'description', 'category.name'],
                    threshold: 0.3,
                    includeScore: true,
                })
            }
```

---

## 4. `src/main/services/customer.service.ts`

```typescript
// In create (lines 37-46), add isActive:
            const customer = await prisma.customer.create({
                data: {
                    name: data.name,
                    email: data.email,
                    phone: data.phone,
                    address: data.address,
                    notes: data.notes,
                    nid: data.nid,
                    isActive: data.isActive ?? true,
                },
            })
```

---

## 5. `src/main/controllers/index.ts`

```typescript
// In imports (lines 22-35), add:
    CreateReturnSchema,
    CreateSupplierReturnSchema,
    CreateDiscountSchema,
    CreatePurchaseOrderSchema,

// Replace RETURNS_CREATE (lines 447-450) with:
    ipcMain.handle(IPC_CHANNELS.RETURNS_CREATE, async (_, data) => {
        try {
            const validation = safeValidate(CreateReturnSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await ReturnService.create(validation.data)
        } catch (error: any) {
            console.error('RETURNS_CREATE error:', error)
            return { success: false, error: error?.message || 'Failed to create return' }
        }
    })

// Replace SUPPLIER_RETURNS_CREATE (lines 478-481) with:
    ipcMain.handle(IPC_CHANNELS.SUPPLIER_RETURNS_CREATE, async (_, data) => {
        try {
            const validation = safeValidate(CreateSupplierReturnSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await SupplierReturnService.create(validation.data)
        } catch (error: any) {
            console.error('SUPPLIER_RETURNS_CREATE error:', error)
            return { success: false, error: error?.message || 'Failed to create supplier return' }
        }
    })

// Replace discounts:create (lines 493-498) with:
    ipcMain.handle('discounts:create', async (_, data) => {
        try {
            const check = await TierEnforcementService.canAccessFeature('hasDiscounts')
            if (!check.allowed) return { success: false, error: 'Discounts are not available on your current plan. Please upgrade.' }

            const validation = safeValidate(CreateDiscountSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await DiscountService.create(validation.data)
        } catch (error: any) {
            console.error('DISCOUNTS_CREATE error:', error)
            return { success: false, error: error?.message || 'Failed to create discount' }
        }
    })

// Replace purchaseOrders:create (lines 515-520) with:
    ipcMain.handle('purchaseOrders:create', async (_, data) => {
        try {
            const check = await TierEnforcementService.canAccessFeature('hasPurchaseOrders')
            if (!check.allowed) return { success: false, error: 'Purchase Orders are not available on your current plan. Please upgrade.' }

            const validation = safeValidate(CreatePurchaseOrderSchema, data)
            if (!validation.success) return { success: false, error: validation.error }

            return await PurchaseOrderService.create(validation.data)
        } catch (error: any) {
            console.error('PURCHASE_ORDERS_CREATE error:', error)
            return { success: false, error: error?.message || 'Failed to create purchase order' }
        }
    })
```
