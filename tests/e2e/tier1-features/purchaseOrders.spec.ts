// Tier 1 Feature Coverage: Purchase Orders
import { describe, it, expect, beforeAll, afterAll } from '../runner';
import { prisma, trackEntity, generateSku, generateEmail, clearTestPurchaseOrders, cleanupTrackedEntities } from '../harness';
import { PurchaseOrderService } from '../../../src/main/services/purchaseOrder.service';
import { SupplierService } from '../../../src/main/services/supplier.service';
import { ProductService } from '../../../src/main/services/product.service';
import { CategoryService } from '../../../src/main/services/category.service';

export function registerPurchaseOrderFeatureTests(): void {
    describe('Tier 1: Feature Coverage - Purchase Orders', () => {
        let testSupplierId: string;
        let testCategoryId: string;
        let testProductId: string;
        let createdPoId: string;
        let poItemId: string;

        beforeAll(async () => {
            await clearTestPurchaseOrders();

            const supRes = await SupplierService.create({
                name: 'PO Test Supplier Ltd',
                email: generateEmail('posup-t1'),
            });
            if (supRes.success && supRes.data) {
                testSupplierId = supRes.data.id;
                trackEntity('supplier', testSupplierId);
            }

            const catRes = await CategoryService.create({ name: `POCat_${Date.now()}` });
            if (catRes.success && catRes.data) {
                testCategoryId = catRes.data.id;
                trackEntity('category', testCategoryId);
            }

            const prodRes = await ProductService.create({
                sku: generateSku('PO-PROD'),
                name: 'PO Stocked Product',
                price: 50.00,
                cost: 25.00,
                categoryId: testCategoryId,
                supplierId: testSupplierId,
                initialStock: 10,
            });
            if (prodRes.success && prodRes.data) {
                testProductId = prodRes.data.id;
                trackEntity('product', testProductId);
            }
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-PO1: Should create a purchase order with draft status and line items', async () => {
            const res = await PurchaseOrderService.create({
                supplierId: testSupplierId,
                items: [
                    {
                        productId: testProductId,
                        quantity: 20,
                        unitCost: 25.00,
                    },
                ],
                tax: 50.00,
                notes: 'Standard replenishment batch',
            });

            expect(res.success).toBe(true);
            expect(res.data).toBeDefined();
            if (res.data) {
                createdPoId = res.data.id;
                trackEntity('purchaseOrder', createdPoId);
                expect(res.data.poNumber).toMatch(/^PO-\d+/);
                expect(res.data.subtotal).toBe(500.00); // 20 * 25
                expect(res.data.tax).toBe(50.00);
                expect(res.data.total).toBe(550.00);
                expect(res.data.status).toBe('DRAFT');
                expect(res.data.items.length).toBe(1);

                poItemId = res.data.items[0].id;
                expect(res.data.items[0].quantity).toBe(20);
                expect(res.data.items[0].receivedQty).toBe(0);
            }
        });

        it('TC-PO2: Should retrieve all purchase orders from the system', async () => {
            const res = await PurchaseOrderService.getAll();
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);

            const found = res.data?.find(po => po.id === createdPoId);
            expect(found).toBeDefined();
        });

        it('TC-PO3: Should retrieve purchase order by ID with supplier and item relations', async () => {
            const res = await PurchaseOrderService.getById(createdPoId);
            expect(res.success).toBe(true);
            expect(res.data?.id).toBe(createdPoId);
            expect(res.data?.supplier?.id).toBe(testSupplierId);
            expect(res.data?.items[0].id).toBe(poItemId);
        });

        it('TC-PO4: Should update PO status to ORDERED and timestamp the order event', async () => {
            const res = await PurchaseOrderService.updateStatus(createdPoId, 'ORDERED');
            expect(res.success).toBe(true);
            expect(res.data?.status).toBe('ORDERED');
            expect(res.data?.orderedAt).toBeDefined();
        });

        it('TC-PO5: Should receive items partially and increment inventory stock', async () => {
            const stockBefore = (await prisma.inventory.findUnique({ where: { productId: testProductId } }))!.quantity;
            const partialQty = 12;

            const res = await PurchaseOrderService.receiveItems(createdPoId, [
                { itemId: poItemId, quantity: partialQty },
            ]);

            expect(res.success).toBe(true);
            expect(res.data?.items[0].receivedQty).toBe(partialQty);
            // Since 12 < 20, status should remain ORDERED
            expect(res.data?.status).toBe('ORDERED');

            // Verify inventory incremented by 12
            const stockAfter = (await prisma.inventory.findUnique({ where: { productId: testProductId } }))!.quantity;
            expect(stockAfter).toBe(stockBefore + partialQty);
        });

        it('TC-PO6: Should receive remaining items and auto-transition status to RECEIVED', async () => {
            const stockBefore = (await prisma.inventory.findUnique({ where: { productId: testProductId } }))!.quantity;
            const remainingQty = 8; // 12 + 8 = 20

            const res = await PurchaseOrderService.receiveItems(createdPoId, [
                { itemId: poItemId, quantity: remainingQty },
            ]);

            expect(res.success).toBe(true);
            expect(res.data?.items[0].receivedQty).toBe(20);
            expect(res.data?.status).toBe('RECEIVED');
            expect(res.data?.receivedAt).toBeDefined();

            // Verify inventory incremented by 8
            const stockAfter = (await prisma.inventory.findUnique({ where: { productId: testProductId } }))!.quantity;
            expect(stockAfter).toBe(stockBefore + remainingQty);
        });

        it('TC-PO7: Should delete purchase order and exclude it from active list', async () => {
            const tempPo = await PurchaseOrderService.create({
                supplierId: testSupplierId,
                items: [{ productId: testProductId, quantity: 1, unitCost: 20 }],
            });
            expect(tempPo.success).toBe(true);
            const tempId = tempPo.data!.id;

            const delRes = await PurchaseOrderService.delete(tempId);
            expect(delRes.success).toBe(true);

            const allRes = await PurchaseOrderService.getAll();
            const found = allRes.data?.find(po => po.id === tempId);
            expect(found).toBeUndefined();
        });
    });
}
