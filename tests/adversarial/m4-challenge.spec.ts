// M4 Adversarial & Empirical Challenge Suite
// Exhaustively stress-tests:
// 1. Cart Float & Clamping: LOOSE item fractional quantities (0.1 + 0.2, 0.001), tax-inclusive vs exclusive totals, discounts exceeding subtotal clamping to 0.
// 2. Sale Void Inventory Reconciliation: Net inventory restoration across normal returns and QC-rejected defect returns (baseline stock exact restoration).
// 3. Cumulative Return Bounds: Multi-return cumulative limit enforcement, preventing returns beyond original purchase even after defect rejections.
// 4. Purchase Order Bounds: Rejection of negative receiving quantities, exceeding ordered bounds, status progression, and cancelled PO guards.

import '../e2e/bootstrap';
import { describe, it, expect, beforeAll, afterAll } from '../e2e/runner';
import {
    prisma,
    trackEntity,
    generateSku,
    generateEmail,
    ensureAuthenticatedUser,
    clearTestPurchaseOrders,
    cleanupTrackedEntities,
} from '../e2e/harness';
import { ProductService } from '../../src/main/services/product.service';
import { CategoryService } from '../../src/main/services/category.service';
import { SupplierService } from '../../src/main/services/supplier.service';
import { SaleService } from '../../src/main/services/sale.service';
import { ReturnService } from '../../src/main/services/return.service';
import { PurchaseOrderService } from '../../src/main/services/purchaseOrder.service';
import cartReducer, {
    addItem,
    removeItem,
    updateQuantity,
    updateItemDiscount,
    setDiscount,
    setTaxRate,
    setTaxInclusive,
    clearCart,
} from '../../src/renderer/store/slices/cartSlice';
import type { Product } from '../../src/shared/types';

