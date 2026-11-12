// Tier 1 Feature Coverage: Inventory & Batches
import { describe, it, expect, beforeAll, afterAll } from '../runner';
import { prisma, trackEntity, generateSku, cleanupTrackedEntities } from '../harness';
import { InventoryService } from '../../../src/main/services/inventory.service';
import { ProductService } from '../../../src/main/services/product.service';
import { CategoryService } from '../../../src/main/services/category.service';

export function registerInventoryFeatureTests(): void {
    describe('Tier 1: Feature Coverage - Inventory', () => {
        let testCategoryId: string;
        let testProductId: string;
        const testSku = generateSku('INV-T1');

        beforeAll(async () => {
            const catRes = await CategoryService.create({ name: `InvCat_${Date.now()}` });
            if (catRes.success && catRes.data) {
                testCategoryId = catRes.data.id;
                trackEntity('category', testCategoryId);
            }

            const prodRes = await ProductService.create({
                sku: testSku,
                name: 'Inventory Test Widget',
                price: 25.00,
                cost: 15.00,
                categoryId: testCategoryId,
                initialStock: 20,
                minStock: 10,
            });

            if (prodRes.success && prodRes.data) {
                testProductId = prodRes.data.id;
                trackEntity('product', testProductId);
            }
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-I1: Should retrieve current stock level for product', async () => {
            const res = await InventoryService.getStock(testProductId);
            expect(res.success).toBe(true);
            expect(res.data).toBeDefined();
            expect(res.data?.productId).toBe(testProductId);
            expect(res.data?.quantity).toBe(20);
            expect(res.data?.minStock).toBe(10);
        });

        let testBatchNo = `BATCH-${Date.now().toString().slice(-5)}`;

        it('TC-I2: Should update stock quantity with batch and recalculate total', async () => {
            const res = await InventoryService.updateStock(testProductId, 15, {
                batchNo: `BATCH-INIT-${Date.now().toString().slice(-4)}`,
                status: 'GOOD',
            });
            expect(res.success).toBe(true);
            expect(res.data?.quantity).toBe(15);

            // Verify in DB
            const inv = await prisma.inventory.findUnique({ where: { productId: testProductId } });
            expect(inv?.quantity).toBe(15);
        });

        it('TC-I3: Should add inventory with a specific batch and track batch details', async () => {
            const futureExpiry = new Date();
            futureExpiry.setDate(futureExpiry.getDate() + 45);

            const res = await InventoryService.updateStock(testProductId, 10, {
                batchNo: testBatchNo,
                expiryDate: futureExpiry.toISOString(),
                status: 'GOOD',
            });

            expect(res.success).toBe(true);
            expect(res.data?.batches).toBeDefined();

            const createdBatch = res.data?.batches?.find(b => b.batchNo === testBatchNo);
            expect(createdBatch).toBeDefined();
            expect(createdBatch?.quantity).toBe(10);
            expect(createdBatch?.status).toBe('GOOD');
        });

        it('TC-I4: Should retrieve expiring batches within given horizon', async () => {
            const res = await InventoryService.getExpiring(60);
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);

            // Should contain the batch created in TC-I3
            const found = res.data?.some(b => b.batchNo === testBatchNo);
            expect(found).toBe(true);
        });

        it('TC-I5: Should retrieve defective batches when defective stock is recorded', async () => {
            // Add a defective batch
            const defectiveBatchNo = `DEF-${Date.now().toString().slice(-5)}`;
            await InventoryService.updateStock(testProductId, 5, {
                batchNo: defectiveBatchNo,
                status: 'DEFECTIVE',
            });

            const res = await InventoryService.getDefective();
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);

            const foundDefective = res.data?.some(b => b.batchNo === defectiveBatchNo);
            expect(foundDefective).toBe(true);
        });

        it('TC-I6: Should list all inventories with full product and category details', async () => {
            const res = await InventoryService.getAllWithDetails();
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);

            const item = res.data?.find(inv => inv.productId === testProductId);
            expect(item).toBeDefined();
            expect(item?.product?.name).toBe('Inventory Test Widget');
        });
    });
}
