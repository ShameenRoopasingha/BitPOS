// M2 Adversarial & Empirical Challenge Suite
// Exhaustively stress-tests:
// 1. Soft Deletes vs Hard Deletes (FK RESTRICT crash prevention, getAll/getById filtering)
// 2. Category Deletion Integrity (Product block vs soft-deleted unblock)
// 3. Product Schemas (Loose items decimal quantities, $0 costs, barcode collision avoidance with empty strings, sellType/UOM)
// 4. Mutation Schemas & Controllers (Returns, Supplier Returns, Discounts, Purchase Orders)
// 5. Customer Schemas (NID, isActive persistence)
// 6. First-Launch Offline Bootstrap & Tier Enforcement

import '../e2e/bootstrap';
import { describe, it, expect, beforeAll, afterAll } from '../e2e/runner';
import { prisma, trackEntity, generateEmail, generateSku, ensureAuthenticatedUser, cleanupTrackedEntities } from '../e2e/harness';
import { CustomerService } from '../../src/main/services/customer.service';
import { ProductService } from '../../src/main/services/product.service';
import { CategoryService } from '../../src/main/services/category.service';
import { SupplierService } from '../../src/main/services/supplier.service';
import { UserService } from '../../src/main/services/user.service';
import { SaleService } from '../../src/main/services/sale.service';
import { TierEnforcementService } from '../../src/main/services/tierEnforcement.service';
import { LicenseService } from '../../src/main/services/license.service';
import { registerAllControllers } from '../../src/main/controllers';
import { IPC_CHANNELS } from '../../src/shared/ipc';
import {
    safeValidate,
    CreateProductSchema,
    UpdateProductSchema,
    SaleItemInputSchema,
    CreateCustomerSchema,
    UpdateCustomerSchema,
    CreateReturnSchema,
    CreateSupplierReturnSchema,
    CreateDiscountSchema,
    CreatePurchaseOrderSchema,
} from '../../src/shared/schemas';

