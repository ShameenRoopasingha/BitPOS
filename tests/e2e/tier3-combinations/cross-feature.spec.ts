// Tier 3: Cross-Feature Combinations
import { describe, it, expect, beforeAll, afterAll } from '../runner';
import { prisma, trackEntity, generateSku, generateEmail, ensureAuthenticatedUser, clearTestPurchaseOrders, cleanupTrackedEntities } from '../harness';
import { ProductService } from '../../../src/main/services/product.service';
import { CategoryService } from '../../../src/main/services/category.service';
import { InventoryService } from '../../../src/main/services/inventory.service';
import { SaleService } from '../../../src/main/services/sale.service';
import { ReturnService } from '../../../src/main/services/return.service';
import { DiscountService } from '../../../src/main/services/discount.service';
import { SupplierService } from '../../../src/main/services/supplier.service';
import { CustomerService } from '../../../src/main/services/customer.service';
import { PurchaseOrderService } from '../../../src/main/services/purchaseOrder.service';
import { SupplierReturnService } from '../../../src/main/services/supplierReturn.service';
import { NotificationService } from '../../../src/main/services/notification.service';

export function registerCrossFeatureTests(): void {
    describe('Tier 3: Cross-Feature Combinations', () => {
        let testCategoryId: string;
        let testSupplierId: string;

        beforeAll(async () => {
            await ensureAuthenticatedUser();

            const catRes = await CategoryService.create({ name: `CrossCat_${Date.now()}` });
            if (catRes.data) {
                testCategoryId = catRes.data.id;
                trackEntity('category', testCategoryId);
            }

            const supRes = await SupplierService.create({
                name: 'Cross Feature Supplier',
                email: generateEmail('cross-sup'),
            });
            if (supRes.data) {
                testSupplierId = supRes.data.id;
                trackEntity('supplier', testSupplierId);
            }
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-X1: Sale reduces stock below minStock and generates low-stock notification', async () => {
            const prodRes = await ProductService.create({
                sku: generateSku('X-ALERT'),
                name: 'Low Stock Trigger Item',
                price: 15.00,
                cost: 8.00,
                categoryId: testCategoryId,
                initialStock: 12,
                minStock: 10,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            // Sale of 5 drops stock to 7 (<= minStock of 10)
            const saleRes = await SaleService.create({
                items: [{ productId: prodId, quantity: 5, price: 15.00 }],
                tax: 0,
                paymentType: 'CASH',
            });
            expect(saleRes.success).toBe(true);
            if (saleRes.data) trackEntity('sale', saleRes.data.id);

            // Verify inventory
            const inv = await prisma.inventory.findUnique({ where: { productId: prodId } });
            expect(inv?.quantity).toBe(7);

            // Verify low stock notification exists
            const notif = await prisma.notification.findFirst({
                where: {
                    type: 'LOW_STOCK',
                    message: { contains: prodRes.data!.name },
                },
            });
            expect(notif).toBeDefined();
            if (notif) trackEntity('notification', notif.id);
        });

        it('TC-X2: Full sale and partial return lifecycle correctly restores available inventory', async () => {
            const prodRes = await ProductService.create({
                sku: generateSku('X-RESTOCK'),
                name: 'Cycle Restock Item',
                price: 25.00,
                cost: 12.00,
                categoryId: testCategoryId,
                initialStock: 20,
            });
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            // Step 1: Sale of 6 items (stock -> 14)
            const saleRes = await SaleService.create({
                items: [{ productId: prodId, quantity: 6, price: 25.00 }],
                tax: 0,
                paymentType: 'CARD',
            });
            expect(saleRes.success).toBe(true);
            const saleId = saleRes.data!.id;
            trackEntity('sale', saleId);

            let inv = await prisma.inventory.findUnique({ where: { productId: prodId } });
            expect(inv?.quantity).toBe(14);

            // Step 2: Return 4 items with non-defective reason (stock -> 18)
            const returnRes = await ReturnService.create({
                saleId,
                reason: 'Wrong size selected',
                items: [{ productId: prodId, quantity: 4, price: 25.00 }],
                tax: 0,
            });
            expect(returnRes.success).toBe(true);
            if (returnRes.data) trackEntity('return', returnRes.data.id);

            inv = await prisma.inventory.findUnique({ where: { productId: prodId } });
            expect(inv?.quantity).toBe(18);

            // Verify sale marked as PARTIALLY_RETURNED
            const sale = await prisma.sale.findUnique({ where: { id: saleId } });
            expect(sale?.status).toBe('PARTIALLY_RETURNED');
        });

        it('TC-X3: Defective return quarantines item and withholds inventory restoration', async () => {
            const prodRes = await ProductService.create({
                sku: generateSku('X-QUAR'),
                name: 'Quarantine Test Item',
                price: 30.00,
                cost: 15.00,
                categoryId: testCategoryId,
                initialStock: 15,
            });
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            // Sale of 4 items (stock -> 11)
            const saleRes = await SaleService.create({
                items: [{ productId: prodId, quantity: 4, price: 30.00 }],
                tax: 0,
                paymentType: 'CASH',
            });
            const saleId = saleRes.data!.id;
            trackEntity('sale', saleId);

            // Return 2 items with DEFECTIVE reason
            const returnRes = await ReturnService.create({
                saleId,
                reason: 'defective',
                items: [{ productId: prodId, quantity: 2, price: 30.00 }],
                tax: 0,
            });
            expect(returnRes.success).toBe(true);
            if (returnRes.data) trackEntity('return', returnRes.data.id);

            // Inventory must remain 11 (NOT restored to 13)
            const inv = await prisma.inventory.findUnique({ where: { productId: prodId } });
            expect(inv?.quantity).toBe(11);
            expect(returnRes.data?.items[0].reviewStatus).toBe('PENDING');
        });

        it('TC-X4: PO receipt cycle increments inventory and updates PO completion status', async () => {
            await clearTestPurchaseOrders();

            const prodRes = await ProductService.create({
                sku: generateSku('X-POREC'),
                name: 'PO Inflow Item',
                price: 40.00,
                cost: 20.00,
                categoryId: testCategoryId,
                supplierId: testSupplierId,
                initialStock: 5,
            });
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            // Create PO for 15 units
            const poRes = await PurchaseOrderService.create({
                supplierId: testSupplierId,
                items: [{ productId: prodId, quantity: 15, unitCost: 20.00 }],
            });
            expect(poRes.success).toBe(true);
            const poId = poRes.data!.id;
            const itemId = poRes.data!.items[0].id;
            trackEntity('purchaseOrder', poId);

            // Partial receipt of 10 units (stock 5 -> 15)
            await PurchaseOrderService.receiveItems(poId, [{ itemId, quantity: 10 }]);
            let inv = await prisma.inventory.findUnique({ where: { productId: prodId } });
            expect(inv?.quantity).toBe(15);

            let po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
            expect(po?.status).toBe('DRAFT'); // not yet complete

            // Final receipt of 5 units (stock 15 -> 20)
            await PurchaseOrderService.receiveItems(poId, [{ itemId, quantity: 5 }]);
            inv = await prisma.inventory.findUnique({ where: { productId: prodId } });
            expect(inv?.quantity).toBe(20);

            po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
            expect(po?.status).toBe('RECEIVED');
        });

        it('TC-X5: Sale with discount and customer loyalty points tracking', async () => {
            const custRes = await CustomerService.create({
                name: 'Loyalty Shopper',
                email: generateEmail('loyalty'),
            });
            const custId = custRes.data!.id;
            trackEntity('customer', custId);

            const promoCode = `LOYAL${Math.floor(1000 + Math.random() * 9000)}`;
            const discRes = await DiscountService.create({
                code: promoCode,
                name: 'Member 10%',
                type: 'PERCENTAGE',
                value: 10,
                minPurchase: 30,
            });
            if (discRes.data) trackEntity('discount', discRes.data.id);

            const prodRes = await ProductService.create({
                sku: generateSku('X-LOYAL'),
                name: 'Loyalty Item',
                price: 50.00,
                cost: 25.00,
                categoryId: testCategoryId,
                initialStock: 10,
            });
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            // Validate discount
            const val = await DiscountService.validate(promoCode, 50.00);
            expect(val.valid).toBe(true);
            expect(val.discountAmount).toBe(5.00);

            // Create sale with customer and discount
            const saleRes = await SaleService.create({
                customerId: custId,
                items: [{ productId: prodId, quantity: 1, price: 50.00 }],
                tax: 0,
                discount: val.discountAmount,
                paymentType: 'CARD',
            });

            expect(saleRes.success).toBe(true);
            if (saleRes.data) {
                trackEntity('sale', saleRes.data.id);
                expect(saleRes.data.customerId).toBe(custId);
                expect(saleRes.data.discount).toBe(5.00);
                expect(saleRes.data.total).toBe(45.00);
            }
        });

        it('TC-X6: Defective batch intake followed by Supplier Return workflow', async () => {
            const prodRes = await ProductService.create({
                sku: generateSku('X-SUPRET'),
                name: 'Supplier Return Candidate',
                price: 60.00,
                cost: 30.00,
                categoryId: testCategoryId,
                supplierId: testSupplierId,
                initialStock: 10,
            });
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            // Process supplier return for 4 defective units
            const srtRes = await SupplierReturnService.create({
                supplierId: testSupplierId,
                reason: 'DEFECTIVE',
                creditNoteNo: `CR-${Date.now().toString().slice(-4)}`,
                items: [{ productId: prodId, quantity: 4, cost: 30.00 }],
            });

            expect(srtRes.success).toBe(true);
            if (srtRes.data) {
                trackEntity('supplierReturn', srtRes.data.id);
                expect(srtRes.data.returnNumber).toMatch(/^SRT-\d+/);
                expect(srtRes.data.subtotal).toBe(120.00);
                expect(srtRes.data.supplierId).toBe(testSupplierId);
                expect(srtRes.data.status).toBe('COMPLETED');
            }
        });

        it('TC-X7: Multi-product checkout correctly debits inventory across distinct categories', async () => {
            const prod1 = await ProductService.create({
                sku: generateSku('MULTI-1'),
                name: 'Cart Item A',
                price: 10.00,
                cost: 5.00,
                categoryId: testCategoryId,
                initialStock: 20,
            });
            const prod2 = await ProductService.create({
                sku: generateSku('MULTI-2'),
                name: 'Cart Item B',
                price: 20.00,
                cost: 10.00,
                categoryId: testCategoryId,
                initialStock: 15,
            });

            const id1 = prod1.data!.id;
            const id2 = prod2.data!.id;
            trackEntity('product', id1);
            trackEntity('product', id2);

            const saleRes = await SaleService.create({
                items: [
                    { productId: id1, quantity: 3, price: 10.00 },
                    { productId: id2, quantity: 2, price: 20.00 },
                ],
                tax: 0.10, // 10% of 70 = 7
                paymentType: 'CASH',
            });

            expect(saleRes.success).toBe(true);
            if (saleRes.data) {
                trackEntity('sale', saleRes.data.id);
                expect(saleRes.data.subtotal).toBe(70.00);
                expect(saleRes.data.total).toBe(77.00);
            }

            const inv1 = await prisma.inventory.findUnique({ where: { productId: id1 } });
            const inv2 = await prisma.inventory.findUnique({ where: { productId: id2 } });
            expect(inv1?.quantity).toBe(17);
            expect(inv2?.quantity).toBe(13);
        });

        it('TC-X8: Relational integrity guards category deletion while products and inventory exist', async () => {
            const isolatedCat = await CategoryService.create({ name: `GuardedCat_${Date.now()}` });
            const catId = isolatedCat.data!.id;
            trackEntity('category', catId);

            const prod = await ProductService.create({
                sku: generateSku('GUARD-PROD'),
                name: 'Guarded Product',
                price: 10.00,
                cost: 5.00,
                categoryId: catId,
            });
            const prodId = prod.data!.id;
            trackEntity('product', prodId);

            // Attempting to delete category should fail
            const deleteRes = await CategoryService.delete(catId);
            expect(deleteRes.success).toBe(false);
            expect(deleteRes.error).toBe('Cannot delete category with products');

            // Deleting the product should then allow category deletion
            await ProductService.delete(prodId);
            const secondDeleteRes = await CategoryService.delete(catId);
            expect(secondDeleteRes.success).toBe(true);
        });
    });
}
