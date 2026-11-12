// Adversarial & Boundary Test Suite: InventoryService.getLowStock()
// Tests low stock detection under a matrix of database conditions:
// thresholds, boundaries, negative stock, soft-deletes, inactive products,
// batches relations, and contract fidelity.

import '../e2e/bootstrap';
import { describe, it, expect, beforeAll, afterAll } from '../e2e/runner';
import { prisma, trackEntity, cleanupTrackedEntities, generateSku, generateId } from '../e2e/harness';
import { InventoryService } from '../../src/main/services/inventory.service';

export function registerLowStockStressTests(): void {
    describe('M1 Adversarial Suite: InventoryService.getLowStock() Database Conditions', () => {
        let testCategoryId: string;

        beforeAll(async () => {
            // Create a test category for isolating our low stock test products
            const category = await prisma.category.create({
                data: {
                    name: `LowStock-Cat-${Date.now()}`,
                },
            });
            testCategoryId = category.id;
            trackEntity('category', category.id);
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        // Helper to create a product and inventory pair with tracked cleanup
        async function createProductWithInventory(options: {
            name: string;
            quantity: number;
            minStock?: number;
            isActive?: boolean;
            productDeletedAt?: Date | null;
            inventoryDeletedAt?: Date | null;
            batches?: Array<{ batchNo: string; quantity: number; status?: string; expiryDate?: Date }>;
        }) {
            const product = await prisma.product.create({
                data: {
                    sku: generateSku('LS'),
                    name: options.name,
                    price: 25.0,
                    cost: 15.0,
                    categoryId: testCategoryId,
                    isActive: options.isActive !== undefined ? options.isActive : true,
                    deletedAt: options.productDeletedAt || null,
                },
            });
            trackEntity('product', product.id);

            const inventory = await prisma.inventory.create({
                data: {
                    productId: product.id,
                    quantity: options.quantity,
                    minStock: options.minStock !== undefined ? options.minStock : 10,
                    deletedAt: options.inventoryDeletedAt || null,
                    batches: options.batches && options.batches.length > 0 ? {
                        create: options.batches.map(b => ({
                            batchNo: b.batchNo,
                            quantity: b.quantity,
                            status: b.status || 'GOOD',
                            expiryDate: b.expiryDate,
                        })),
                    } : undefined,
                },
                include: {
                    batches: true,
                },
            });
            trackEntity('inventory', inventory.id);

            return { product, inventory };
        }

        it('Condition 1: identifies strictly low stock items (quantity < minStock)', async () => {
            const { product } = await createProductWithInventory({
                name: 'Low Stock Item Qty 2 Min 10',
                quantity: 2,
                minStock: 10,
            });

            const res = await InventoryService.getLowStock();
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);

            const match = res.data!.find(i => i.productId === product.id);
            expect(match).toBeDefined();
            expect(match!.quantity).toBe(2);
            expect(match!.minStock).toBe(10);
        });

        it('Condition 2: identifies exact boundary threshold (quantity === minStock)', async () => {
            const { product } = await createProductWithInventory({
                name: 'Exact Threshold Qty 7 Min 7',
                quantity: 7,
                minStock: 7,
            });

            const res = await InventoryService.getLowStock();
            expect(res.success).toBe(true);

            const match = res.data!.find(i => i.productId === product.id);
            expect(match).toBeDefined();
            expect(match!.quantity).toBe(7);
            expect(match!.minStock).toBe(7);
        });

        it('Condition 3: excludes products with sufficient stock (quantity > minStock)', async () => {
            const { product } = await createProductWithInventory({
                name: 'Sufficient Stock Qty 15 Min 10',
                quantity: 15,
                minStock: 10,
            });

            const res = await InventoryService.getLowStock();
            expect(res.success).toBe(true);

            const match = res.data!.find(i => i.productId === product.id);
            expect(match).toBeUndefined();
        });

        it('Condition 4: identifies out of stock items (quantity === 0)', async () => {
            const { product } = await createProductWithInventory({
                name: 'Zero Stock Out of Stock',
                quantity: 0,
                minStock: 5,
            });

            const res = await InventoryService.getLowStock();
            expect(res.success).toBe(true);

            const match = res.data!.find(i => i.productId === product.id);
            expect(match).toBeDefined();
            expect(match!.quantity).toBe(0);
        });

        it('Condition 5: identifies oversold / negative stock items (quantity < 0)', async () => {
            const { product } = await createProductWithInventory({
                name: 'Negative Oversold Item',
                quantity: -3,
                minStock: 10,
            });

            const res = await InventoryService.getLowStock();
            expect(res.success).toBe(true);

            const match = res.data!.find(i => i.productId === product.id);
            expect(match).toBeDefined();
            expect(match!.quantity).toBe(-3);
        });

        it('Condition 6: handles zero minStock boundary (minStock === 0)', async () => {
            // qty = 0, minStock = 0 => 0 <= 0 => should be included
            const { product: prodZero } = await createProductWithInventory({
                name: 'Zero MinStock with 0 Qty',
                quantity: 0,
                minStock: 0,
            });

            // qty = 1, minStock = 0 => 1 <= 0 is false => should NOT be included
            const { product: prodOne } = await createProductWithInventory({
                name: 'Zero MinStock with 1 Qty',
                quantity: 1,
                minStock: 0,
            });

            const res = await InventoryService.getLowStock();
            expect(res.success).toBe(true);

            const matchZero = res.data!.find(i => i.productId === prodZero.id);
            expect(matchZero).toBeDefined();

            const matchOne = res.data!.find(i => i.productId === prodOne.id);
            expect(matchOne).toBeUndefined();
        });

        it('Condition 7: excludes soft-deleted products even if low stock', async () => {
            const { product } = await createProductWithInventory({
                name: 'Soft Deleted Product Low Stock',
                quantity: 1,
                minStock: 10,
                productDeletedAt: new Date(),
            });

            const res = await InventoryService.getLowStock();
            expect(res.success).toBe(true);

            const match = res.data!.find(i => i.productId === product.id);
            expect(match).toBeUndefined();
        });

        it('Condition 8: excludes soft-deleted inventory even if low stock', async () => {
            const { product } = await createProductWithInventory({
                name: 'Soft Deleted Inventory Record',
                quantity: 1,
                minStock: 10,
                inventoryDeletedAt: new Date(),
            });

            const res = await InventoryService.getLowStock();
            expect(res.success).toBe(true);

            const match = res.data!.find(i => i.productId === product.id);
            expect(match).toBeUndefined();
        });

        it('Condition 9: excludes inactive products even if low stock', async () => {
            const { product } = await createProductWithInventory({
                name: 'Inactive Product Low Stock',
                quantity: 1,
                minStock: 10,
                isActive: false,
            });

            const res = await InventoryService.getLowStock();
            expect(res.success).toBe(true);

            const match = res.data!.find(i => i.productId === product.id);
            expect(match).toBeUndefined();
        });

        it('Condition 10: properly preserves and maps inventory batches', async () => {
            const expiry = new Date('2028-01-01T00:00:00Z');
            const { product } = await createProductWithInventory({
                name: 'Product With Batches',
                quantity: 4,
                minStock: 20,
                batches: [
                    { batchNo: 'BATCH-A-01', quantity: 2, status: 'GOOD', expiryDate: expiry },
                    { batchNo: 'BATCH-B-02', quantity: 2, status: 'EXPIRING_SOON', expiryDate: expiry },
                ],
            });

            const res = await InventoryService.getLowStock();
            expect(res.success).toBe(true);

            const match = res.data!.find(i => i.productId === product.id);
            expect(match).toBeDefined();
            expect(Array.isArray(match!.batches)).toBe(true);
            expect(match!.batches!.length).toBe(2);

            const b1 = match!.batches!.find(b => b.batchNo === 'BATCH-A-01');
            expect(b1).toBeDefined();
            expect(b1!.quantity).toBe(2);
            expect(b1!.status).toBe('GOOD');
            expect(typeof b1!.receivedAt).toBe('string');
            expect(typeof b1!.createdAt).toBe('string');
        });

        it('Condition 11: verifies contract format and ISO date serialization', async () => {
            const { product } = await createProductWithInventory({
                name: 'Contract Verification Product',
                quantity: 3,
                minStock: 10,
            });

            const res = await InventoryService.getLowStock();
            expect(res.success).toBe(true);

            const match = res.data!.find(i => i.productId === product.id);
            expect(match).toBeDefined();
            expect(typeof match!.id).toBe('string');
            expect(typeof match!.productId).toBe('string');
            expect(typeof match!.quantity).toBe('number');
            expect(typeof match!.minStock).toBe('number');
            expect(typeof match!.createdAt).toBe('string');
            expect(typeof match!.updatedAt).toBe('string');

            // Product relation check
            expect(match!.product).toBeDefined();
            expect(typeof match!.product!.id).toBe('string');
            expect(typeof match!.product!.name).toBe('string');
            expect(typeof match!.product!.sku).toBe('string');
            expect(typeof match!.product!.price).toBe('number');
            expect(typeof match!.product!.cost).toBe('number');
            expect(typeof match!.product!.createdAt).toBe('string');
            expect(typeof match!.product!.updatedAt).toBe('string');
        });

        it('Condition 12: results are sorted in ascending order of quantity', async () => {
            const res = await InventoryService.getLowStock();
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);

            if (res.data!.length > 1) {
                for (let i = 0; i < res.data!.length - 1; i++) {
                    const currentQty = res.data![i].quantity;
                    const nextQty = res.data![i + 1].quantity;
                    expect(currentQty <= nextQty).toBe(true);
                }
            }
        });
    });
}
