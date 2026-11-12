// Tier 2 Boundary & Corner Cases: Purchase Orders
import { describe, it, expect, beforeAll, afterAll } from '../runner';
import { prisma, trackEntity, generateSku, generateEmail, clearTestPurchaseOrders, cleanupTrackedEntities } from '../harness';
import { PurchaseOrderService } from '../../../src/main/services/purchaseOrder.service';
import { SupplierService } from '../../../src/main/services/supplier.service';
import { ProductService } from '../../../src/main/services/product.service';
import { CategoryService } from '../../../src/main/services/category.service';

export function registerPurchaseOrderBoundaryTests(): void {
    describe('Tier 2: Boundary & Corner Cases - Purchase Orders', () => {
        let testSupplierId: string;
        let testCategoryId: string;
        let testProductId: string;

        beforeAll(async () => {
            await clearTestPurchaseOrders();

            const supRes = await SupplierService.create({
                name: 'PO Boundary Vendor',
                email: generateEmail('pobound'),
            });
            if (supRes.data) {
                testSupplierId = supRes.data.id;
                trackEntity('supplier', testSupplierId);
            }

            const catRes = await CategoryService.create({ name: `POBoundCat_${Date.now()}` });
            if (catRes.data) {
                testCategoryId = catRes.data.id;
                trackEntity('category', testCategoryId);
            }

            const prodRes = await ProductService.create({
                sku: generateSku('PO-BOUND'),
                name: 'Boundary PO Item',
                price: 100.00,
                cost: 60.00,
                categoryId: testCategoryId,
                supplierId: testSupplierId,
                initialStock: 10,
            });
            if (prodRes.data) {
                testProductId = prodRes.data.id;
                trackEntity('product', testProductId);
            }
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-PO-B1: Should return error when querying non-existent purchase order ID', async () => {
            const res = await PurchaseOrderService.getById('00000000-0000-0000-0000-000000000000');
            expect(res.success).toBe(false);
            expect(res.error).toBe('Purchase order not found');
        });

        it('TC-PO-B2: Should handle PO creation with non-existent supplier ID gracefully', async () => {
            const res = await PurchaseOrderService.create({
                supplierId: '00000000-0000-0000-0000-000000000000',
                items: [{ productId: testProductId, quantity: 5, unitCost: 60.00 }],
            });

            expect(res.success).toBe(false);
            expect(res.error).toBeDefined();
        });

        it('TC-PO-B3: Should calculate total without tax when tax is zero or omitted', async () => {
            const res = await PurchaseOrderService.create({
                supplierId: testSupplierId,
                items: [{ productId: testProductId, quantity: 10, unitCost: 60.00 }],
                tax: 0,
            });

            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('purchaseOrder', res.data.id);
                expect(res.data.subtotal).toBe(600.00);
                expect(res.data.tax).toBe(0.00);
                expect(res.data.total).toBe(600.00);
            }
        });

        it('TC-PO-B4: Should return error when updating status of non-existent purchase order', async () => {
            const res = await PurchaseOrderService.updateStatus('00000000-0000-0000-0000-000000000000', 'ORDERED');
            expect(res.success).toBe(false);
            expect(res.error).toBe('Failed to update purchase order');
        });

        it('TC-PO-B5: Should ignore non-existent item IDs during receiveItems safely', async () => {
            const po = await PurchaseOrderService.create({
                supplierId: testSupplierId,
                items: [{ productId: testProductId, quantity: 5, unitCost: 60.00 }],
            });
            expect(po.success).toBe(true);
            const poId = po.data!.id;
            trackEntity('purchaseOrder', poId);

            // Attempt receiving a ghost item ID
            const res = await PurchaseOrderService.receiveItems(poId, [
                { itemId: '00000000-0000-0000-0000-000000000000', quantity: 2 },
            ]);

            expect(res.success).toBe(true);
            // Items should remain 0 received
            expect(res.data?.items[0].receivedQty).toBe(0);
        });

        it('TC-PO-B6: Should handle receiving 0 quantity without affecting inventory or status', async () => {
            const po = await PurchaseOrderService.create({
                supplierId: testSupplierId,
                items: [{ productId: testProductId, quantity: 5, unitCost: 60.00 }],
            });
            expect(po.success).toBe(true);
            const poId = po.data!.id;
            const itemId = po.data!.items[0].id;
            trackEntity('purchaseOrder', poId);

            const stockBefore = (await prisma.inventory.findUnique({ where: { productId: testProductId } }))!.quantity;

            const res = await PurchaseOrderService.receiveItems(poId, [{ itemId, quantity: 0 }]);
            expect(res.success).toBe(true);
            expect(res.data?.items[0].receivedQty).toBe(0);

            const stockAfter = (await prisma.inventory.findUnique({ where: { productId: testProductId } }))!.quantity;
            expect(stockAfter).toBe(stockBefore);
        });
    });
}
