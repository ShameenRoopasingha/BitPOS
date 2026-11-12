// Zod Schemas for validation
import { z } from 'zod'

export type ValidationResult<T> =
    | { success: true; data: T }
    | { success: false; error: string }

export function safeValidate<T>(
    schema: z.ZodType<T>,
    data: unknown
): ValidationResult<T> {
    const result = schema.safeParse(data)
    if (!result.success) {
        const errorMessages = result.error.errors.map((issue) => {
            const fieldPath = issue.path.join('.')
            return fieldPath ? `${fieldPath}: ${issue.message}` : issue.message
        })
        return { success: false, error: `Validation error: ${errorMessages.join(', ')}` }
    }
    return { success: true, data: result.data }
}

// ============================================
// ENUMS
// ============================================

export const RoleSchema = z.enum(['SHOP_OWNER', 'SALES_ADMIN', 'CASHIER', 'SELLER'])
export const BatchStatusSchema = z.enum(['GOOD', 'EXPIRING_SOON', 'EXPIRED', 'DEFECTIVE', 'OUT_OF_STOCK'])
export const PaymentTypeSchema = z.enum(['CASH', 'CARD', 'MOBILE'])
export const SaleStatusSchema = z.enum(['COMPLETED', 'VOIDED', 'PENDING', 'PARTIALLY_RETURNED'])
export const NotificationTypeSchema = z.enum(['LOW_STOCK', 'OUT_OF_STOCK', 'EXPIRING_SOON', 'EXPIRED', 'DEFECTIVE'])

// ============================================
// USER SCHEMAS
// ============================================

export const CreateUserSchema = z.object({
    email: z.string().email('Invalid email address'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    name: z.string().min(2, 'Name must be at least 2 characters'),
    role: RoleSchema,
})

export const UpdateUserSchema = z.object({
    email: z.string().email('Invalid email address').optional(),
    password: z.string().min(6, 'Password must be at least 6 characters').optional(),
    name: z.string().min(2, 'Name must be at least 2 characters').optional(),
    role: RoleSchema.optional(),
    isActive: z.boolean().optional(),
})

export const LoginSchema = z.object({
    email: z.string().email('Invalid email address'),
    password: z.string().min(1, 'Password is required'),
})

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
    unitOfMeasure: z.enum(['pcs', 'kg', 'g', 'L', 'mL']).default('pcs'),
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
    unitOfMeasure: z.enum(['pcs', 'kg', 'g', 'L', 'mL']).optional(),
    isActive: z.boolean().optional(),
})

// ============================================
// CATEGORY SCHEMAS
// ============================================

export const CreateCategorySchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters'),
})

export const UpdateCategorySchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters').optional(),
})

// ============================================
// INVENTORY SCHEMAS
// ============================================

export const UpdateStockSchema = z.object({
    quantity: z.number().int(),
    batchNo: z.string().optional(),
    expiryDate: z.string().datetime().optional(),
    status: BatchStatusSchema.optional(),
})

export const CreateBatchSchema = z.object({
    batchNo: z.string().min(1, 'Batch number is required'),
    quantity: z.number().int().positive('Quantity must be positive'),
    expiryDate: z.string().datetime().optional(),
    status: BatchStatusSchema.optional(),
})

// ============================================
// SALE SCHEMAS
// ============================================

export const SaleItemInputSchema = z.object({
    productId: z.string().uuid('Invalid product ID'),
    quantity: z.number().positive('Quantity must be positive').superRefine((val, ctx) => {
        if (!Number.isFinite(val)) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'Expected integer, received number',
            })
        }
    }),
    price: z.number().nonnegative('Price must be non-negative'),
    discount: z.number().nonnegative().optional(),
})

export const CreateSaleSchema = z.object({
    customerId: z.string().uuid().optional().nullable(),
    items: z.array(SaleItemInputSchema).min(1, 'At least one item is required'),
    tax: z.number().nonnegative('Tax must be non-negative'),
    taxInclusive: z.boolean().optional(),
    discount: z.number().nonnegative().optional(),
    discountCode: z.string().optional().nullable(),
    paymentType: PaymentTypeSchema,
})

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

// ============================================
// SUPPLIER SCHEMAS
// ============================================

export const CreateSupplierSchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters'),
    company: z.string().optional().nullable(),
    contactName: z.string().optional().nullable(),
    email: z.string().email('Invalid email').optional().nullable(),
    phone: z.string().optional().nullable(),
    address: z.string().optional().nullable(),
    notes: z.string().optional().nullable(),
})

export const UpdateSupplierSchema = z.object({
    name: z.string().min(2).optional(),
    company: z.string().optional().nullable(),
    contactName: z.string().optional().nullable(),
    email: z.string().email().optional().nullable(),
    phone: z.string().optional().nullable(),
    address: z.string().optional().nullable(),
    notes: z.string().optional().nullable(),
    isActive: z.boolean().optional(),
})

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
    usageLimit: z.number().int('Usage limit must be a positive integer').positive('Usage limit must be a positive integer').optional().nullable(),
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

// ============================================
// TYPE EXPORTS
// ============================================

export type CreateUserInput = z.infer<typeof CreateUserSchema>
export type UpdateUserInput = z.infer<typeof UpdateUserSchema>
export type LoginInput = z.infer<typeof LoginSchema>
export type CreateProductInput = z.infer<typeof CreateProductSchema>
export type UpdateProductInput = z.infer<typeof UpdateProductSchema>
export type CreateCategoryInput = z.infer<typeof CreateCategorySchema>
export type UpdateCategoryInput = z.infer<typeof UpdateCategorySchema>
export type UpdateStockInput = z.infer<typeof UpdateStockSchema>
export type CreateBatchInput = z.infer<typeof CreateBatchSchema>
export type CreateSaleInput = z.infer<typeof CreateSaleSchema>
export type SaleItemInput = z.infer<typeof SaleItemInputSchema>
export type CreateCustomerInput = z.infer<typeof CreateCustomerSchema>
export type UpdateCustomerInput = z.infer<typeof UpdateCustomerSchema>
export type CreateSupplierInput = z.infer<typeof CreateSupplierSchema>
export type UpdateSupplierInput = z.infer<typeof UpdateSupplierSchema>
export type ReturnItemInput = z.infer<typeof ReturnItemInputSchema>
export type CreateReturnInput = z.infer<typeof CreateReturnSchema>
export type SupplierReturnItemInput = z.infer<typeof SupplierReturnItemInputSchema>
export type CreateSupplierReturnInput = z.infer<typeof CreateSupplierReturnSchema>
export type CreateDiscountInput = z.infer<typeof CreateDiscountSchema>
export type PurchaseOrderItemInput = z.infer<typeof PurchaseOrderItemInputSchema>
export type CreatePurchaseOrderInput = z.infer<typeof CreatePurchaseOrderSchema>
