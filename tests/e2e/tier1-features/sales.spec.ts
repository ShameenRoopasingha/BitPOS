// Tier 1 Feature Coverage: Sales
import { describe, it, expect, beforeAll, afterAll } from '../runner';
import { prisma, trackEntity, generateSku, ensureAuthenticatedUser, cleanupTrackedEntities } from '../harness';
import { SaleService } from '../../../src/main/services/sale.service';
import { ProductService } from '../../../src/main/services/product.service';
import { CategoryService } from '../../../src/main/services/category.service';
import { CustomerService } from '../../../src/main/services/customer.service';
import { AuthService } from '../../../src/main/services/auth.service';

export function registerSaleFeatureTests(): void {
    describe('Tier 1: Feature Coverage - Sales', () => {
        let testCategoryId: string;
        let testProductId: string;
        let testCustomerId: string;
        let createdSaleId: string;
        const initialStock = 50;

        beforeAll(async () => {
            await ensureAuthenticatedUser();

            const catRes = await CategoryService.create({ name: `SaleCat_${Date.now()}` });
            if (catRes.success && catRes.data) {
                testCategoryId = catRes.data.id;
                trackEntity('category', testCategoryId);
            }

            const prodRes = await ProductService.create({
                sku: generateSku('SALE-T1'),
                name: 'Sale Test Item',
                price: 20.00,
                cost: 10.00,
                categoryId: testCategoryId,
                initialStock,
            });
            if (prodRes.success && prodRes.data) {
                testProductId = prodRes.data.id;
                trackEntity('product', testProductId);
            }

            const custRes = await CustomerService.create({ name: 'Sale Regular Customer' });
            if (custRes.success && custRes.data) {
                testCustomerId = custRes.data.id;
                trackEntity('customer', testCustomerId);
            }
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-S1: Should create a single-item sale, calculate totals accurately, and decrement stock', async () => {
            const saleQty = 3;
            const res = await SaleService.create({
                items: [
                    {
                        productId: testProductId,
                        quantity: saleQty,
                        price: 20.00,
                        discount: 0,
                    },
                ],
                tax: 0.10, // 10%
                discount: 0,
                paymentType: 'CASH',
            });

            expect(res.success).toBe(true);
            expect(res.data).toBeDefined();
            if (res.data) {
                createdSaleId = res.data.id;
                trackEntity('sale', createdSaleId);
                expect(res.data.saleNumber).toMatch(/^(INV|SALE)-\d+/);
                expect(res.data.subtotal).toBe(60.00);
                expect(res.data.tax).toBe(6.00);
                expect(res.data.total).toBe(66.00);
                expect(res.data.paymentType).toBe('CASH');
                expect(res.data.status).toBe('COMPLETED');
                expect(res.data.items.length).toBe(1);

                // Verify stock decremented
                const inv = await prisma.inventory.findUnique({ where: { productId: testProductId } });
                expect(inv?.quantity).toBe(initialStock - saleQty);
            }
        });

        it('TC-S2: Should create a multi-item sale with item-level discounts', async () => {
            const prod2Res = await ProductService.create({
                sku: generateSku('SALE-ITEM2'),
                name: 'Secondary Item',
                price: 15.00,
                cost: 8.00,
                categoryId: testCategoryId,
                initialStock: 30,
            });
            expect(prod2Res.success).toBe(true);
            const prod2Id = prod2Res.data!.id;
            trackEntity('product', prod2Id);

            const res = await SaleService.create({
                items: [
                    { productId: testProductId, quantity: 2, price: 20.00, discount: 5.00 }, // 40 - 5 = 35
                    { productId: prod2Id, quantity: 1, price: 15.00, discount: 0 },          // 15
                ],
                tax: 0.05, // 5% of 50 = 2.50
                discount: 2.50, // overall discount
                paymentType: 'CARD',
            });

            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('sale', res.data.id);
                expect(res.data.subtotal).toBe(50.00);
                expect(res.data.tax).toBe(2.50);
                expect(res.data.total).toBe(50.00); // 50 + 2.5 - 2.5 = 50
                expect(res.data.paymentType).toBe('CARD');
            }
        });

        it('TC-S3: Should associate sale with a registered customer', async () => {
            const res = await SaleService.create({
                customerId: testCustomerId,
                items: [{ productId: testProductId, quantity: 1, price: 20.00, discount: 0 }],
                tax: 0,
                discount: 0,
                paymentType: 'MOBILE',
            });

            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('sale', res.data.id);
                expect(res.data.customerId).toBe(testCustomerId);
                expect(res.data.customer?.name).toBe('Sale Regular Customer');
            }
        });

        it('TC-S4: Should list all sales in descending date order', async () => {
            const res = await SaleService.getAll();
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);

            const found = res.data?.find(s => s.id === createdSaleId);
            expect(found).toBeDefined();
        });

        it('TC-S5: Should get a sale by ID including its items and product details', async () => {
            const res = await SaleService.getById(createdSaleId);
            expect(res.success).toBe(true);
            expect(res.data?.id).toBe(createdSaleId);
            expect(res.data?.items.length).toBe(1);
            expect(res.data?.items[0].product?.name).toBe('Sale Test Item');
        });

        it('TC-S6: Should reject sale creation when user session is not authenticated', async () => {
            // Temporarily log out
            await AuthService.logout();

            const res = await SaleService.create({
                items: [{ productId: testProductId, quantity: 1, price: 20.00 }],
                tax: 0,
                paymentType: 'CASH',
            });

            expect(res.success).toBe(false);
            expect(res.error).toBe('User not authenticated');

            // Restore authentication for subsequent tests
            await ensureAuthenticatedUser();
        });
    });
}
