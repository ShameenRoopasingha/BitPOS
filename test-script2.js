const { z } = require('zod');

const CreateProductSchema = z.object({
    sku: z.string().min(1, 'SKU is required'),
    name: z.string().min(2, 'Name must be at least 2 characters'),
    description: z.string().optional(),
    price: z.number().positive('Price must be positive'),
    cost: z.number().positive('Cost must be positive'),
    categoryId: z.string().uuid('Invalid category ID'),
    supplierId: z.string().uuid('Invalid supplier ID').optional(),
    initialStock: z.number().int().nonnegative().optional(),
    minStock: z.number().int().nonnegative().optional(),
});

const productData = {
    name: "Wireless Mouse",
    sku: "TEST-001",
    description: "Ergonomic wireless mouse",
    price: parseFloat("25.99") || 0,
    cost: parseFloat("15.00") || 0,
    categoryId: "8995ba6f-2761-423e-a5b9-6ff620eae687", // Valid UUID from my previous script
    minStock: parseInt("10") || 10,
    sellType: "PACKAGED",
    unitOfMeasure: "pcs",
    isActive: true
};

try {
    const validated = CreateProductSchema.parse(productData);
    console.log("Validated successfully:", validated);
} catch (e) {
    console.error("Validation failed:", e);
}