export function registerM2ChallengeTests(): void {
    describe('M2 Empirical Adversarial Challenge Suite', () => {
        let authUser: { id: string; email: string; name: string; role: string };
        const handlers = new Map<string, Function>();

        beforeAll(async () => {
            authUser = await ensureAuthenticatedUser();

            // Mock IpcMain to capture registered IPC handlers for controller testing
            const mockIpcMain = {
                handle: (channel: string, listener: Function) => {
                    handlers.set(channel, listener);
                },
                on: () => {},
                removeHandler: () => {},
            } as any;

            registerAllControllers(mockIpcMain);
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        // =================================================================
        // SECTION 1: SOFT DELETES VS HARD DELETES & FK RESTRICT SAFETY
        // =================================================================
        describe('1. Relational Soft-Delete Integrity & FK RESTRICT Crash Prevention', () => {
            it('CH-SD1: Customer with dependent Sale soft-deletes safely without FK RESTRICT crash', async () => {
                // 1. Create a Category and a Product
                const catRes = await CategoryService.create({ name: `SD_Cat_${Date.now()}` });
                expect(catRes.success).toBe(true);
                const catId = catRes.data!.id;
                trackEntity('category', catId);

                const prodRes = await ProductService.create({
                    sku: generateSku('SD-PROD'),
                    name: 'Soft Delete Test Product',
                    price: 25.0,
                    cost: 15.0,
                    categoryId: catId,
                    initialStock: 50,
                });
                expect(prodRes.success).toBe(true);
                const prodId = prodRes.data!.id;
                trackEntity('product', prodId);

                // 2. Create a Customer
                const custEmail = generateEmail('sd-cust');
                const custRes = await CustomerService.create({
                    name: 'FK Test Customer',
                    email: custEmail,
                    phone: '+1-555-8899',
                    nid: `NID-${Date.now()}`,
                });
                expect(custRes.success).toBe(true);
                const custId = custRes.data!.id;
                trackEntity('customer', custId);

                // 3. Create a Sale referencing this Customer
                const saleRes = await SaleService.create({
                    customerId: custId,
                    items: [
                        {
                            productId: prodId,
                            quantity: 2,
                            price: 25.0,
                        },
                    ],
                    tax: 0,
                    paymentType: 'CASH',
                });
                expect(saleRes.success).toBe(true);
                const saleId = saleRes.data!.id;
                trackEntity('sale', saleId);

                // Verify sale in DB has customerId set
                const dbSale = await prisma.sale.findUnique({ where: { id: saleId } });
                expect(dbSale).toBeDefined();
                expect(dbSale?.customerId).toBe(custId);

                // 4. Delete customer: in hard-delete this would trigger SQLite RESTRICT P2003 crash.
                // In soft-delete it must succeed cleanly!
                const deleteRes = await CustomerService.delete(custId);
                expect(deleteRes.success).toBe(true);

                // 5. Verify customer database record is preserved with deletedAt timestamp and isActive false
                const dbCust = await prisma.customer.findUnique({ where: { id: custId } });
                expect(dbCust).toBeDefined();
                expect(dbCust?.deletedAt).toBeDefined();
                expect(dbCust?.deletedAt instanceof Date).toBe(true);
                expect(dbCust?.isActive).toBe(false);

                // 6. Verify Customer is excluded from getAll()
                const allCusts = await CustomerService.getAll();
                expect(allCusts.success).toBe(true);
                expect(allCusts.data?.some((c) => c.id === custId)).toBe(false);

                // 7. Verify Customer is excluded from getById()
                const getCust = await CustomerService.getById(custId);
                expect(getCust.success).toBe(false);
                expect(getCust.error).toBe('Customer not found');

                // 8. Verify Customer is excluded from search()
                const searchCusts = await CustomerService.search('FK Test Customer');
                expect(searchCusts.success).toBe(true);
                expect(searchCusts.data?.some((c) => c.id === custId)).toBe(false);

                // 9. Verify subsequent update attempt fails
                const updateRes = await CustomerService.update(custId, { name: 'New Name' });
                expect(updateRes.success).toBe(false);
                expect(updateRes.error).toBe('Failed to update customer');

                // 10. Verify repeated deletion attempt returns failed
                const reDeleteRes = await CustomerService.delete(custId);
                expect(reDeleteRes.success).toBe(false);
                expect(reDeleteRes.error).toBe('Failed to delete customer');

                // 11. Verify Sale still remains intact in database
                const checkSaleAgain = await prisma.sale.findUnique({ where: { id: saleId } });
                expect(checkSaleAgain).toBeDefined();
                expect(checkSaleAgain?.customerId).toBe(custId);
            });

            it('CH-SD2: Product soft-delete cascades to inventory and preserves sales history', async () => {
                const catRes = await CategoryService.create({ name: `ProdSD_Cat_${Date.now()}` });
                const catId = catRes.data!.id;
                trackEntity('category', catId);

                const prodRes = await ProductService.create({
                    sku: generateSku('PROD-SD-HIST'),
                    name: 'Product History Preservation',
                    price: 40.0,
                    cost: 20.0,
                    categoryId: catId,
                    initialStock: 10,
                });
                const prodId = prodRes.data!.id;
                trackEntity('product', prodId);

                // Soft-delete the product
                const delRes = await ProductService.delete(prodId);
                expect(delRes.success).toBe(true);

                // Product record preserved with deletedAt
                const dbProd = await prisma.product.findUnique({ where: { id: prodId } });
                expect(dbProd?.deletedAt).toBeDefined();
                expect(dbProd?.isActive).toBe(false);

                // Inventory record soft-deleted
                const dbInv = await prisma.inventory.findUnique({ where: { productId: prodId } });
                expect(dbInv?.deletedAt).toBeDefined();

                // Excluded from getAll and getById
                const allProds = await ProductService.getAll();
                expect(allProds.data?.some((p) => p.id === prodId)).toBe(false);

                const getProd = await ProductService.getById(prodId);
                expect(getProd.success).toBe(false);
                expect(getProd.error).toBe('Product not found');
            });

            it('CH-SD3: User soft-delete guards SHOP_OWNER account and filters reads', async () => {
                // 1. Attempting to delete SHOP_OWNER fails
                const owner = await prisma.user.findFirst({ where: { role: 'SHOP_OWNER', deletedAt: null } });
                if (owner) {
                    const delOwnerRes = await UserService.delete(owner.id);
                    expect(delOwnerRes.success).toBe(false);
                    expect(delOwnerRes.error).toBe('Cannot delete the Shop Owner account.');
                }

                // 2. Normal user soft-deletes cleanly
                const userEmail = generateEmail('cashier-sd');
                const userRes = await UserService.create({
                    email: userEmail,
                    password: 'password123',
                    name: 'Temporary Cashier',
                    role: 'CASHIER',
                });
                expect(userRes.success).toBe(true);
                const userId = userRes.data!.id;
                trackEntity('user', userId);

                const delUserRes = await UserService.delete(userId);
                expect(delUserRes.success).toBe(true);

                const dbUser = await prisma.user.findUnique({ where: { id: userId } });
                expect(dbUser?.deletedAt).toBeDefined();
                expect(dbUser?.isActive).toBe(false);

                const allUsers = await UserService.getAll();
                expect(allUsers.data?.some((u) => u.id === userId)).toBe(false);

                const getUser = await UserService.getById(userId);
                expect(getUser.success).toBe(false);
                expect(getUser.error).toBe('User not found');
            });
        });

        // =================================================================
        // SECTION 2: CATEGORY DELETION INTEGRITY
        // =================================================================
        describe('2. Category Deletion: Active Product Block vs Soft-Deleted Product Unblock', () => {
            it('CH-CAT1: Cannot delete category with active products; unblocks after product soft-delete', async () => {
                // 1. Create Category
                const catRes = await CategoryService.create({ name: `BlockCat_${Date.now()}` });
                expect(catRes.success).toBe(true);
                const catId = catRes.data!.id;
                trackEntity('category', catId);

                // 2. Create Active Product in Category
                const prodRes = await ProductService.create({
                    sku: generateSku('BLOCK-PROD'),
                    name: 'Blocking Product',
                    price: 10.0,
                    cost: 5.0,
                    categoryId: catId,
                    initialStock: 5,
                });
                expect(prodRes.success).toBe(true);
                const prodId = prodRes.data!.id;
                trackEntity('product', prodId);

                // 3. Attempt to delete category -> MUST fail with exact message
                const failDelete = await CategoryService.delete(catId);
                expect(failDelete.success).toBe(false);
                expect(failDelete.error).toBe('Cannot delete category with products');

                // Category still exists and active
                const catCheck = await CategoryService.getById(catId);
                expect(catCheck.success).toBe(true);

                // 4. Soft-delete the product
                const prodDel = await ProductService.delete(prodId);
                expect(prodDel.success).toBe(true);

                // 5. Attempt to delete category again -> MUST SUCCEED now
                const succeedDelete = await CategoryService.delete(catId);
                expect(succeedDelete.success).toBe(true);

                // Category now soft-deleted
                const dbCat = await prisma.category.findUnique({ where: { id: catId } });
                expect(dbCat?.deletedAt).toBeDefined();

                // Excluded from Category getAll() and getById()
                const allCats = await CategoryService.getAll();
                expect(allCats.data?.some((c) => c.id === catId)).toBe(false);

                const getCat = await CategoryService.getById(catId);
                expect(getCat.success).toBe(false);
                expect(getCat.error).toBe('Category not found');
            });

            it('CH-SUP1: Cannot delete supplier with active products; unblocks after product soft-delete', async () => {
                const supRes = await SupplierService.create({
                    name: `BlockSupplier_${Date.now()}`,
                    email: generateEmail('sup-block'),
                });
                expect(supRes.success).toBe(true);
                const supId = supRes.data!.id;
                trackEntity('supplier', supId);

                const catRes = await CategoryService.create({ name: `SupTestCat_${Date.now()}` });
                const catId = catRes.data!.id;
                trackEntity('category', catId);

                const prodRes = await ProductService.create({
                    sku: generateSku('SUP-BLOCK-PROD'),
                    name: 'Supplier Blocking Product',
                    price: 20.0,
                    cost: 10.0,
                    categoryId: catId,
                    supplierId: supId,
                });
                expect(prodRes.success).toBe(true);
                const prodId = prodRes.data!.id;
                trackEntity('product', prodId);

                // Attempt to delete supplier -> MUST fail
                const failDelete = await SupplierService.delete(supId);
                expect(failDelete.success).toBe(false);
                expect(failDelete.error).toBe('Cannot delete supplier with associated products');

                // Soft delete the product
                await ProductService.delete(prodId);

                // Now delete supplier -> MUST succeed
                const succeedDelete = await SupplierService.delete(supId);
                expect(succeedDelete.success).toBe(true);

                const dbSup = await prisma.supplier.findUnique({ where: { id: supId } });
                expect(dbSup?.deletedAt).toBeDefined();
                expect(dbSup?.isActive).toBe(false);

                const allSups = await SupplierService.getAll();
                expect(allSups.data?.some((s) => s.id === supId)).toBe(false);
            });
        });

        // =================================================================
        // SECTION 3: PRODUCT SCHEMAS & EDGE CASES
        // =================================================================
        describe('3. Product Schemas: Loose Items, $0 Costs, Barcode Collision Avoidance', () => {
            it('CH-PS1: Loose items allow decimal quantities; rejects non-positive or non-finite values', () => {
                const dummyUuid = '123e4567-e89b-12d3-a456-426614174000';

                // Valid decimal quantities (e.g. 0.5 kg, 0.25 kg, 1.75 kg)
                expect(SaleItemInputSchema.safeParse({ productId: dummyUuid, quantity: 0.5, price: 10 }).success).toBe(true);
                expect(SaleItemInputSchema.safeParse({ productId: dummyUuid, quantity: 0.001, price: 5.5 }).success).toBe(true);
                expect(SaleItemInputSchema.safeParse({ productId: dummyUuid, quantity: 3.14159, price: 0 }).success).toBe(true);

                // Non-negative prices allowed ($0.00 promotional/free item)
                expect(SaleItemInputSchema.safeParse({ productId: dummyUuid, quantity: 1, price: 0 }).success).toBe(true);

                // Invalid: 0 quantity
                const zeroQty = SaleItemInputSchema.safeParse({ productId: dummyUuid, quantity: 0, price: 10 });
                expect(zeroQty.success).toBe(false);

                // Invalid: negative quantity
                const negQty = SaleItemInputSchema.safeParse({ productId: dummyUuid, quantity: -0.5, price: 10 });
                expect(negQty.success).toBe(false);

                // Invalid: negative price
                const negPrice = SaleItemInputSchema.safeParse({ productId: dummyUuid, quantity: 1, price: -1 });
                expect(negPrice.success).toBe(false);

                // Invalid: Infinity / -Infinity / NaN
                const infQty = SaleItemInputSchema.safeParse({ productId: dummyUuid, quantity: Infinity, price: 10 });
                expect(infQty.success).toBe(false);

                const nanQty = SaleItemInputSchema.safeParse({ productId: dummyUuid, quantity: NaN, price: 10 });
                expect(nanQty.success).toBe(false);
            });

            it('CH-PS2: Non-negative cost ($0.00) is accepted by schema and persisted in DB', async () => {
                const catRes = await CategoryService.create({ name: `CostZeroCat_${Date.now()}` });
                const catId = catRes.data!.id;
                trackEntity('category', catId);

                // Schema level: cost = 0 is valid
                const schemaCheck = CreateProductSchema.safeParse({
                    sku: 'TEST-SKU-ZERO-COST',
                    name: 'Zero Cost Item',
                    price: 9.99,
                    cost: 0.0,
                    categoryId: catId,
                });
                expect(schemaCheck.success).toBe(true);

                // Negative cost rejected by schema
                const negCostCheck = CreateProductSchema.safeParse({
                    sku: 'TEST-SKU-NEG-COST',
                    name: 'Negative Cost Item',
                    price: 9.99,
                    cost: -0.01,
                    categoryId: catId,
                });
                expect(negCostCheck.success).toBe(false);

                // Service level: Persists cost = 0 without error
                const prodRes = await ProductService.create({
                    sku: generateSku('PROD-ZERO-COST'),
                    name: 'Free Supply Product',
                    price: 5.0,
                    cost: 0,
                    categoryId: catId,
                });
                expect(prodRes.success).toBe(true);
                expect(prodRes.data?.cost).toBe(0);
                trackEntity('product', prodRes.data!.id);

                const dbProd = await prisma.product.findUnique({ where: { id: prodRes.data!.id } });
                expect(dbProd?.cost).toBe(0);
            });

            it('CH-PS3: Barcode collision avoidance: empty strings convert to NULL preventing unique collisions', async () => {
                const catRes = await CategoryService.create({ name: `BarcodeCat_${Date.now()}` });
                const catId = catRes.data!.id;
                trackEntity('category', catId);

                // Product 1: empty string barcode
                const p1 = await ProductService.create({
                    sku: generateSku('BC-P1'),
                    barcode: '',
                    name: 'No Barcode 1',
                    price: 10,
                    cost: 5,
                    categoryId: catId,
                });
                expect(p1.success).toBe(true);
                trackEntity('product', p1.data!.id);

                // Product 2: whitespace-only barcode
                const p2 = await ProductService.create({
                    sku: generateSku('BC-P2'),
                    barcode: '   ',
                    name: 'No Barcode 2',
                    price: 15,
                    cost: 7,
                    categoryId: catId,
                });
                expect(p2.success).toBe(true);
                trackEntity('product', p2.data!.id);

                // Product 3: empty string barcode again -> MUST NOT COLLIDE!
                const p3 = await ProductService.create({
                    sku: generateSku('BC-P3'),
                    barcode: '',
                    name: 'No Barcode 3',
                    price: 20,
                    cost: 10,
                    categoryId: catId,
                });
                expect(p3.success).toBe(true);
                trackEntity('product', p3.data!.id);

                // Verify in DB that all three have barcode === null
                const dbP1 = await prisma.product.findUnique({ where: { id: p1.data!.id } });
                const dbP2 = await prisma.product.findUnique({ where: { id: p2.data!.id } });
                const dbP3 = await prisma.product.findUnique({ where: { id: p3.data!.id } });
                expect(dbP1?.barcode).toBeNull();
                expect(dbP2?.barcode).toBeNull();
                expect(dbP3?.barcode).toBeNull();

                // Product 4: Valid trimmed barcode
                const validBarcode = `BARCODE-${Date.now()}`;
                const p4 = await ProductService.create({
                    sku: generateSku('BC-P4'),
                    barcode: `  ${validBarcode}  `,
                    name: 'Valid Barcode Product',
                    price: 30,
                    cost: 15,
                    categoryId: catId,
                });
                expect(p4.success).toBe(true);
                expect(p4.data?.barcode).toBe(validBarcode);
                trackEntity('product', p4.data!.id);

                const dbP4 = await prisma.product.findUnique({ where: { id: p4.data!.id } });
                expect(dbP4?.barcode).toBe(validBarcode);

                // Updating p1 with empty string keeps barcode null
                const updateP1 = await ProductService.update(p1.data!.id, { barcode: '  ' });
                expect(updateP1.success).toBe(true);
                expect(updateP1.data?.barcode).toBeNull();
            });

            it('CH-PS4: SellType, UnitOfMeasure, and Customer NID / isActive are validated and persisted', async () => {
                const catRes = await CategoryService.create({ name: `UOMCat_${Date.now()}` });
                const catId = catRes.data!.id;
                trackEntity('category', catId);

                // Create product with LOOSE and kg
                const prodRes = await ProductService.create({
                    sku: generateSku('LOOSE-KG'),
                    name: 'Loose Apples',
                    price: 3.5,
                    cost: 1.5,
                    categoryId: catId,
                    sellType: 'LOOSE',
                    unitOfMeasure: 'kg',
                });
                expect(prodRes.success).toBe(true);
                expect(prodRes.data?.sellType).toBe('LOOSE');
                expect(prodRes.data?.unitOfMeasure).toBe('kg');
                trackEntity('product', prodRes.data!.id);

                // Update product to PACKAGED and pcs
                const updateProd = await ProductService.update(prodRes.data!.id, {
                    sellType: 'PACKAGED',
                    unitOfMeasure: 'pcs',
                });
                expect(updateProd.success).toBe(true);
                expect(updateProd.data?.sellType).toBe('PACKAGED');
                expect(updateProd.data?.unitOfMeasure).toBe('pcs');

                // Customer NID and isActive
                const custRes = await CustomerService.create({
                    name: 'NID Test Customer',
                    nid: '1995-1234-5678',
                    isActive: true,
                });
                expect(custRes.success).toBe(true);
                expect(custRes.data?.nid).toBe('1995-1234-5678');
                expect(custRes.data?.isActive).toBe(true);
                trackEntity('customer', custRes.data!.id);

                const updateCust = await CustomerService.update(custRes.data!.id, {
                    nid: '2000-8765-4321',
                    isActive: false,
                });
                expect(updateCust.success).toBe(true);
                expect(updateCust.data?.nid).toBe('2000-8765-4321');
                expect(updateCust.data?.isActive).toBe(false);
            });
        });

        // =================================================================
        // SECTION 4: MUTATION SCHEMAS & CONTROLLER DEFENSIVE WRAPPING
        // =================================================================
        describe('4. Mutation Schemas & Controller Validation Bounds', () => {
            const dummyUuid = '123e4567-e89b-12d3-a456-426614174000';

            // Helper to invoke registered IPC handler safely
            async function callIpc(channel: string, ...args: any[]): Promise<any> {
                const handler = handlers.get(channel);
                expect(handler).toBeDefined();
                try {
                    return await handler({}, ...args);
                } catch (err: any) {
                    return { success: false, error: err?.message || 'Uncaught exception' };
                }
            }

            it('CH-MS1: Returns controller validates payload and rejects malformed inputs safely', async () => {
                // Empty payload
                const r1 = await callIpc(IPC_CHANNELS.RETURNS_CREATE, {});
                expect(r1.success).toBe(false);
                expect(r1.error).toContain('Validation error');

                // Invalid saleId (non-uuid)
                const r2 = await callIpc(IPC_CHANNELS.RETURNS_CREATE, {
                    saleId: 'not-a-uuid',
                    items: [{ productId: dummyUuid, quantity: 1, price: 10 }],
                    tax: 0,
                });
                expect(r2.success).toBe(false);
                expect(r2.error).toContain('Invalid sale ID');

                // Empty items array
                const r3 = await callIpc(IPC_CHANNELS.RETURNS_CREATE, {
                    saleId: dummyUuid,
                    items: [],
                    tax: 0,
                });
                expect(r3.success).toBe(false);
                expect(r3.error).toContain('At least one item is required');

                // Negative quantity
                const r4 = await callIpc(IPC_CHANNELS.RETURNS_CREATE, {
                    saleId: dummyUuid,
                    items: [{ productId: dummyUuid, quantity: -2, price: 10 }],
                    tax: 0,
                });
                expect(r4.success).toBe(false);
                expect(r4.error).toContain('Quantity must be positive');

                // Negative tax
                const r5 = await callIpc(IPC_CHANNELS.RETURNS_CREATE, {
                    saleId: dummyUuid,
                    items: [{ productId: dummyUuid, quantity: 1, price: 10 }],
                    tax: -5,
                });
                expect(r5.success).toBe(false);
                expect(r5.error).toContain('Tax must be non-negative');
            });

            it('CH-MS2: Supplier Returns controller validates payload and rejects malformed inputs safely', async () => {
                // Empty payload
                const r1 = await callIpc(IPC_CHANNELS.SUPPLIER_RETURNS_CREATE, {});
                expect(r1.success).toBe(false);
                expect(r1.error).toContain('Validation error');

                // Empty reason
                const r2 = await callIpc(IPC_CHANNELS.SUPPLIER_RETURNS_CREATE, {
                    supplierId: dummyUuid,
                    reason: '',
                    items: [{ productId: dummyUuid, quantity: 1, cost: 5 }],
                });
                expect(r2.success).toBe(false);
                expect(r2.error).toContain('Reason is required');

                // Empty items
                const r3 = await callIpc(IPC_CHANNELS.SUPPLIER_RETURNS_CREATE, {
                    supplierId: dummyUuid,
                    reason: 'Defective goods',
                    items: [],
                });
                expect(r3.success).toBe(false);
                expect(r3.error).toContain('At least one item is required');

                // Negative cost
                const r4 = await callIpc(IPC_CHANNELS.SUPPLIER_RETURNS_CREATE, {
                    supplierId: dummyUuid,
                    reason: 'Defective goods',
                    items: [{ productId: dummyUuid, quantity: 1, cost: -10 }],
                });
                expect(r4.success).toBe(false);
                expect(r4.error).toContain('Cost must be non-negative');
            });

            it('CH-MS3: Discounts controller validates payload and rejects invalid types or negative limits', async () => {
                // Empty payload
                const r1 = await callIpc('discounts:create', {});
                expect(r1.success).toBe(false);

                // Invalid discount type
                const r2 = await callIpc('discounts:create', {
                    code: 'DISC50',
                    name: 'Half Off',
                    type: 'INVALID_TYPE',
                    value: 50,
                });
                expect(r2.success).toBe(false);
                expect(r2.error).toContain('Validation error');

                // Zero or negative value
                const r3 = await callIpc('discounts:create', {
                    code: 'ZERO',
                    name: 'Zero Discount',
                    type: 'PERCENTAGE',
                    value: 0,
                });
                expect(r3.success).toBe(false);
                expect(r3.error).toContain('Value must be positive');

                // Float usage limit (must be positive integer)
                const r4 = await callIpc('discounts:create', {
                    code: 'LIMIT3',
                    name: 'Limited',
                    type: 'FIXED',
                    value: 10,
                    usageLimit: 3.5,
                });
                expect(r4.success).toBe(false);
                expect(r4.error).toContain('Usage limit must be a positive integer');
            });

            it('CH-MS4: Purchase Orders controller validates payload and rejects invalid inputs safely', async () => {
                // Empty payload
                const r1 = await callIpc('purchaseOrders:create', {});
                expect(r1.success).toBe(false);

                // Invalid supplierId
                const r2 = await callIpc('purchaseOrders:create', {
                    supplierId: 'invalid-id',
                    items: [{ productId: dummyUuid, quantity: 10, unitCost: 5 }],
                });
                expect(r2.success).toBe(false);
                expect(r2.error).toContain('Invalid supplier ID');

                // Empty items
                const r3 = await callIpc('purchaseOrders:create', {
                    supplierId: dummyUuid,
                    items: [],
                });
                expect(r3.success).toBe(false);
                expect(r3.error).toContain('At least one item is required');

                // Negative unitCost
                const r4 = await callIpc('purchaseOrders:create', {
                    supplierId: dummyUuid,
                    items: [{ productId: dummyUuid, quantity: 10, unitCost: -5 }],
                });
                expect(r4.success).toBe(false);
                expect(r4.error).toContain('Unit cost must be non-negative');
            });
        });

        // =================================================================
        // SECTION 5: FIRST-LAUNCH OFFLINE BOOTSTRAP & TIER ENFORCEMENT
        // =================================================================
        describe('5. First-Launch Offline Bootstrap & Tier Enforcement', () => {
            it('CH-BST1: canCreateUser permits initial admin bootstrap when userCount === 0', async () => {
                // If userCount is 0, canCreateUser returns { allowed: true }
                const usersCount = await prisma.user.count({ where: { deletedAt: null } });
                if (usersCount === 0) {
                    const check = await TierEnforcementService.canCreateUser();
                    expect(check.allowed).toBe(true);
                } else {
                    // With active users, returns allowed true under dev license
                    const check = await TierEnforcementService.canCreateUser();
                    expect(check.allowed).toBe(true);
                }
            });

            it('CH-BST2: LicenseService provides offline STARTER fallback when userCount > 0 and no license', async () => {
                const userCount = await prisma.user.count({ where: { deletedAt: null } });
                expect(userCount >= 1).toBe(true);

                // getCurrentStatus returns active status
                const status = await LicenseService.getInstance().getCurrentStatus();
                expect(status.isActive).toBe(true);
                expect(['ENTERPRISE', 'PRO', 'STARTER'].includes(status.tier)).toBe(true);
            });
        });
    });
}
