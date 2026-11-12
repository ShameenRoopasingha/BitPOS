// Tier 1 Feature Coverage: Returns
import { describe, it, expect, beforeAll, afterAll } from '../runner';
import { prisma, trackEntity, generateSku, ensureAuthenticatedUser, cleanupTrackedEntities } from '../harness';
import { ReturnService } from '../../../src/main/services/return.service';
import { SaleService } from '../../../src/main/services/sale.service';
import { ProductService } from '../../../src/main/services/product.service';
import { CategoryService } from '../../../src/main/services/category.service';
import { AuthService } from '../../../src/main/services/auth.service';

export function registerReturnFeatureTests(): void {
    describe('Tier 1: Feature Coverage - Returns', () => {
        let testCategoryId: string;
        let testProductId: string;
        let testSaleId: string;
        let createdReturnId: string;
        const initialStock = 40;

        beforeAll(async () => {
            await ensureAuthenticatedUser();

            const catRes = await CategoryService.create({ name: `ReturnCat_${Date.now()}` });
            if (catRes.success && catRes.data) {
                testCategoryId = catRes.data.id;
                trackEntity('category', testCategoryId);
            }

            const prodRes = await ProductService.create({
                sku: generateSku('RET-T1'),
                name: 'Return Test Item',
                price: 30.00,
                cost: 15.00,
                categoryId: testCategoryId,
                initialStock,
            });
            if (prodRes.success && prodRes.data) {
                testProductId = prodRes.data.id;
                trackEntity('product', testProductId);
            }

            // Create initial sale of 10 items
            const saleRes = await SaleService.create({
                items: [{ productId: testProductId, quantity: 10, price: 30.00, discount: 0 }],
                tax: 0.10,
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

        it('TC-R1: Should create a standard return, calculate refund amounts, and restock non-defective items', async () => {
            const stockBefore = (await prisma.inventory.findUnique({ where: { productId: testProductId } }))!.quantity;
            const returnQty = 3;

            const res = await ReturnService.create({
                saleId: testSaleId,
                reason: 'Customer changed mind',
                items: [{ productId: testProductId, quantity: returnQty, price: 30.00 }],
                tax: 0.10,
            });

            expect(res.success).toBe(true);
            expect(res.data).toBeDefined();
            if (res.data) {
                createdReturnId = res.data.id;
                trackEntity('return', createdReturnId);
                expect(res.data.returnNumber).toMatch(/^RET-\d+/);
                expect(res.data.subtotal).toBe(90.00); // 3 * 30
                expect(res.data.tax).toBe(9.00);
                expect(res.data.total).toBe(99.00);
                expect(res.data.status).toBe('COMPLETED');
                expect(res.data.items[0].reviewStatus).toBe('NOT_APPLICABLE');

                // Verify inventory was restored
                const stockAfter = (await prisma.inventory.findUnique({ where: { productId: testProductId } }))!.quantity;
                expect(stockAfter).toBe(stockBefore + returnQty);
            }
        });

        it('TC-R2: Should update the original sale status to PARTIALLY_RETURNED', async () => {
            const sale = await prisma.sale.findUnique({ where: { id: testSaleId } });
            expect(sale?.status).toBe('PARTIALLY_RETURNED');
        });

        it('TC-R3: Should flag defective return items for review and quarantine stock without immediate restock', async () => {
            const stockBefore = (await prisma.inventory.findUnique({ where: { productId: testProductId } }))!.quantity;
            const defectiveQty = 2;

            const res = await ReturnService.create({
                saleId: testSaleId,
                reason: 'defective',
                items: [{ productId: testProductId, quantity: defectiveQty, price: 30.00 }],
                tax: 0.10,
            });

            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('return', res.data.id);
                // Review status should be PENDING
                expect(res.data.items[0].reviewStatus).toBe('PENDING');

                // Inventory should NOT have increased
                const stockAfter = (await prisma.inventory.findUnique({ where: { productId: testProductId } }))!.quantity;
                expect(stockAfter).toBe(stockBefore);
            }
        });

        it('TC-R4: Should list all returns in the system', async () => {
            const res = await ReturnService.getAll();
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);

            const found = res.data?.find(r => r.id === createdReturnId);
            expect(found).toBeDefined();
        });

        it('TC-R5: Should get return details by sale ID with items and sale reference', async () => {
            const res = await ReturnService.getBySaleId(testSaleId);
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);
            const found = res.data?.find(r => r.id === createdReturnId);
            expect(found).toBeDefined();
            expect(found?.items.length).toBe(1);
        });

        it('TC-R6: Should reject return when referenced sale does not exist', async () => {
            const res = await ReturnService.create({
                saleId: '00000000-0000-0000-0000-000000000000',
                reason: 'Invalid sale return test',
                items: [{ productId: testProductId, quantity: 1, price: 30.00 }],
                tax: 0,
            });

            expect(res.success).toBe(false);
            expect(res.error).toBe('Sale not found');
        });

        it('TC-R7: Should reject return creation when user is unauthenticated', async () => {
            await AuthService.logout();

            const res = await ReturnService.create({
                saleId: testSaleId,
                items: [{ productId: testProductId, quantity: 1, price: 30.00 }],
                tax: 0,
            });

            expect(res.success).toBe(false);
            expect(res.error).toBe('User not authenticated');

            await ensureAuthenticatedUser();
        });
    });
}
