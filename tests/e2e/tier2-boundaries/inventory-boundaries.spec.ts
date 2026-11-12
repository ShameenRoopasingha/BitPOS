// Tier 2 Boundary & Corner Cases: Inventory
import { describe, it, expect, beforeAll, afterAll } from '../runner';
import { prisma, trackEntity, generateSku, cleanupTrackedEntities } from '../harness';
import { InventoryService } from '../../../src/main/services/inventory.service';
import { ProductService } from '../../../src/main/services/product.service';
import { CategoryService } from '../../../src/main/services/category.service';

export function registerInventoryBoundaryTests(): void {
    describe('Tier 2: Boundary & Corner Cases - Inventory', () => {
        let testCategoryId: string;
        let testProductId: string;

        beforeAll(async () => {
            const catRes = await CategoryService.create({ name: `InvBoundCat_${Date.now()}` });
            if (catRes.success && catRes.data) {
                testCategoryId = catRes.data.id;
                trackEntity('category', testCategoryId);
            }

            const prodRes = await ProductService.create({
                sku: generateSku('INV-BOUND'),
                name: 'Boundary Stock Product',
                price: 10.00,
                cost: 5.00,
                categoryId: testCategoryId,
                initialStock: 10,
                minStock: 5,
            });
            if (prodRes.success && prodRes.data) {
                testProductId = prodRes.data.id;
                trackEntity('product', testProductId);
            }
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-I-B1: Should return error when querying stock for non-existent product ID', async () => {
            const res = await InventoryService.getStock('00000000-0000-0000-0000-000000000000');
            expect(res.success).toBe(false);
            expect(res.error).toBe('Inventory not found');
        });

        it('TC-I-B2: Should handle reduction to exactly zero stock without crashing', async () => {
            // Initial is 10, reduce by -10 -> 0
            const res = await InventoryService.updateStock(testProductId, -10);
            expect(res.success).toBe(true);
            expect(res.data?.quantity).toBe(0);

            const inv = await prisma.inventory.findUnique({ where: { productId: testProductId } });
            expect(inv?.quantity).toBe(0);
        });

        it('TC-I-B3: Should allow adjustment to stock ledger', async () => {
            const batchNo = `BATCH-ADJ-${Date.now().toString().slice(-4)}`;
            const res = await InventoryService.updateStock(testProductId, 15, {
                batchNo,
                status: 'GOOD',
            });
            expect(res.success).toBe(true);
            expect(res.data?.quantity).toBe(15);
        });

        it('TC-I-B4: Should handle query for expiring batches with 0 days horizon', async () => {
            const res = await InventoryService.getExpiring(0);
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);
        });

        it('TC-I-B5: Should support batch with minimum positive quantity of 1', async () => {
            const batchNo = `BATCH-MIN-${Date.now().toString().slice(-4)}`;
            const res = await InventoryService.updateStock(testProductId, 1, {
                batchNo,
                status: 'GOOD',
            });

            expect(res.success).toBe(true);
            const batch = res.data?.batches?.find(b => b.batchNo === batchNo);
            expect(batch).toBeDefined();
            expect(batch?.quantity).toBe(1);
        });

        it('TC-I-B6: Should isolate defective query strictly to DEFECTIVE status batches', async () => {
            const goodBatch = `BATCH-GOOD-${Date.now()}`;
            await InventoryService.updateStock(testProductId, 5, { batchNo: goodBatch, status: 'GOOD' });

            const defRes = await InventoryService.getDefective();
            expect(defRes.success).toBe(true);
            // Must not contain good batch
            const foundGood = defRes.data?.some(b => b.batchNo === goodBatch);
            expect(foundGood).toBe(false);
        });
    });
}
