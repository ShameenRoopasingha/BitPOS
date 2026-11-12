// Tier 2 Boundary & Corner Cases: Sales
import { describe, it, expect, beforeAll, afterAll } from '../runner';
import { prisma, trackEntity, generateSku, ensureAuthenticatedUser, cleanupTrackedEntities } from '../harness';
import { SaleService } from '../../../src/main/services/sale.service';
import { ProductService } from '../../../src/main/services/product.service';
import { CategoryService } from '../../../src/main/services/category.service';

export function registerSaleBoundaryTests(): void {
    describe('Tier 2: Boundary & Corner Cases - Sales', () => {
        let testCategoryId: string;
        let testProductId: string;

        beforeAll(async () => {
            await ensureAuthenticatedUser();

            const catRes = await CategoryService.create({ name: `SaleBoundCat_${Date.now()}` });
            if (catRes.success && catRes.data) {
                testCategoryId = catRes.data.id;
                trackEntity('category', testCategoryId);
            }

            const prodRes = await ProductService.create({
                sku: generateSku('SALE-BOUND'),
                name: 'Boundary Sale Product',
                price: 50.00,
                cost: 25.00,
                categoryId: testCategoryId,
                initialStock: 100,
            });
            if (prodRes.success && prodRes.data) {
                testProductId = prodRes.data.id;
                trackEntity('product', testProductId);
            }
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-S-B1: Should return error when querying non-existent sale ID', async () => {
            const res = await SaleService.getById('00000000-0000-0000-0000-000000000000');
            expect(res.success).toBe(false);
            expect(res.error).toBe('Sale not found');
        });

        it('TC-S-B2: Should calculate exact total when tax rate is zero', async () => {
            const res = await SaleService.create({
                items: [{ productId: testProductId, quantity: 2, price: 50.00, discount: 0 }],
                tax: 0,
                discount: 10.00,
                paymentType: 'CASH',
            });

            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('sale', res.data.id);
                expect(res.data.subtotal).toBe(100.00);
                expect(res.data.tax).toBe(0.00);
                expect(res.data.discount).toBe(10.00);
                expect(res.data.total).toBe(90.00);
            }
        });

        it('TC-S-B3: Should handle 100% full-value discount without producing negative totals', async () => {
            const res = await SaleService.create({
                items: [{ productId: testProductId, quantity: 1, price: 50.00 }],
                tax: 0,
                discount: 50.00, // full discount
                paymentType: 'CASH',
            });

            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('sale', res.data.id);
                expect(res.data.subtotal).toBe(50.00);
                expect(res.data.discount).toBe(50.00);
                expect(res.data.total).toBe(0.00);
            }
        });

        it('TC-S-B4: Should handle non-existent product ID in sale items gracefully', async () => {
            const res = await SaleService.create({
                items: [{ productId: '00000000-0000-0000-0000-000000000000', quantity: 1, price: 20.00 }],
                tax: 0,
                paymentType: 'CASH',
            });

            expect(res.success).toBe(false);
            expect(res.error).toBeDefined();
        });

        it('TC-S-B5: Should handle non-existent customer ID in sale creation gracefully', async () => {
            const res = await SaleService.create({
                customerId: '00000000-0000-0000-0000-000000000000',
                items: [{ productId: testProductId, quantity: 1, price: 50.00 }],
                tax: 0,
                paymentType: 'CASH',
            });

            expect(res.success).toBe(false);
            expect(res.error).toBeDefined();
        });

        it('TC-S-B6: Should support item-level discount equaling item unit price (free promo item)', async () => {
            const res = await SaleService.create({
                items: [
                    { productId: testProductId, quantity: 1, price: 50.00, discount: 50.00 },
                ],
                tax: 0,
                paymentType: 'CASH',
            });

            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('sale', res.data.id);
                expect(res.data.subtotal).toBe(0.00);
                expect(res.data.total).toBe(0.00);
            }
        });
    });
}