export function registerM4ChallengeTests(): void {
    describe('M4 Empirical Adversarial Challenge Suite', () => {
        let authUser: { id: string; email: string; name: string; role: string };
        let testCategoryId: string;
        let testSupplierId: string;

        beforeAll(async () => {
            authUser = await ensureAuthenticatedUser();

            // Create baseline category
            const catRes = await CategoryService.create({ name: `M4_Challenge_Cat_${Date.now()}` });
            if (catRes.success && catRes.data) {
                testCategoryId = catRes.data.id;
                trackEntity('category', testCategoryId);
            } else {
                const fallback = await prisma.category.findFirst({ where: { deletedAt: null } });
                testCategoryId = fallback!.id;
            }

            // Create baseline supplier
            const supRes = await SupplierService.create({
                name: `M4_Vendor_${Date.now()}`,
                email: generateEmail('m4-vendor'),
            });
            if (supRes.success && supRes.data) {
                testSupplierId = supRes.data.id;
                trackEntity('supplier', testSupplierId);
            } else {
                const fallbackSup = await prisma.supplier.findFirst({ where: { deletedAt: null } });
                testSupplierId = fallbackSup!.id;
            }
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        // =================================================================
        // SECTION 1: CART FLOAT MATH & CLAMPING (REDUX SLICE STRESS)
        // =================================================================
        describe('1. Cart Float Precision & Non-Negative Clamping Bounds', () => {
            const looseProduct: Product = {
                id: 'prod-loose-test-001',
                sku: 'LOOSE-001',
                name: 'Loose Apples',
                price: 12.50,
                cost: 6.00,
                categoryId: 'dummy-cat',
                sellType: 'LOOSE',
                unitOfMeasure: 'kg',
                isActive: true,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
            };

            const packagedProduct: Product = {
                id: 'prod-pkg-test-002',
                sku: 'PKG-002',
                name: 'Packaged Biscuits',
                price: 25.00,
                cost: 15.00,
                categoryId: 'dummy-cat',
                sellType: 'PACKAGED',
                unitOfMeasure: 'pcs',
                isActive: true,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
            };

            it('CH-M4-CART-1: Adding loose item fractional quantities (0.1 + 0.2) avoids IEEE-754 precision issues', () => {
                let state = cartReducer(undefined, { type: '@@INIT' });
                // Add 0.1 kg
                state = cartReducer(state, addItem({ product: looseProduct, quantity: 0.1 }));
                expect(state.items.length).toBe(1);
                expect(state.items[0].quantity).toBe(0.1);
                expect(state.items[0].total).toBe(1.25); // 12.50 * 0.1

                // Add 0.2 kg (0.1 + 0.2 is 0.30000000000000004 in native float)
                state = cartReducer(state, addItem({ product: looseProduct, quantity: 0.2 }));
                expect(state.items[0].quantity).toBe(0.3);
                expect(state.items[0].total).toBe(3.75); // 12.50 * 0.3
            });

            it('CH-M4-CART-2: Loose items clamp minimum quantity to 0.001 on add and update', () => {
                let state = cartReducer(undefined, { type: '@@INIT' });
                // Adding microscopic quantity 0.0001
                state = cartReducer(state, addItem({ product: looseProduct, quantity: 0.0001 }));
                expect(state.items[0].quantity).toBe(0.001);

                // Updating quantity to negative or zero clamps to 0.001
                state = cartReducer(state, updateQuantity({ productId: looseProduct.id, quantity: -5 }));
                expect(state.items[0].quantity).toBe(0.001);

                // Updating to 3-decimal fraction
                state = cartReducer(state, updateQuantity({ productId: looseProduct.id, quantity: 1.4567 }));
                expect(state.items[0].quantity).toBe(1.457);
            });

            it('CH-M4-CART-3: Packaged items enforce integer quantities and minimum 1 unit', () => {
                let state = cartReducer(undefined, { type: '@@INIT' });
                // Adding 0.4 pcs rounds down to 0, but clamped to minimum 1
                state = cartReducer(state, addItem({ product: packagedProduct, quantity: 0.4 }));
                expect(state.items[0].quantity).toBe(1);

                // Adding 1.6 pcs rounds to 2, combined becomes 1 + 2 = 3
                state = cartReducer(state, addItem({ product: packagedProduct, quantity: 1.6 }));
                expect(state.items[0].quantity).toBe(3);

                // Updating to negative value clamps to 1
                state = cartReducer(state, updateQuantity({ productId: packagedProduct.id, quantity: -10 }));
                expect(state.items[0].quantity).toBe(1);
            });

            it('CH-M4-CART-4: Tax-inclusive calculations extract tax correctly and preserve total', () => {
                let state = cartReducer(undefined, { type: '@@INIT' });
                state = cartReducer(state, setTaxInclusive(true));
                state = cartReducer(state, setTaxRate(0.1)); // 10%

                // Add packaged item at $110 (using unit price 110)
                const item110: Product = { ...packagedProduct, id: 'p-110', price: 110.00 };
                state = cartReducer(state, addItem({ product: item110, quantity: 1 }));

                expect(state.subtotal).toBe(110.00);
                // tax = 110 * (0.1 / 1.1) = 10.00
                expect(state.tax).toBe(10.00);
                // total = 110.00 (tax already inside)
                expect(state.total).toBe(110.00);

                // Apply cart discount of $20: total becomes 110 - 20 = 90
                state = cartReducer(state, setDiscount(20));
                expect(state.total).toBe(90.00);
                // Tax remains calculated from taxable amount
                expect(state.tax).toBe(10.00);
            });

            it('CH-M4-CART-5: Tax-exclusive calculations add tax on top of subtotal', () => {
                let state = cartReducer(undefined, { type: '@@INIT' });
                state = cartReducer(state, setTaxInclusive(false));
                state = cartReducer(state, setTaxRate(0.1)); // 10%

                const item100: Product = { ...packagedProduct, id: 'p-100', price: 100.00 };
                state = cartReducer(state, addItem({ product: item100, quantity: 1 }));

                expect(state.subtotal).toBe(100.00);
                expect(state.tax).toBe(10.00);
                expect(state.total).toBe(110.00);

                // Apply cart discount of $30: total becomes 100 + 10 - 30 = 80
                state = cartReducer(state, setDiscount(30));
                expect(state.total).toBe(80.00);
            });

            it('CH-M4-CART-6: Discounts exceeding subtotal clamp total and line items to 0 (non-negative)', () => {
                let state = cartReducer(undefined, { type: '@@INIT' });
                state = cartReducer(state, setTaxRate(0));
                state = cartReducer(state, addItem({ product: packagedProduct, quantity: 1 })); // price 25

                // Item discount exceeding line price ($35 > $25)
                state = cartReducer(state, updateItemDiscount({ productId: packagedProduct.id, discount: 35 }));
                expect(state.items[0].discount).toBe(35);
                expect(state.items[0].total).toBe(0); // Clamped to 0, not -10

                // Cart subtotal is now 0
                expect(state.subtotal).toBe(0);

                // Cart discount of $50
                state = cartReducer(state, setDiscount(50));
                expect(state.total).toBe(0); // Clamped to 0

                // Negative discount value clamped to 0
                state = cartReducer(state, setDiscount(-10));
                expect(state.discount).toBe(0);

                // Negative tax rate clamped to 0
                state = cartReducer(state, setTaxRate(-0.15));
                expect(state.taxRate).toBe(0);
            });

            it('CH-M4-CART-7: Clear cart resets all calculated totals and items array', () => {
                let state = cartReducer(undefined, { type: '@@INIT' });
                state = cartReducer(state, addItem({ product: packagedProduct, quantity: 2 }));
                state = cartReducer(state, setDiscount(10));
                expect(state.items.length).toBe(1);

                state = cartReducer(state, clearCart());
                expect(state.items.length).toBe(0);
                expect(state.subtotal).toBe(0);
                expect(state.tax).toBe(0);
                expect(state.discount).toBe(0);
                expect(state.total).toBe(0);
            });
        });

        // =================================================================
        // SECTION 2: SALE VOID NET INVENTORY RESTORATION
        // =================================================================
        describe('2. Sale Void Inventory Reconciliation & Net Stock Restoration', () => {
            it('CH-M4-VOID-1: Initial stock 30 -> Sale 10 -> Return 4 -> Return 2 defective rejected by QC (restocked) -> Void sale -> Stock EXACTLY 30', async () => {
                const initialStock = 30;
                const prodRes = await ProductService.create({
                    sku: generateSku('VOID-NET-1'),
                    name: 'Void Net Inventory Test Item',
                    price: 50.0,
                    cost: 25.0,
                    categoryId: testCategoryId,
                    initialStock,
                });
                expect(prodRes.success).toBe(true);
                const prodId = prodRes.data!.id;
                trackEntity('product', prodId);

                // Verify baseline inventory = 30
                let inv = await prisma.inventory.findFirst({ where: { productId: prodId, deletedAt: null } });
                expect(inv?.quantity).toBe(30);

                // Step 1: Sale of 10 items -> Stock becomes 20
                const saleRes = await SaleService.create({
                    items: [{ productId: prodId, quantity: 10, price: 50.0 }],
                    tax: 0,
                    paymentType: 'CASH',
                });
                expect(saleRes.success).toBe(true);
                const saleId = saleRes.data!.id;
                trackEntity('sale', saleId);

                inv = await prisma.inventory.findFirst({ where: { productId: prodId, deletedAt: null } });
                expect(inv?.quantity).toBe(20);

                // Step 2: Return 4 non-defective items -> Immediately restocked -> Stock becomes 24
                const return1Res = await ReturnService.create({
                    saleId,
                    reason: 'Customer changed mind',
                    items: [{ productId: prodId, quantity: 4, price: 50.0 }],
                    tax: 0,
                });
                expect(return1Res.success).toBe(true);
                trackEntity('return', return1Res.data!.id);

                inv = await prisma.inventory.findFirst({ where: { productId: prodId, deletedAt: null } });
                expect(inv?.quantity).toBe(24);

                // Step 3: Return 2 items marked as defective -> QC review pending -> Stock remains 24
                const return2Res = await ReturnService.create({
                    saleId,
                    reason: 'Reported defective power switch',
                    items: [{ productId: prodId, quantity: 2, price: 50.0 }],
                    tax: 0,
                });
                expect(return2Res.success).toBe(true);
                trackEntity('return', return2Res.data!.id);
                const return2ItemId = return2Res.data!.items[0].id;
                expect(return2Res.data!.items[0].reviewStatus).toBe('PENDING');

                inv = await prisma.inventory.findFirst({ where: { productId: prodId, deletedAt: null } });
                expect(inv?.quantity).toBe(24);

                // Step 4: QC Rejects return item (customer error, unit is fine) -> Store restocks 2 units -> Stock becomes 26
                const rejectItemRes = await ReturnService.rejectItem(return2ItemId, 'Bench test passed - switch operates within specs');
                expect(rejectItemRes.success).toBe(true);
                expect(rejectItemRes.data!.reviewStatus).toBe('REJECTED');

                inv = await prisma.inventory.findFirst({ where: { productId: prodId, deletedAt: null } });
                expect(inv?.quantity).toBe(26);

                // Step 5: Void the original sale!
                // Prior returns: 4 normal + 2 QC-rejected = 6 items already returned and restocked in store.
                // Out of 10 sold items, 4 remain with customer.
                // Voiding the sale must restore ONLY the 4 unreturned items: 26 + 4 = 30!
                const voidRes = await SaleService.void(saleId, 'Cashier mistake - voiding transaction');
                expect(voidRes.success).toBe(true);
                expect(voidRes.data!.status).toBe('VOIDED');

                // EMPIRICAL ASSERTION: Stock MUST be exactly 30!
                inv = await prisma.inventory.findFirst({ where: { productId: prodId, deletedAt: null } });
                expect(inv?.quantity).toBe(30);

                // Step 6: Verify cannot return items from voided sale
                const postVoidReturnRes = await ReturnService.create({
                    saleId,
                    reason: 'Attempt return on voided sale',
                    items: [{ productId: prodId, quantity: 1, price: 50.0 }],
                    tax: 0,
                });
                expect(postVoidReturnRes.success).toBe(false);
                expect(postVoidReturnRes.error).toContain('voided');
            });

            it('CH-M4-VOID-2: Defective return approved by QC (quarantined/discarded) -> Void sale restores only unreturned items', async () => {
                const initialStock = 50;
                const prodRes = await ProductService.create({
                    sku: generateSku('VOID-NET-2'),
                    name: 'Void QC Approved Item',
                    price: 40.0,
                    cost: 20.0,
                    categoryId: testCategoryId,
                    initialStock,
                });
                expect(prodRes.success).toBe(true);
                const prodId = prodRes.data!.id;
                trackEntity('product', prodId);

                // Sale of 10 items -> Stock becomes 40
                const saleRes = await SaleService.create({
                    items: [{ productId: prodId, quantity: 10, price: 40.0 }],
                    tax: 0,
                    paymentType: 'CASH',
                });
                expect(saleRes.success).toBe(true);
                const saleId = saleRes.data!.id;
                trackEntity('sale', saleId);

                // Return 3 items defective -> Pending review -> Stock stays 40
                const retRes = await ReturnService.create({
                    saleId,
                    reason: 'defective glass broken',
                    items: [{ productId: prodId, quantity: 3, price: 40.0 }],
                    tax: 0,
                });
                expect(retRes.success).toBe(true);
                trackEntity('return', retRes.data!.id);
                const retItemId = retRes.data!.items[0].id;

                // QC approves defect -> Quarantined (NOT restocked) -> Stock remains 40
                const approveRes = await ReturnService.approveItem(retItemId, 'Confirmed broken glass - scrapped');
                expect(approveRes.success).toBe(true);
                expect(approveRes.data!.reviewStatus).toBe('APPROVED');

                let inv = await prisma.inventory.findFirst({ where: { productId: prodId, deletedAt: null } });
                expect(inv?.quantity).toBe(40);

                // Void sale: 10 sold, 3 returned (scrapped).
                // Remaining unreturned items = 7.
                // Restores 7 items -> Stock becomes 40 + 7 = 47.
                const voidRes = await SaleService.void(saleId, 'Customer cancellation');
                expect(voidRes.success).toBe(true);

                inv = await prisma.inventory.findFirst({ where: { productId: prodId, deletedAt: null } });
                expect(inv?.quantity).toBe(47);
            });

            it('CH-M4-VOID-3: 100% returned sale voided causes 0 inventory inflation', async () => {
                const initialStock = 20;
                const prodRes = await ProductService.create({
                    sku: generateSku('VOID-NET-3'),
                    name: 'Full Return Void Item',
                    price: 30.0,
                    cost: 15.0,
                    categoryId: testCategoryId,
                    initialStock,
                });
                const prodId = prodRes.data!.id;
                trackEntity('product', prodId);

                // Sale 5 -> Stock 15
                const saleRes = await SaleService.create({
                    items: [{ productId: prodId, quantity: 5, price: 30.0 }],
                    tax: 0,
                    paymentType: 'CASH',
                });
                const saleId = saleRes.data!.id;
                trackEntity('sale', saleId);

                // Full return of all 5 items -> Stock 20
                const retRes = await ReturnService.create({
                    saleId,
                    reason: 'Full return',
                    items: [{ productId: prodId, quantity: 5, price: 30.0 }],
                    tax: 0,
                });
                trackEntity('return', retRes.data!.id);

                let inv = await prisma.inventory.findFirst({ where: { productId: prodId, deletedAt: null } });
                expect(inv?.quantity).toBe(20);

                // Void sale: sold 5, returned 5, net = 0. Stock must remain 20.
                const voidRes = await SaleService.void(saleId, 'Void after full return');
                expect(voidRes.success).toBe(true);

                inv = await prisma.inventory.findFirst({ where: { productId: prodId, deletedAt: null } });
                expect(inv?.quantity).toBe(20);
            });

            it('CH-M4-VOID-4: Voiding an already voided sale throws error and leaves stock unchanged', async () => {
                const initialStock = 10;
                const prodRes = await ProductService.create({
                    sku: generateSku('VOID-DOUBLE'),
                    name: 'Double Void Item',
                    price: 10.0,
                    cost: 5.0,
                    categoryId: testCategoryId,
                    initialStock,
                });
                const prodId = prodRes.data!.id;
                trackEntity('product', prodId);

                const saleRes = await SaleService.create({
                    items: [{ productId: prodId, quantity: 4, price: 10.0 }],
                    tax: 0,
                    paymentType: 'CASH',
                });
                const saleId = saleRes.data!.id;
                trackEntity('sale', saleId);

                // First void succeeds
                const void1 = await SaleService.void(saleId, 'First void');
                expect(void1.success).toBe(true);

                const invAfterFirstVoid = await prisma.inventory.findFirst({ where: { productId: prodId } });
                expect(invAfterFirstVoid?.quantity).toBe(10);

                // Second void must fail
                const void2 = await SaleService.void(saleId, 'Second void attempt');
                expect(void2.success).toBe(false);
                expect(void2.error).toContain('already voided');

                // Stock stays 10
                const invAfterSecondVoid = await prisma.inventory.findFirst({ where: { productId: prodId } });
                expect(invAfterSecondVoid?.quantity).toBe(10);
            });
        });

        // =================================================================
        // SECTION 3: CUMULATIVE RETURN BOUNDS ENFORCEMENT
        // =================================================================
        describe('3. Cumulative Return Bounds & Defect Rejection Allowance', () => {
            it('CH-M4-RET-1: Cannot return more than sold quantity across multiple returns even after defect rejections', async () => {
                const initialStock = 50;
                const prodRes = await ProductService.create({
                    sku: generateSku('RET-BOUND-CUM'),
                    name: 'Cumulative Return Item',
                    price: 45.0,
                    cost: 20.0,
                    categoryId: testCategoryId,
                    initialStock,
                });
                const prodId = prodRes.data!.id;
                trackEntity('product', prodId);

                // Sale of 10 items
                const saleRes = await SaleService.create({
                    items: [{ productId: prodId, quantity: 10, price: 45.0 }],
                    tax: 0,
                    paymentType: 'CASH',
                });
                const saleId = saleRes.data!.id;
                trackEntity('sale', saleId);

                // Return 1: Return 4 units normal (cumulative = 4 / 10)
                const ret1 = await ReturnService.create({
                    saleId,
                    reason: 'Normal return',
                    items: [{ productId: prodId, quantity: 4, price: 45.0 }],
                    tax: 0,
                });
                expect(ret1.success).toBe(true);
                trackEntity('return', ret1.data!.id);

                // Return 2: Return 3 units defective (cumulative = 7 / 10)
                const ret2 = await ReturnService.create({
                    saleId,
                    reason: 'defective unit test',
                    items: [{ productId: prodId, quantity: 3, price: 45.0 }],
                    tax: 0,
                });
                expect(ret2.success).toBe(true);
                trackEntity('return', ret2.data!.id);
                const ret2ItemId = ret2.data!.items[0].id;

                // QC Rejects defect claim (restocked to inventory)
                const rejectRes = await ReturnService.rejectItem(ret2ItemId, 'Defect claim rejected');
                expect(rejectRes.success).toBe(true);

                // Cumulative returned items by customer is 7 (4 + 3).
                // Remaining returnable quota is 3 (10 - 7).
                // Return 3: Attempting to return 4 units (7 + 4 = 11 > 10) MUST FAIL!
                const ret3Over = await ReturnService.create({
                    saleId,
                    reason: 'Attempt over-return',
                    items: [{ productId: prodId, quantity: 4, price: 45.0 }],
                    tax: 0,
                });
                expect(ret3Over.success).toBe(false);
                expect(ret3Over.error).toContain('Return quantity exceeds purchased quantity');

                // Return 4: Returning exact remaining quota (3 units) MUST SUCCEED!
                const ret4Exact = await ReturnService.create({
                    saleId,
                    reason: 'Return remaining quota',
                    items: [{ productId: prodId, quantity: 3, price: 45.0 }],
                    tax: 0,
                });
                expect(ret4Exact.success).toBe(true);
                trackEntity('return', ret4Exact.data!.id);

                // Return 5: Quota is now 10/10 fully consumed. Any further return must fail!
                const ret5Extra = await ReturnService.create({
                    saleId,
                    reason: 'Exceed total sold',
                    items: [{ productId: prodId, quantity: 1, price: 45.0 }],
                    tax: 0,
                });
                expect(ret5Extra.success).toBe(false);
                expect(ret5Extra.error).toContain('Return quantity exceeds purchased quantity');
            });

            it('CH-M4-RET-2: Rejecting or approving a return item twice is blocked by idempotency guard', async () => {
                const prodRes = await ProductService.create({
                    sku: generateSku('RET-IDEMP'),
                    name: 'Idempotency Return Item',
                    price: 20.0,
                    cost: 10.0,
                    categoryId: testCategoryId,
                    initialStock: 20,
                });
                const prodId = prodRes.data!.id;
                trackEntity('product', prodId);

                const saleRes = await SaleService.create({
                    items: [{ productId: prodId, quantity: 5, price: 20.0 }],
                    tax: 0,
                    paymentType: 'CASH',
                });
                const saleId = saleRes.data!.id;
                trackEntity('sale', saleId);

                const retRes = await ReturnService.create({
                    saleId,
                    reason: 'defective sensor',
                    items: [{ productId: prodId, quantity: 2, price: 20.0 }],
                    tax: 0,
                });
                trackEntity('return', retRes.data!.id);
                const itemId = retRes.data!.items[0].id;

                // First review (reject)
                const firstReview = await ReturnService.rejectItem(itemId, 'First review');
                expect(firstReview.success).toBe(true);

                // Second review attempt (reject again)
                const secondReject = await ReturnService.rejectItem(itemId, 'Duplicate reject');
                expect(secondReject.success).toBe(false);
                expect(secondReject.error).toContain('Item has already been reviewed');

                // Cross review attempt (approve after reject)
                const crossApprove = await ReturnService.approveItem(itemId, 'Contradictory approve');
                expect(crossApprove.success).toBe(false);
                expect(crossApprove.error).toContain('Item has already been reviewed');
            });

            it('CH-M4-RET-3: Attempting to return product not in original sale is rejected', async () => {
                const prodA = await ProductService.create({
                    sku: generateSku('RET-PROD-A'),
                    name: 'Product A in Sale',
                    price: 15.0,
                    cost: 7.0,
                    categoryId: testCategoryId,
                    initialStock: 20,
                });
                trackEntity('product', prodA.data!.id);

                const prodB = await ProductService.create({
                    sku: generateSku('RET-PROD-B'),
                    name: 'Product B not in Sale',
                    price: 15.0,
                    cost: 7.0,
                    categoryId: testCategoryId,
                    initialStock: 20,
                });
                trackEntity('product', prodB.data!.id);

                const saleRes = await SaleService.create({
                    items: [{ productId: prodA.data!.id, quantity: 3, price: 15.0 }],
                    tax: 0,
                    paymentType: 'CASH',
                });
                trackEntity('sale', saleRes.data!.id);

                // Attempt return specifying prodB
                const alienReturn = await ReturnService.create({
                    saleId: saleRes.data!.id,
                    reason: 'Returning item never bought',
                    items: [{ productId: prodB.data!.id, quantity: 1, price: 15.0 }],
                    tax: 0,
                });
                expect(alienReturn.success).toBe(false);
                expect(alienReturn.error).toContain('Returned item was not part of the original sale');
            });
        });

        // =================================================================
        // SECTION 4: PURCHASE ORDER RECEIVING BOUNDS
        // =================================================================
        describe('4. Purchase Order Bounds & Receipt Boundary Enforcement', () => {
            beforeAll(async () => {
                await clearTestPurchaseOrders();
            });

            it('CH-M4-PO-1: Receiving negative quantities is rejected and preserves stock', async () => {
                const prodRes = await ProductService.create({
                    sku: generateSku('PO-BOUND-1'),
                    name: 'PO Bounds Item 1',
                    price: 100.0,
                    cost: 50.0,
                    categoryId: testCategoryId,
                    supplierId: testSupplierId,
                    initialStock: 10,
                });
                const prodId = prodRes.data!.id;
                trackEntity('product', prodId);

                const poRes = await PurchaseOrderService.create({
                    supplierId: testSupplierId,
                    items: [{ productId: prodId, quantity: 20, unitCost: 50.0 }],
                });
                expect(poRes.success).toBe(true);
                const poId = poRes.data!.id;
                const poItemId = poRes.data!.items[0].id;
                trackEntity('purchaseOrder', poId);

                // Attempt receiving negative quantity
                const receiveNeg = await PurchaseOrderService.receiveItems(poId, [
                    { itemId: poItemId, quantity: -5 },
                ]);
                expect(receiveNeg.success).toBe(false);
                expect(receiveNeg.error).toContain('Received quantity cannot be negative');

                // Verify stock unchanged
                const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
                expect(inv?.quantity).toBe(10);
            });

            it('CH-M4-PO-2: Receiving quantity exceeding PO ordered quantity is rejected', async () => {
                const prodRes = await ProductService.create({
                    sku: generateSku('PO-BOUND-2'),
                    name: 'PO Bounds Item 2',
                    price: 80.0,
                    cost: 40.0,
                    categoryId: testCategoryId,
                    supplierId: testSupplierId,
                    initialStock: 5,
                });
                const prodId = prodRes.data!.id;
                trackEntity('product', prodId);

                const poRes = await PurchaseOrderService.create({
                    supplierId: testSupplierId,
                    items: [{ productId: prodId, quantity: 15, unitCost: 40.0 }],
                });
                expect(poRes.success).toBe(true);
                const poId = poRes.data!.id;
                const poItemId = poRes.data!.items[0].id;
                trackEntity('purchaseOrder', poId);

                // Attempt receiving 25 (ordered 15)
                const receiveOver = await PurchaseOrderService.receiveItems(poId, [
                    { itemId: poItemId, quantity: 25 },
                ]);
                expect(receiveOver.success).toBe(false);
                expect(receiveOver.error).toContain('exceeds ordered quantity');

                // Verify stock unchanged
                const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
                expect(inv?.quantity).toBe(5);
            });

            it('CH-M4-PO-3: Partial receiving progresses PO to PARTIAL and subsequent over-receipt is rejected', async () => {
                const prodRes = await ProductService.create({
                    sku: generateSku('PO-BOUND-3'),
                    name: 'PO Bounds Item 3',
                    price: 60.0,
                    cost: 30.0,
                    categoryId: testCategoryId,
                    supplierId: testSupplierId,
                    initialStock: 10,
                });
                const prodId = prodRes.data!.id;
                trackEntity('product', prodId);

                const poRes = await PurchaseOrderService.create({
                    supplierId: testSupplierId,
                    items: [{ productId: prodId, quantity: 20, unitCost: 30.0 }],
                });
                const poId = poRes.data!.id;
                const poItemId = poRes.data!.items[0].id;
                trackEntity('purchaseOrder', poId);

                // 1. Valid partial receipt: 12 units
                const receivePartial = await PurchaseOrderService.receiveItems(poId, [
                    { itemId: poItemId, quantity: 12 },
                ]);
                expect(receivePartial.success).toBe(true);
                expect(receivePartial.data!.status).toBe('PARTIAL');
                expect(receivePartial.data!.items[0].receivedQty).toBe(12);

                let inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
                expect(inv?.quantity).toBe(22); // 10 + 12

                // 2. Over-receipt attempt: 10 more units (12 + 10 = 22 > 20) -> REJECTED
                const receiveOver = await PurchaseOrderService.receiveItems(poId, [
                    { itemId: poItemId, quantity: 10 },
                ]);
                expect(receiveOver.success).toBe(false);
                expect(receiveOver.error).toContain('exceeds ordered quantity');

                inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
                expect(inv?.quantity).toBe(22); // Unchanged

                // 3. Fulfill exact remaining: 8 units (12 + 8 = 20) -> SUCCESS, status RECEIVED
                const receiveFull = await PurchaseOrderService.receiveItems(poId, [
                    { itemId: poItemId, quantity: 8 },
                ]);
                expect(receiveFull.success).toBe(true);
                expect(receiveFull.data!.status).toBe('RECEIVED');
                expect(receiveFull.data!.items[0].receivedQty).toBe(20);

                inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
                expect(inv?.quantity).toBe(30); // 22 + 8

                // 4. Attempt to receive more on already fulfilled PO -> REJECTED
                const receiveExtra = await PurchaseOrderService.receiveItems(poId, [
                    { itemId: poItemId, quantity: 1 },
                ]);
                expect(receiveExtra.success).toBe(false);
                expect(receiveExtra.error).toContain('exceeds ordered quantity');
            });

            it('CH-M4-PO-4: Attempting to receive items for a cancelled purchase order is blocked', async () => {
                const prodRes = await ProductService.create({
                    sku: generateSku('PO-BOUND-4'),
                    name: 'Cancelled PO Item',
                    price: 40.0,
                    cost: 20.0,
                    categoryId: testCategoryId,
                    supplierId: testSupplierId,
                    initialStock: 5,
                });
                const prodId = prodRes.data!.id;
                trackEntity('product', prodId);

                const poRes = await PurchaseOrderService.create({
                    supplierId: testSupplierId,
                    items: [{ productId: prodId, quantity: 10, unitCost: 20.0 }],
                });
                const poId = poRes.data!.id;
                const poItemId = poRes.data!.items[0].id;
                trackEntity('purchaseOrder', poId);

                // Cancel the PO
                const cancelRes = await PurchaseOrderService.cancel(poId);
                expect(cancelRes.success).toBe(true);
                expect(cancelRes.data!.status).toBe('CANCELLED');

                // Attempt to receive
                const receiveCancelled = await PurchaseOrderService.receiveItems(poId, [
                    { itemId: poItemId, quantity: 5 },
                ]);
                expect(receiveCancelled.success).toBe(false);
                expect(receiveCancelled.error).toContain('Cannot receive items for a cancelled purchase order');

                // Stock unchanged
                const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
                expect(inv?.quantity).toBe(5);
            });
        });
    });
}
