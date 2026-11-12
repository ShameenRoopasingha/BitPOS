// Tier 4: Real-World Business Scenarios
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

export function registerRealWorldScenarioTests(): void {
    describe('Tier 4: Real-World Scenarios', () => {
        beforeAll(async () => {
            await ensureAuthenticatedUser();
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('Scenario 1: Store Setup & Morning Inventory Intake via Purchase Order', async () => {
            await clearTestPurchaseOrders();

            // 1. Manager sets up category and supplier
            const catRes = await CategoryService.create({ name: `Gourmet Bakery ${Date.now()}` });
            const catId = catRes.data!.id;
            trackEntity('category', catId);

            const supRes = await SupplierService.create({
                name: 'Artisan Flour Mills',
                company: 'Artisan Mills Co.',
                email: generateEmail('artisan'),
                phone: '+1-555-8822',
            });
            const supId = supRes.data!.id;
            trackEntity('supplier', supId);

            // 2. Register catalog product with zero initial stock
            const prodRes = await ProductService.create({
                sku: generateSku('BAKE-FLOUR'),
                name: 'Organic Rye Flour 5kg',
                price: 18.00,
                cost: 10.00,
                categoryId: catId,
                supplierId: supId,
                initialStock: 0,
                minStock: 5,
            });
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            // 3. Draft Purchase Order for 50 bags
            const poRes = await PurchaseOrderService.create({
                supplierId: supId,
                items: [{ productId: prodId, quantity: 50, unitCost: 10.00 }],
                tax: 25.00,
                notes: 'Morning restock delivery',
            });
            expect(poRes.success).toBe(true);
            const poId = poRes.data!.id;
            const poItemId = poRes.data!.items[0].id;
            trackEntity('purchaseOrder', poId);

            // 4. Update PO to ORDERED
            await PurchaseOrderService.updateStatus(poId, 'ORDERED');

            // 5. Delivery arrives at dock: Receiving clerk accepts and receives all 50 units
            const receiveRes = await PurchaseOrderService.receiveItems(poId, [
                { itemId: poItemId, quantity: 50 },
            ]);
            expect(receiveRes.success).toBe(true);
            expect(receiveRes.data?.status).toBe('RECEIVED');

            // 6. Verify inventory is now 50
            const inv = await prisma.inventory.findUnique({ where: { productId: prodId } });
            expect(inv?.quantity).toBe(50);
        });

        it('Scenario 2: Retail Customer Journey - Registration, Promotional Checkout & Stock Deduction', async () => {
            // 1. Setup products
            const catRes = await CategoryService.create({ name: `Apparel ${Date.now()}` });
            const catId = catRes.data!.id;
            trackEntity('category', catId);

            const shirt = await ProductService.create({
                sku: generateSku('SHIRT'),
                name: 'Classic Oxford Shirt',
                price: 45.00,
                cost: 20.00,
                categoryId: catId,
                initialStock: 25,
            });
            const tie = await ProductService.create({
                sku: generateSku('TIE'),
                name: 'Silk Tie Navy',
                price: 25.00,
                cost: 10.00,
                categoryId: catId,
                initialStock: 30,
            });
            const shirtId = shirt.data!.id;
            const tieId = tie.data!.id;
            trackEntity('product', shirtId);
            trackEntity('product', tieId);

            // 2. Customer signs up at counter
            const custRes = await CustomerService.create({
                name: 'David Miller',
                email: generateEmail('david.miller'),
                phone: '+1-555-4321',
            });
            const custId = custRes.data!.id;
            trackEntity('customer', custId);

            // 3. Store has an active weekend promo code (15% off carts over $50)
            const promoCode = `WEEKEND${Math.floor(1000 + Math.random() * 9000)}`;
            const discRes = await DiscountService.create({
                code: promoCode,
                name: 'Weekend Special 15%',
                type: 'PERCENTAGE',
                value: 15,
                minPurchase: 50.00,
                maxDiscount: 20.00,
            });
            if (discRes.data) trackEntity('discount', discRes.data.id);

            // 4. Cart: 2 shirts ($90) + 1 tie ($25) = $115 subtotal
            const cartTotal = 115.00;
            const validation = await DiscountService.validate(promoCode, cartTotal);
            expect(validation.valid).toBe(true);
            // 15% of 115 = 17.25 (under maxDiscount 20)
            expect(validation.discountAmount).toBe(17.25);

            // 5. Finalize checkout
            const saleRes = await SaleService.create({
                customerId: custId,
                items: [
                    { productId: shirtId, quantity: 2, price: 45.00 },
                    { productId: tieId, quantity: 1, price: 25.00 },
                ],
                tax: 0.08, // 8% of 115 = 9.20
                discount: validation.discountAmount,
                paymentType: 'CARD',
            });

            expect(saleRes.success).toBe(true);
            if (saleRes.data) {
                trackEntity('sale', saleRes.data.id);
                expect(saleRes.data.subtotal).toBe(115.00);
                expect(saleRes.data.discount).toBe(17.25);
                expect(saleRes.data.total).toBe(115.00 + 9.20 - 17.25);
                expect(saleRes.data.status).toBe('COMPLETED');
            }

            // 6. Verify stocks decremented
            const shirtStock = (await prisma.inventory.findUnique({ where: { productId: shirtId } }))!.quantity;
            const tieStock = (await prisma.inventory.findUnique({ where: { productId: tieId } }))!.quantity;
            expect(shirtStock).toBe(23); // 25 - 2
            expect(tieStock).toBe(29);   // 30 - 1
        });

        it('Scenario 3: Multi-Item Return with Split Restock vs Defect Quarantine Disposition', async () => {
            const catRes = await CategoryService.create({ name: `Tech Gadgets ${Date.now()}` });
            const catId = catRes.data!.id;
            trackEntity('category', catId);

            const headphone = await ProductService.create({
                sku: generateSku('HP-EAR'),
                name: 'Wireless Earbuds',
                price: 80.00,
                cost: 40.00,
                categoryId: catId,
                initialStock: 20,
            });
            const hpId = headphone.data!.id;
            trackEntity('product', hpId);

            // Customer bought 3 earbuds
            const saleRes = await SaleService.create({
                items: [{ productId: hpId, quantity: 3, price: 80.00 }],
                tax: 0,
                paymentType: 'CASH',
            });
            const saleId = saleRes.data!.id;
            trackEntity('sale', saleId);

            // Stock is now 17
            let inv = await prisma.inventory.findUnique({ where: { productId: hpId } });
            expect(inv?.quantity).toBe(17);

            // Return 1: Good unit (customer decided color was wrong) -> RESTOCKED
            const ret1 = await ReturnService.create({
                saleId,
                reason: 'Customer requested color change',
                items: [{ productId: hpId, quantity: 1, price: 80.00 }],
                tax: 0,
            });
            expect(ret1.success).toBe(true);
            if (ret1.data) trackEntity('return', ret1.data.id);

            // Stock increases from 17 to 18
            inv = await prisma.inventory.findUnique({ where: { productId: hpId } });
            expect(inv?.quantity).toBe(18);

            // Return 2: Defective unit (left earbud dead on arrival) -> QUARANTINED
            const ret2 = await ReturnService.create({
                saleId,
                reason: 'defective',
                items: [{ productId: hpId, quantity: 1, price: 80.00 }],
                tax: 0,
            });
            expect(ret2.success).toBe(true);
            if (ret2.data) trackEntity('return', ret2.data.id);

            // Stock remains at 18 (defective unit NOT put back on shelf)
            inv = await prisma.inventory.findUnique({ where: { productId: hpId } });
            expect(inv?.quantity).toBe(18);
            expect(ret2.data?.items[0].reviewStatus).toBe('PENDING');

            // Original sale is PARTIALLY_RETURNED
            const sale = await prisma.sale.findUnique({ where: { id: saleId } });
            expect(sale?.status).toBe('PARTIALLY_RETURNED');
        });

        it('Scenario 4: Supplier Return of Defective Stock with Vendor Credit Note Reconciliation', async () => {
            const catRes = await CategoryService.create({ name: `Lighting ${Date.now()}` });
            const catId = catRes.data!.id;
            trackEntity('category', catId);

            const supRes = await SupplierService.create({
                name: 'Lumina Tech Supplier',
                email: generateEmail('lumina'),
            });
            const supId = supRes.data!.id;
            trackEntity('supplier', supId);

            const bulb = await ProductService.create({
                sku: generateSku('BULB-LED'),
                name: 'Smart LED Bulb 10W',
                price: 15.00,
                cost: 7.00,
                categoryId: catId,
                supplierId: supId,
                initialStock: 30,
            });
            const bulbId = bulb.data!.id;
            trackEntity('product', bulbId);

            // Batch defect identified: 6 defective units returned to Lumina Tech
            const creditNote = `CN-LUM-${Date.now().toString().slice(-4)}`;
            const srtRes = await SupplierReturnService.create({
                supplierId: supId,
                reason: 'DEFECTIVE',
                creditNoteNo: creditNote,
                items: [{ productId: bulbId, quantity: 6, cost: 7.00 }],
            });

            expect(srtRes.success).toBe(true);
            if (srtRes.data) {
                trackEntity('supplierReturn', srtRes.data.id);
                expect(srtRes.data.creditNoteNo).toBe(creditNote);
                expect(srtRes.data.subtotal).toBe(42.00); // 6 * 7
                expect(srtRes.data.total).toBe(42.00);
                expect(srtRes.data.status).toBe('COMPLETED');
            }
        });

        it('Scenario 5: End-of-Day Audit & Transaction Reconcilation', async () => {
            // Retrieve all sales and returns logged in system
            const salesRes = await SaleService.getAll();
            const returnsRes = await ReturnService.getAll();

            expect(salesRes.success).toBe(true);
            expect(returnsRes.success).toBe(true);

            expect(Array.isArray(salesRes.data)).toBe(true);
            expect(Array.isArray(returnsRes.data)).toBe(true);

            // Calculate gross sales, total refunds, and net revenue
            const grossSales = salesRes.data?.reduce((acc, s) => acc + s.total, 0) ?? 0;
            const totalRefunds = returnsRes.data?.reduce((acc, r) => acc + r.total, 0) ?? 0;

            expect(grossSales).toBeGreaterThanOrEqual(0);
            expect(totalRefunds).toBeGreaterThanOrEqual(0);

            // Verify each sale has valid operational attribution (userId assigned)
            for (const s of salesRes.data || []) {
                expect(s.userId).toBeDefined();
            }
        });
    });
}
