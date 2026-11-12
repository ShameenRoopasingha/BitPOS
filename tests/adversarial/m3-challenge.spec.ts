// M3 Adversarial & Empirical Challenge Suite
// Exhaustively stress-tests:
// 1. Overselling Guard (Single-line, duplicate-line aggregation, multi-product atomicity, batch FIFO/FEFO)
// 2. Non-Batch Stock Recalculation (Preservation of non-batch quantity, lookup flexibility, batch sync)
// 3. Batch Defect Processing (Active supplier return, no-supplier rejection, soft-deleted supplier rejection, dump action, bounds)
// 4. Multi-Step Transaction Rollback & Database Atomicity (Sale rollback, Return rollback, Supplier Return rollback, PO receipt rollback)

import '../e2e/bootstrap';
import { describe, it, expect, afterAll } from '../e2e/runner';
import { prisma, trackEntity, generateEmail, generateSku, ensureAuthenticatedUser, cleanupTrackedEntities } from '../e2e/harness';
import { ProductService } from '../../src/main/services/product.service';
import { CategoryService } from '../../src/main/services/category.service';
import { SupplierService } from '../../src/main/services/supplier.service';
import { InventoryService } from '../../src/main/services/inventory.service';
import { SaleService } from '../../src/main/services/sale.service';
import { ReturnService } from '../../src/main/services/return.service';
import { SupplierReturnService } from '../../src/main/services/supplierReturn.service';
import { PurchaseOrderService } from '../../src/main/services/purchaseOrder.service';

