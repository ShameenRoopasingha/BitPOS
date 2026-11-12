// Tier 2 Boundary & Corner Cases: Returns
import { describe, it, expect, beforeAll, afterAll } from '../runner';
import { prisma, trackEntity, generateSku, ensureAuthenticatedUser, cleanupTrackedEntities } from '../harness';
import { ReturnService } from '../../../src/main/services/return.service';
import { SaleService } from '../../../src/main/services/sale.service';
import { ProductService } from '../../../src/main/services/product.service';
import { CategoryService } from '../../../src/main/services/category.service';

export function registerReturnBoundaryTests(): void {
    describe('Tier 2: Boundary & Corner Cases - Returns', () => {
        let testCategoryId: string;
        let testProductId: string;
        let testSaleId: string;

        beforeAll(async () => {
            await ensureAuthenticatedUser();

            const catRes = await CategoryService.create({ name: `RetBoundCat_${Date.now()}` });
            if (catRes.success && catRes.data) {
                testCategoryId = catRes.data.id;
                trackEntity('category', testCategoryId);
            }

            const prodRes = await ProductService.create({
                sku: generateSku('RET-BOUND'),
                name: 'Boundary Return Item',
                price: 40.00,
                cost: 20.00,
                categoryId: testCategoryId,
                initialStock: 50,
            });
            if (prodRes.success && prodRes.data) {
                testProductId = prodRes.data.id;
                trackEntity('product', testProductId);
            }

            const saleRes = await SaleService.create({
                items: [{ productId: testProductId, quantity: 15, price: 40.00 }],
                tax: 0.05,
                paymentType: 'CASH',
            });
            if (saleRes.success && saleRes.data) {
                testSaleId = saleRes.data.id;
                trackEntity('sale', testSaleId);
            }
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-R-B1: Should return empty list when querying returns for non-existent sale ID', async () => {
            const res = await ReturnService.getBySaleId('00000000-0000-0000-0000-000000000000');
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);
            expect(res.data?.length).toBe(0);
        });

        it('TC-R-B2: Should calculate refund amount with zero tax accurately', async () => {
            const res = await ReturnService.create({
                saleId: testSaleId,
                reason: 'Normal return',
                items: [{ productId: testProductId, quantity: 2, price: 40.00 }],
                tax: 0,
            });

            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('return', res.data.id);
                expect(res.data.subtotal).toBe(80.00);
                expect(res.data.tax).toBe(0.00);
                expect(res.data.total).toBe(80.00);
            }
        });

        it('TC-R-B3: Should detect uppercase defective keywords and quarantine stock', async () => {
            const res = await ReturnService.create({
                saleId: testSaleId,
                reason: 'DEFECTIVE', // Uppercase matches after .toLowerCase()
                items: [{ productId: testProductId, quantity: 1, price: 40.00 }],
                tax: 0,
            });

            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('return', res.data.id);
                expect(res.data.items[0].reviewStatus).toBe('PENDING');
            }
        });

        it('TC-R-B4: Should detect uppercase damaged keyword and mark item reviewStatus as PENDING', async () => {
            const res = await ReturnService.create({
                saleId: testSaleId,
                reason: 'DAMAGED',
                items: [{ productId: testProductId, quantity: 1, price: 40.00 }],
                tax: 0,
            });

            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('return', res.data.id);
                expect(res.data.items[0].reviewStatus).toBe('PENDING');
            }
        });

        it('TC-R-B5: Should support multiple sequential partial returns on the same sale', async () => {
            const res1 = await ReturnService.create({
                saleId: testSaleId,
                reason: 'Partial return batch 1',
                items: [{ productId: testProductId, quantity: 1, price: 40.00 }],
                tax: 0,
            });
            expect(res1.success).toBe(true);
            if (res1.data) trackEntity('return', res1.data.id);

            const res2 = await ReturnService.create({
                saleId: testSaleId,
                reason: 'Partial return batch 2',
                items: [{ productId: testProductId, quantity: 1, price: 40.00 }],
                tax: 0,
            });
            expect(res2.success).toBe(true);
            if (res2.data) trackEntity('return', res2.data.id);

            // Both returns must be linked to testSaleId
            const sale = await prisma.sale.findUnique({
                where: { id: testSaleId },
                include: { returns: true },
            });
            expect(sale?.returns.length).toBeGreaterThanOrEqual(2);
        });

        it('TC-R-B6: Should reject return with non-existent product ID', async () => {
            const res = await ReturnService.create({
                saleId: testSaleId,
                reason: 'Ghost item',
                items: [{ productId: '00000000-0000-0000-0000-000000000000', quantity: 1, price: 40.00 }],
                tax: 0,
            });

            expect(res.success).toBe(false);
            expect(res.error).toBeDefined();
        });
    });
}