export function registerM3ChallengeTests(): void {
    let cachedCategoryId: string | null = null;

    async function getTestCategory(): Promise<string> {
        await ensureAuthenticatedUser();
        if (cachedCategoryId) {
            const exists = await prisma.category.findUnique({ where: { id: cachedCategoryId } });
            if (exists && !exists.deletedAt) return cachedCategoryId;
        }
        const catRes = await CategoryService.create({ name: `M3_Cat_${Date.now()}_${Math.floor(Math.random() * 10000)}` });
        if (catRes.success && catRes.data) {
            cachedCategoryId = catRes.data.id;
            trackEntity('category', cachedCategoryId);
            return cachedCategoryId;
        }
        const fallback = await prisma.category.findFirst({ where: { deletedAt: null } });
        if (fallback) return fallback.id;
        throw new Error('Failed to create or find test category');
    }

    // =================================================================
    // SECTION 1: OVERSELLING GUARD & MULTI-LINE ATOMICITY
    // =================================================================
    describe('1. Overselling Guard & Stock Availability Validations', () => {
        it('CH-M3-OS1: Attempt to sell quantity > available stock must fail, preserve stock, and create 0 sales', async () => {
            const catId = await getTestCategory();
            const initialStock = 15;
            const prodRes = await ProductService.create({
                sku: generateSku('M3-OS1'),
                name: 'Oversell Single Item Test',
                price: 20.0,
                cost: 10.0,
                categoryId: catId,
                initialStock,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            // Verify baseline inventory
            const invBefore = await prisma.inventory.findFirst({ where: { productId: prodId, deletedAt: null } });
            expect(invBefore?.quantity).toBe(initialStock);

            // Count sales before
            const salesBefore = await prisma.sale.count();
            const saleItemsBefore = await prisma.saleItem.count({ where: { productId: prodId } });

            // Attempt to sell 16 items (16 > 15)
            const saleRes = await SaleService.create({
                items: [{ productId: prodId, quantity: 16, price: 20.0 }],
                tax: 0,
                paymentType: 'CASH',
            });

            // Must fail with clear error message
            expect(saleRes.success).toBe(false);
            expect(saleRes.error).toContain('Insufficient stock');
            expect(saleRes.error).toContain('Available: 15');
            expect(saleRes.error).toContain('Requested: 16');

            // Empirically verify database state: stock MUST NOT be changed
            const invAfter = await prisma.inventory.findFirst({ where: { productId: prodId, deletedAt: null } });
            expect(invAfter?.quantity).toBe(initialStock);

            // 0 sale records created
            const salesAfter = await prisma.sale.count();
            const saleItemsAfter = await prisma.saleItem.count({ where: { productId: prodId } });
            expect(salesAfter).toBe(salesBefore);
            expect(saleItemsAfter).toBe(saleItemsBefore);
        });

        it('CH-M3-OS2: Cart with duplicate lines for same product where individual lines < stock but sum > stock must fail', async () => {
            const catId = await getTestCategory();
            const initialStock = 20;
            const prodRes = await ProductService.create({
                sku: generateSku('M3-OS2'),
                name: 'Oversell Duplicate Lines Test',
                price: 30.0,
                cost: 15.0,
                categoryId: catId,
                initialStock,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            const salesBefore = await prisma.sale.count();

            // Line 1: qty 12 (< 20), Line 2: qty 12 (< 20). Total = 24 > 20
            const saleRes = await SaleService.create({
                items: [
                    { productId: prodId, quantity: 12, price: 30.0 },
                    { productId: prodId, quantity: 12, price: 30.0 },
                ],
                tax: 0,
                paymentType: 'CASH',
            });

            // Must fail before mutation
            expect(saleRes.success).toBe(false);
            expect(saleRes.error).toContain('Insufficient stock');
            expect(saleRes.error).toContain('Available: 20');
            expect(saleRes.error).toContain('Requested: 24');

            // Stock remains exactly 20
            const invAfter = await prisma.inventory.findFirst({ where: { productId: prodId, deletedAt: null } });
            expect(invAfter?.quantity).toBe(initialStock);

            // 0 sales created
            const salesAfter = await prisma.sale.count();
            expect(salesAfter).toBe(salesBefore);
        });

        it('CH-M3-OS3: Multi-product cart where first item has stock but second oversells leaves both stocks intact', async () => {
            const catId = await getTestCategory();
            const prodResA = await ProductService.create({
                sku: generateSku('M3-OS3A'),
                name: 'Product A (Stock 10)',
                price: 10.0,
                cost: 5.0,
                categoryId: catId,
                initialStock: 10,
            });
            const prodResB = await ProductService.create({
                sku: generateSku('M3-OS3B'),
                name: 'Product B (Stock 5)',
                price: 15.0,
                cost: 8.0,
                categoryId: catId,
                initialStock: 5,
            });
            expect(prodResA.success).toBe(true);
            expect(prodResB.success).toBe(true);
            const prodIdA = prodResA.data!.id;
            const prodIdB = prodResB.data!.id;
            trackEntity('product', prodIdA);
            trackEntity('product', prodIdB);

            // Attempt to buy: 5 of A (valid, 5 <= 10) AND 8 of B (invalid, 8 > 5)
            const saleRes = await SaleService.create({
                items: [
                    { productId: prodIdA, quantity: 5, price: 10.0 },
                    { productId: prodIdB, quantity: 8, price: 15.0 },
                ],
                tax: 0,
                paymentType: 'CARD',
            });

            expect(saleRes.success).toBe(false);
            expect(saleRes.error).toContain('Insufficient stock');
            expect(saleRes.error).toContain('Available: 5');
            expect(saleRes.error).toContain('Requested: 8');

            // Verify neither stock was decremented
            const invA = await prisma.inventory.findFirst({ where: { productId: prodIdA } });
            const invB = await prisma.inventory.findFirst({ where: { productId: prodIdB } });
            expect(invA?.quantity).toBe(10);
            expect(invB?.quantity).toBe(5);
        });

        it('CH-M3-OS4: Boundary check: Exact-stock sale succeeds; subsequent sale from 0 stock fails immediately', async () => {
            const catId = await getTestCategory();
            const prodRes = await ProductService.create({
                sku: generateSku('M3-OS4'),
                name: 'Boundary Exact Stock Product',
                price: 12.0,
                cost: 6.0,
                categoryId: catId,
                initialStock: 10,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            // Sell exactly 10
            const saleRes1 = await SaleService.create({
                items: [{ productId: prodId, quantity: 10, price: 12.0 }],
                tax: 0,
                paymentType: 'CASH',
            });
            expect(saleRes1.success).toBe(true);
            trackEntity('sale', saleRes1.data!.id);

            // Verify stock is now 0
            const inv1 = await prisma.inventory.findFirst({ where: { productId: prodId } });
            expect(inv1?.quantity).toBe(0);

            // Attempt to sell 1 more from 0 stock
            const saleRes2 = await SaleService.create({
                items: [{ productId: prodId, quantity: 1, price: 12.0 }],
                tax: 0,
                paymentType: 'CASH',
            });
            expect(saleRes2.success).toBe(false);
            expect(saleRes2.error).toContain('Insufficient stock');
            expect(saleRes2.error).toContain('Available: 0');

            // Stock stays 0
            const inv2 = await prisma.inventory.findFirst({ where: { productId: prodId } });
            expect(inv2?.quantity).toBe(0);
        });

        it('CH-M3-OS5: Batch FIFO/FEFO synchronization decrements earliest batch first and transitions empty to OUT_OF_STOCK', async () => {
            const catId = await getTestCategory();
            const prodRes = await ProductService.create({
                sku: generateSku('M3-OS5'),
                name: 'Batch Synchronized Product',
                price: 50.0,
                cost: 25.0,
                categoryId: catId,
                initialStock: 0,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
            expect(inv).toBeDefined();

            // Create Batch 1 (expires sooner)
            const expiry1 = new Date();
            expiry1.setDate(expiry1.getDate() + 30);
            const batch1 = await prisma.inventoryBatch.create({
                data: {
                    inventoryId: inv!.id,
                    batchNo: 'B-EARLY-01',
                    quantity: 5,
                    expiryDate: expiry1,
                    status: 'GOOD',
                },
            });
            trackEntity('inventoryBatch', batch1.id);

            // Create Batch 2 (expires later)
            const expiry2 = new Date();
            expiry2.setDate(expiry2.getDate() + 90);
            const batch2 = await prisma.inventoryBatch.create({
                data: {
                    inventoryId: inv!.id,
                    batchNo: 'B-LATER-02',
                    quantity: 10,
                    expiryDate: expiry2,
                    status: 'GOOD',
                },
            });
            trackEntity('inventoryBatch', batch2.id);

            // Sync parent inventory quantity to 15
            await InventoryService.recalculateTotalQuantity(inv!.id);
            const invSynced = await prisma.inventory.findUnique({ where: { id: inv!.id } });
            expect(invSynced?.quantity).toBe(15);

            // Sell 8 items: 5 from Batch 1 (depleted), 3 from Batch 2 (7 remaining)
            const saleRes = await SaleService.create({
                items: [{ productId: prodId, quantity: 8, price: 50.0 }],
                tax: 0,
                paymentType: 'CASH',
            });
            expect(saleRes.success).toBe(true);
            trackEntity('sale', saleRes.data!.id);

            // Verify Batch 1 depleted & status OUT_OF_STOCK
            const b1After = await prisma.inventoryBatch.findUnique({ where: { id: batch1.id } });
            expect(b1After?.quantity).toBe(0);
            expect(b1After?.status).toBe('OUT_OF_STOCK');

            // Verify Batch 2 decremented to 7 & status GOOD
            const b2After = await prisma.inventoryBatch.findUnique({ where: { id: batch2.id } });
            expect(b2After?.quantity).toBe(7);
            expect(b2After?.status).toBe('GOOD');

            // Verify Parent inventory is 7
            const invFinal = await prisma.inventory.findUnique({ where: { id: inv!.id } });
            expect(invFinal?.quantity).toBe(7);

            // Subsequent attempt to buy 8 (available is 7) must fail
            const oversellRes = await SaleService.create({
                items: [{ productId: prodId, quantity: 8, price: 50.0 }],
                tax: 0,
                paymentType: 'CASH',
            });
            expect(oversellRes.success).toBe(false);
            expect(oversellRes.error).toContain('Insufficient stock');
            expect(oversellRes.error).toContain('Available: 7');
        });

        it('CH-M3-OS6: Attempting to sell zero or negative quantity is cleanly rejected', async () => {
            const catId = await getTestCategory();
            const prodRes = await ProductService.create({
                sku: generateSku('M3-OS6'),
                name: 'Negative Qty Product',
                price: 15.0,
                cost: 8.0,
                categoryId: catId,
                initialStock: 25,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            // Quantity 0
            const resZero = await SaleService.create({
                items: [{ productId: prodId, quantity: 0, price: 15.0 }],
                tax: 0,
                paymentType: 'CASH',
            });
            expect(resZero.success).toBe(false);
            expect(resZero.error).toContain('Invalid item quantity');

            // Negative quantity
            const resNeg = await SaleService.create({
                items: [{ productId: prodId, quantity: -4, price: 15.0 }],
                tax: 0,
                paymentType: 'CASH',
            });
            expect(resNeg.success).toBe(false);
            expect(resNeg.error).toContain('Invalid item quantity');

            // Stock unaffected
            const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
            expect(inv?.quantity).toBe(25);
        });
    });

    // =================================================================
    // SECTION 2: NON-BATCH STOCK RECALCULATION INTEGRITY
    // =================================================================
    describe('2. Non-Batch Stock Recalculation Integrity', () => {
        it('CH-M3-RC1: Product without batches preserves initialStock on recalculateTotalQuantity (does NOT wipe to 0)', async () => {
            const catId = await getTestCategory();
            const initialStock = 50;
            const prodRes = await ProductService.create({
                sku: generateSku('M3-RC1'),
                name: 'Non-Batch Preservation Product',
                price: 45.0,
                cost: 20.0,
                categoryId: catId,
                initialStock,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
            expect(inv).toBeDefined();
            expect(inv?.quantity).toBe(initialStock);

            // Verify 0 batches exist
            const batchCount = await prisma.inventoryBatch.count({ where: { inventoryId: inv!.id, deletedAt: null } });
            expect(batchCount).toBe(0);

            // Execute recalculateTotalQuantity
            const recalculatedQty = await InventoryService.recalculateTotalQuantity(inv!.id);
            expect(recalculatedQty).toBe(initialStock);

            // Verify database record has NOT been wiped to 0
            const invAfter = await prisma.inventory.findUnique({ where: { id: inv!.id } });
            expect(invAfter?.quantity).toBe(initialStock);
            expect(invAfter?.quantity).not.toBe(0);
        });

        it('CH-M3-RC2: recalculateTotalQuantity accepts productId or inventoryId interchangeably', async () => {
            const catId = await getTestCategory();
            const prodRes = await ProductService.create({
                sku: generateSku('M3-RC2'),
                name: 'Flexible Recalculate Identifier',
                price: 35.0,
                cost: 18.0,
                categoryId: catId,
                initialStock: 75,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
            expect(inv).toBeDefined();

            // Recalculate using inventoryId
            const resByInvId = await InventoryService.recalculateTotalQuantity(inv!.id);
            expect(resByInvId).toBe(75);

            // Recalculate using productId
            const resByProdId = await InventoryService.recalculateTotalQuantity(prodId);
            expect(resByProdId).toBe(75);

            const invCheck = await prisma.inventory.findUnique({ where: { id: inv!.id } });
            expect(invCheck?.quantity).toBe(75);
        });

        it('CH-M3-RC3: Non-batch stock increment via updateStock preserves new stock upon recalculation', async () => {
            const catId = await getTestCategory();
            const prodRes = await ProductService.create({
                sku: generateSku('M3-RC3'),
                name: 'Non-Batch Stock Update Product',
                price: 15.0,
                cost: 7.0,
                categoryId: catId,
                initialStock: 30,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            // Update stock without batch info: +20
            const updateRes = await InventoryService.updateStock(prodId, 20);
            expect(updateRes.success).toBe(true);
            expect(updateRes.data?.quantity).toBe(50);

            // Recalculate again: must still be 50
            const recalculated = await InventoryService.recalculateTotalQuantity(prodId);
            expect(recalculated).toBe(50);

            const invDb = await prisma.inventory.findFirst({ where: { productId: prodId } });
            expect(invDb?.quantity).toBe(50);
        });

        it('CH-M3-RC4: Batch-tracked product recalculation accurately sums only active batches and corrects out-of-sync parent', async () => {
            const catId = await getTestCategory();
            const prodRes = await ProductService.create({
                sku: generateSku('M3-RC4'),
                name: 'Multi-Batch Status Product',
                price: 60.0,
                cost: 30.0,
                categoryId: catId,
                initialStock: 0,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });

            // Batch 1: GOOD, qty 20
            const b1 = await prisma.inventoryBatch.create({
                data: { inventoryId: inv!.id, batchNo: 'B-GOOD-1', quantity: 20, status: 'GOOD' },
            });
            trackEntity('inventoryBatch', b1.id);

            // Batch 2: EXPIRING_SOON, qty 15
            const b2 = await prisma.inventoryBatch.create({
                data: { inventoryId: inv!.id, batchNo: 'B-EXP-SOON-2', quantity: 15, status: 'EXPIRING_SOON' },
            });
            trackEntity('inventoryBatch', b2.id);

            // Batch 3: EXPIRED, qty 10 (should be excluded from active stock)
            const b3 = await prisma.inventoryBatch.create({
                data: { inventoryId: inv!.id, batchNo: 'B-EXPIRED-3', quantity: 10, status: 'EXPIRED' },
            });
            trackEntity('inventoryBatch', b3.id);

            // Batch 4: DEFECTIVE, qty 5 (should be excluded from active stock)
            const b4 = await prisma.inventoryBatch.create({
                data: { inventoryId: inv!.id, batchNo: 'B-DEFECT-4', quantity: 5, status: 'DEFECTIVE' },
            });
            trackEntity('inventoryBatch', b4.id);

            // Artificially corrupt parent quantity to 999 to test self-healing
            await prisma.inventory.update({ where: { id: inv!.id }, data: { quantity: 999 } });

            // Recalculate: expected active sum = 20 + 15 = 35
            const recalculated = await InventoryService.recalculateTotalQuantity(inv!.id);
            expect(recalculated).toBe(35);

            const invDb = await prisma.inventory.findUnique({ where: { id: inv!.id } });
            expect(invDb?.quantity).toBe(35);
        });
    });

    // =================================================================
    // SECTION 3: BATCH DEFECT PROCESSING & SUPPLIER VERIFICATION
    // =================================================================
    describe('3. Batch Defect Processing & Supplier Verification', () => {
        it('CH-M3-DF1: Process defect with RETURN action on product with active supplier decrements batch and logs SRT supplier return', async () => {
            const catId = await getTestCategory();

            // 1. Create active supplier
            const supRes = await SupplierService.create({
                name: 'Active Pharma Supplier',
                company: 'PharmaCorp Ltd',
                email: generateEmail('pharma-sup'),
                phone: '+1-555-1234',
            });
            expect(supRes.success).toBe(true);
            const supplierId = supRes.data!.id;
            trackEntity('supplier', supplierId);

            // 2. Create product with supplier assigned
            const prodRes = await ProductService.create({
                sku: generateSku('M3-DF1'),
                name: 'Defect Returnable Product',
                price: 100.0,
                cost: 60.0,
                categoryId: catId,
                supplierId,
                initialStock: 0,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });

            // 3. Create batch with qty 30
            const batch = await prisma.inventoryBatch.create({
                data: {
                    inventoryId: inv!.id,
                    batchNo: 'DF-BATCH-01',
                    quantity: 30,
                    status: 'GOOD',
                },
            });
            trackEntity('inventoryBatch', batch.id);

            await InventoryService.recalculateTotalQuantity(inv!.id);

            // 4. Process defect with RETURN action (qty 10)
            const defectRes = await InventoryService.processBatchDefect(
                batch.id,
                'RETURN',
                10,
                'Damaged seals on shipping containers'
            );
            expect(defectRes.success).toBe(true);
            expect(defectRes.data).toBe(true);

            // 5. Verify batch quantity decremented to 20
            const batchAfter = await prisma.inventoryBatch.findUnique({ where: { id: batch.id } });
            expect(batchAfter?.quantity).toBe(20);

            // 6. Verify parent inventory decremented to 20
            const invAfter = await prisma.inventory.findUnique({ where: { id: inv!.id } });
            expect(invAfter?.quantity).toBe(20);

            // 7. Verify SupplierReturn record created
            const supReturns = await prisma.supplierReturn.findMany({
                where: { supplierId },
                include: { items: true },
            });
            expect(supReturns.length).toBeGreaterThan(0);
            const latestReturn = supReturns[supReturns.length - 1];
            trackEntity('supplierReturn', latestReturn.id);

            expect(latestReturn.returnNumber.startsWith('SRT-')).toBe(true);
            expect(latestReturn.status).toBe('COMPLETED');
            expect(latestReturn.subtotal).toBe(600.0); // 10 * 60.0 cost
            expect(latestReturn.items.length).toBe(1);
            expect(latestReturn.items[0].productId).toBe(prodId);
            expect(latestReturn.items[0].quantity).toBe(10);
            expect(latestReturn.items[0].batchNo).toBe('DF-BATCH-01');
        });

        it('CH-M3-DF2: Process defect with RETURN action on product without supplier fails cleanly with no batch modification', async () => {
            const catId = await getTestCategory();

            // Product created with NO supplier
            const prodRes = await ProductService.create({
                sku: generateSku('M3-DF2'),
                name: 'No Supplier Product',
                price: 25.0,
                cost: 12.0,
                categoryId: catId,
                initialStock: 0,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });

            const batch = await prisma.inventoryBatch.create({
                data: {
                    inventoryId: inv!.id,
                    batchNo: 'DF-NO-SUP-02',
                    quantity: 20,
                    status: 'GOOD',
                },
            });
            trackEntity('inventoryBatch', batch.id);
            await InventoryService.recalculateTotalQuantity(inv!.id);

            const countReturnsBefore = await prisma.supplierReturn.count();

            // Attempt RETURN action
            const defectRes = await InventoryService.processBatchDefect(
                batch.id,
                'RETURN',
                5,
                'Cracked bottle'
            );

            // Must fail cleanly
            expect(defectRes.success).toBe(false);
            expect(defectRes.error).toContain('Cannot return product with no active supplier assigned');

            // Batch quantity MUST remain 20
            const batchAfter = await prisma.inventoryBatch.findUnique({ where: { id: batch.id } });
            expect(batchAfter?.quantity).toBe(20);

            // Parent inventory MUST remain 20
            const invAfter = await prisma.inventory.findUnique({ where: { id: inv!.id } });
            expect(invAfter?.quantity).toBe(20);

            // 0 supplier returns created
            const countReturnsAfter = await prisma.supplierReturn.count();
            expect(countReturnsAfter).toBe(countReturnsBefore);
        });

        it('CH-M3-DF3: Process defect with RETURN action on product with soft-deleted supplier fails cleanly', async () => {
            const catId = await getTestCategory();

            const supRes = await SupplierService.create({
                name: 'Supplier To Be Soft Deleted',
                email: generateEmail('soft-del-sup'),
            });
            expect(supRes.success).toBe(true);
            const supplierId = supRes.data!.id;
            trackEntity('supplier', supplierId);

            const prodRes = await ProductService.create({
                sku: generateSku('M3-DF3'),
                name: 'Product With Soft-Deleted Supplier',
                price: 40.0,
                cost: 20.0,
                categoryId: catId,
                supplierId,
                initialStock: 0,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
            const batch = await prisma.inventoryBatch.create({
                data: {
                    inventoryId: inv!.id,
                    batchNo: 'DF-SOFT-DEL-03',
                    quantity: 15,
                    status: 'GOOD',
                },
            });
            trackEntity('inventoryBatch', batch.id);
            await InventoryService.recalculateTotalQuantity(inv!.id);

            // Soft-delete the supplier directly in DB
            await prisma.supplier.update({
                where: { id: supplierId },
                data: { deletedAt: new Date(), isActive: false },
            });

            // Attempt defect RETURN
            const defectRes = await InventoryService.processBatchDefect(
                batch.id,
                'RETURN',
                5,
                'Defective electronics'
            );

            expect(defectRes.success).toBe(false);
            expect(defectRes.error).toContain('Cannot return product with no active supplier assigned');

            // Batch unaffected
            const batchAfter = await prisma.inventoryBatch.findUnique({ where: { id: batch.id } });
            expect(batchAfter?.quantity).toBe(15);
        });

        it('CH-M3-DF4: Defect DUMP action does not require supplier and reduces batch & inventory without logging return', async () => {
            const catId = await getTestCategory();

            const prodRes = await ProductService.create({
                sku: generateSku('M3-DF4'),
                name: 'Product For Dumping',
                price: 15.0,
                cost: 8.0,
                categoryId: catId,
                initialStock: 0,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
            const batch = await prisma.inventoryBatch.create({
                data: {
                    inventoryId: inv!.id,
                    batchNo: 'DF-DUMP-04',
                    quantity: 20,
                    status: 'GOOD',
                },
            });
            trackEntity('inventoryBatch', batch.id);
            await InventoryService.recalculateTotalQuantity(inv!.id);

            const supReturnsBefore = await prisma.supplierReturn.count();

            // Process DUMP action
            const dumpRes = await InventoryService.processBatchDefect(
                batch.id,
                'DUMP',
                8,
                'Expired food item dumped in bin'
            );
            expect(dumpRes.success).toBe(true);
            expect(dumpRes.data).toBe(true);

            // Batch decremented to 12
            const batchAfter = await prisma.inventoryBatch.findUnique({ where: { id: batch.id } });
            expect(batchAfter?.quantity).toBe(12);

            // Parent inventory decremented to 12
            const invAfter = await prisma.inventory.findUnique({ where: { id: inv!.id } });
            expect(invAfter?.quantity).toBe(12);

            // No supplier return created
            const supReturnsAfter = await prisma.supplierReturn.count();
            expect(supReturnsAfter).toBe(supReturnsBefore);
        });

        it('CH-M3-DF5: Defect quantity boundary validation (<= 0 or > batch quantity) fails without mutating state', async () => {
            const catId = await getTestCategory();

            const prodRes = await ProductService.create({
                sku: generateSku('M3-DF5'),
                name: 'Defect Bounds Product',
                price: 30.0,
                cost: 15.0,
                categoryId: catId,
                initialStock: 0,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
            const batch = await prisma.inventoryBatch.create({
                data: {
                    inventoryId: inv!.id,
                    batchNo: 'DF-BOUNDS-05',
                    quantity: 10,
                    status: 'GOOD',
                },
            });
            trackEntity('inventoryBatch', batch.id);

            // Qty 0
            const resZero = await InventoryService.processBatchDefect(batch.id, 'DUMP', 0, 'Zero qty');
            expect(resZero.success).toBe(false);
            expect(resZero.error).toContain('Quantity must be greater than zero');

            // Qty negative
            const resNeg = await InventoryService.processBatchDefect(batch.id, 'DUMP', -3, 'Negative qty');
            expect(resNeg.success).toBe(false);
            expect(resNeg.error).toContain('Quantity must be greater than zero');

            // Qty exceeds batch (15 > 10)
            const resExcess = await InventoryService.processBatchDefect(batch.id, 'DUMP', 15, 'Excess qty');
            expect(resExcess.success).toBe(false);
            expect(resExcess.error).toContain('Cannot process more than batch quantity');

            // Batch unchanged
            const batchAfter = await prisma.inventoryBatch.findUnique({ where: { id: batch.id } });
            expect(batchAfter?.quantity).toBe(10);
        });
    });

    // =================================================================
    // SECTION 4: MULTI-STEP TRANSACTION ROLLBACK & DATABASE ATOMICITY
    // =================================================================
    describe('4. Multi-Step Transaction Rollback & Database Atomicity', () => {
        it('CH-M3-RB1: Sale rollback: Downstream failure during inventory deduction completely rolls back Sale and SaleItems', async () => {
            const catId = await getTestCategory();
            const initialStock = 25;
            const prodRes = await ProductService.create({
                sku: generateSku('M3-RB1'),
                name: 'Rollback Sale Product',
                price: 40.0,
                cost: 20.0,
                categoryId: catId,
                initialStock,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            const salesBefore = await prisma.sale.count();
            const saleItemsBefore = await prisma.saleItem.count();

            // Intercept prisma.$transaction to simulate an error in step 6 (inventory deduction)
            // after tx.sale.create has already executed inside the interactive transaction
            const originalTransaction = prisma.$transaction.bind(prisma);
            let intercepted = false;

            (prisma as any).$transaction = async function (arg: any, options?: any) {
                if (typeof arg === 'function') {
                    return originalTransaction(async (tx: any) => {
                        const originalInventoryUpdate = tx.inventory.update.bind(tx.inventory);
                        tx.inventory.update = async (params: any) => {
                            if (params.data && params.where?.id) {
                                intercepted = true;
                                throw new Error('SIMULATED_CRASH_DURING_INVENTORY_DEDUCTION');
                            }
                            return originalInventoryUpdate(params);
                        };
                        return arg(tx);
                    }, options);
                }
                return originalTransaction(arg, options);
            };

            try {
                const saleRes = await SaleService.create({
                    items: [{ productId: prodId, quantity: 5, price: 40.0 }],
                    tax: 0,
                    paymentType: 'CASH',
                });

                expect(saleRes.success).toBe(false);
                expect(saleRes.error).toContain('SIMULATED_CRASH_DURING_INVENTORY_DEDUCTION');
                expect(intercepted).toBe(true);

                // ATOMICITY EMPIRICAL VERIFICATION:
                // 1. Sale count must NOT increase (tx.sale.create was rolled back)
                const salesAfter = await prisma.sale.count();
                expect(salesAfter).toBe(salesBefore);

                // 2. SaleItem count must NOT increase
                const saleItemsAfter = await prisma.saleItem.count();
                expect(saleItemsAfter).toBe(saleItemsBefore);

                // 3. No SaleItem exists for this productId
                const orphanItems = await prisma.saleItem.findMany({ where: { productId: prodId } });
                expect(orphanItems.length).toBe(0);

                // 4. Product inventory remains untouched
                const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
                expect(inv?.quantity).toBe(initialStock);
            } finally {
                (prisma as any).$transaction = originalTransaction;
            }
        });

        it('CH-M3-RB2: Return rollback: Downstream failure during sale status update completely rolls back Return and ReturnItems', async () => {
            const catId = await getTestCategory();

            // 1. Create product and successful sale first
            const prodRes = await ProductService.create({
                sku: generateSku('M3-RB2'),
                name: 'Rollback Return Product',
                price: 30.0,
                cost: 15.0,
                categoryId: catId,
                initialStock: 20,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            const saleRes = await SaleService.create({
                items: [{ productId: prodId, quantity: 4, price: 30.0 }],
                tax: 0,
                paymentType: 'CASH',
            });
            expect(saleRes.success).toBe(true);
            const saleId = saleRes.data!.id;
            trackEntity('sale', saleId);

            // Stock is now 20 - 4 = 16
            const invBeforeReturn = await prisma.inventory.findFirst({ where: { productId: prodId } });
            expect(invBeforeReturn?.quantity).toBe(16);

            const returnsBefore = await prisma.return.count();
            const returnItemsBefore = await prisma.returnItem.count();

            // 2. Intercept prisma.$transaction in ReturnService to fail at tx.sale.update (after return & items created)
            const originalTransaction = prisma.$transaction.bind(prisma);
            let intercepted = false;

            (prisma as any).$transaction = async function (arg: any, options?: any) {
                if (typeof arg === 'function') {
                    return originalTransaction(async (tx: any) => {
                        const originalSaleUpdate = tx.sale.update.bind(tx.sale);
                        tx.sale.update = async (params: any) => {
                            if (params.where?.id === saleId) {
                                intercepted = true;
                                throw new Error('SIMULATED_CRASH_DURING_SALE_STATUS_UPDATE');
                            }
                            return originalSaleUpdate(params);
                        };
                        return arg(tx);
                    }, options);
                }
                return originalTransaction(arg, options);
            };

            try {
                const returnRes = await ReturnService.create({
                    saleId,
                    items: [{ productId: prodId, quantity: 2, price: 30.0 }],
                    tax: 0,
                });

                expect(returnRes.success).toBe(false);
                expect(returnRes.error).toContain('SIMULATED_CRASH_DURING_SALE_STATUS_UPDATE');
                expect(intercepted).toBe(true);

                // ATOMICITY VERIFICATION:
                // 1. Return record was rolled back
                const returnsAfter = await prisma.return.count();
                expect(returnsAfter).toBe(returnsBefore);

                // 2. ReturnItem records rolled back
                const returnItemsAfter = await prisma.returnItem.count();
                expect(returnItemsAfter).toBe(returnItemsBefore);

                // 3. Inventory quantity NOT restored (remains 16, not 18)
                const invAfter = await prisma.inventory.findFirst({ where: { productId: prodId } });
                expect(invAfter?.quantity).toBe(16);

                // 4. Sale status remains 'COMPLETED' (not changed to 'PARTIALLY_RETURNED')
                const saleDb = await prisma.sale.findUnique({ where: { id: saleId } });
                expect(saleDb?.status).toBe('COMPLETED');
            } finally {
                (prisma as any).$transaction = originalTransaction;
            }
        });

        it('CH-M3-RB3: Supplier Return rollback: Downstream failure during inventory deduction rolls back SupplierReturn record', async () => {
            const catId = await getTestCategory();

            const supRes = await SupplierService.create({
                name: 'Rollback Supplier',
                email: generateEmail('sup-rb3'),
            });
            expect(supRes.success).toBe(true);
            const supplierId = supRes.data!.id;
            trackEntity('supplier', supplierId);

            const prodRes = await ProductService.create({
                sku: generateSku('M3-RB3'),
                name: 'Rollback Supplier Return Product',
                price: 50.0,
                cost: 25.0,
                categoryId: catId,
                supplierId,
                initialStock: 30,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            const supReturnsBefore = await prisma.supplierReturn.count();

            // Intercept tx to crash during inventory update inside SupplierReturnService.create
            const originalTransaction = prisma.$transaction.bind(prisma);
            let intercepted = false;

            (prisma as any).$transaction = async function (arg: any, options?: any) {
                if (typeof arg === 'function') {
                    return originalTransaction(async (tx: any) => {
                        const originalInventoryUpdate = tx.inventory.update.bind(tx.inventory);
                        tx.inventory.update = async (params: any) => {
                            intercepted = true;
                            throw new Error('SIMULATED_CRASH_DURING_SUPPLIER_RETURN_STOCK_DEDUCTION');
                        };
                        return arg(tx);
                    }, options);
                }
                return originalTransaction(arg, options);
            };

            try {
                const supReturnRes = await SupplierReturnService.create({
                    supplierId,
                    reason: 'Defective shipment',
                    items: [{ productId: prodId, quantity: 5, cost: 25.0 }],
                });

                expect(supReturnRes.success).toBe(false);
                expect(supReturnRes.error).toContain('SIMULATED_CRASH_DURING_SUPPLIER_RETURN_STOCK_DEDUCTION');
                expect(intercepted).toBe(true);

                // SupplierReturn count unchanged
                const supReturnsAfter = await prisma.supplierReturn.count();
                expect(supReturnsAfter).toBe(supReturnsBefore);

                // Stock remains 30
                const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
                expect(inv?.quantity).toBe(30);
            } finally {
                (prisma as any).$transaction = originalTransaction;
            }
        });

        it('CH-M3-RB4: Purchase Order receive items rollback: Error during batch creation rolls back all inventory increments and PO status', async () => {
            const catId = await getTestCategory();

            const supRes = await SupplierService.create({
                name: 'PO Rollback Supplier',
                email: generateEmail('sup-po-rb4'),
            });
            expect(supRes.success).toBe(true);
            const supplierId = supRes.data!.id;
            trackEntity('supplier', supplierId);

            const prodRes = await ProductService.create({
                sku: generateSku('M3-RB4'),
                name: 'PO Rollback Product',
                price: 20.0,
                cost: 10.0,
                categoryId: catId,
                supplierId,
                initialStock: 10,
            });
            expect(prodRes.success).toBe(true);
            const prodId = prodRes.data!.id;
            trackEntity('product', prodId);

            // Create Purchase Order
            const poRes = await PurchaseOrderService.create({
                supplierId,
                items: [{ productId: prodId, quantity: 20, unitCost: 10.0 }],
            });
            expect(poRes.success).toBe(true);
            const poId = poRes.data!.id;
            trackEntity('purchaseOrder', poId);

            // Intercept tx to fail at tx.purchaseOrder.update when marking status
            const originalTransaction = prisma.$transaction.bind(prisma);
            let intercepted = false;

            (prisma as any).$transaction = async function (arg: any, options?: any) {
                if (typeof arg === 'function') {
                    return originalTransaction(async (tx: any) => {
                        const originalPoUpdate = tx.purchaseOrder.update.bind(tx.purchaseOrder);
                        tx.purchaseOrder.update = async (params: any) => {
                            intercepted = true;
                            throw new Error('SIMULATED_CRASH_DURING_PO_STATUS_FINALIZATION');
                        };
                        return arg(tx);
                    }, options);
                }
                return originalTransaction(arg, options);
            };

            try {
                const receiveRes = await PurchaseOrderService.receiveItems(poId, [
                    { itemId: poRes.data!.items[0].id, quantity: 20 },
                ]);

                expect(receiveRes.success).toBe(false);
                expect(receiveRes.error).toContain('SIMULATED_CRASH_DURING_PO_STATUS_FINALIZATION');
                expect(intercepted).toBe(true);

                // PO status remains DRAFT (not RECEIVED)
                const poDb = await prisma.purchaseOrder.findUnique({
                    where: { id: poId },
                    include: { items: true },
                });
                expect(poDb?.status).toBe('DRAFT');
                expect(poDb?.status).not.toBe('RECEIVED');
                expect(poDb?.items[0].receivedQty).toBe(0);

                // Inventory quantity remains initialStock (10, not 30)
                const inv = await prisma.inventory.findFirst({ where: { productId: prodId } });
                expect(inv?.quantity).toBe(10);
            } finally {
                (prisma as any).$transaction = originalTransaction;
            }
        });
    });
}
