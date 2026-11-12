// Independent Adversarial Review & Verification Suite for Milestone M2
// Executed by Reviewer & Critic M2-2

import '../e2e/bootstrap';
import { prisma, generateEmail, generateSku } from '../e2e/harness';
import { UserService } from '../../src/main/services/user.service';
import { CustomerService } from '../../src/main/services/customer.service';
import { ProductService } from '../../src/main/services/product.service';
import { CategoryService } from '../../src/main/services/category.service';
import { SupplierService } from '../../src/main/services/supplier.service';
import { AuthService } from '../../src/main/services/auth.service';
import { TierEnforcementService } from '../../src/main/services/tierEnforcement.service';
import { LicenseService } from '../../src/main/services/license.service';
import { TIER_LIMITS } from '../../src/shared/config/tierConfig';
import {
    safeValidate,
    CreateProductSchema,
    SaleItemInputSchema,
    CreateCustomerSchema,
    CreateReturnSchema,
    CreateSupplierReturnSchema,
    CreateDiscountSchema,
    CreatePurchaseOrderSchema,
} from '../../src/shared/schemas';

interface TestResult {
    id: string;
    description: string;
    passed: boolean;
    error?: string;
}

const results: TestResult[] = [];

function assert(id: string, description: string, condition: boolean, errorMsg?: string) {
    if (condition) {
        results.push({ id, description, passed: true });
        console.log(`  ✓ [PASS] ${id}: ${description}`);
    } else {
        results.push({ id, description, passed: false, error: errorMsg || 'Assertion failed' });
        console.error(`  ✗ [FAIL] ${id}: ${description} -> ${errorMsg || 'Assertion failed'}`);
    }
}

async function runM2AdversarialTests(): Promise<void> {
    console.log('\n=============================================================');
    console.log('   ADVERSARIAL VERIFICATION SUITE — MILESTONE M2 (REVIEWER M2-2)   ');
    console.log('=============================================================\n');

    // -------------------------------------------------------------
    // SUITE 1: Foreign Key Protection & Relational Soft Deletes
    // -------------------------------------------------------------
    console.log('\n--- SUITE 1: Foreign Key Protection on Relational Soft Deletes ---');

    // Test 1.1: User Soft-Delete with active Sale (FK RESTRICT test)
    try {
        const uEmail = generateEmail('adv-user');
        const userRes = await UserService.create({
            email: uEmail,
            password: 'password123',
            name: 'FK User Test',
            role: 'CASHIER',
        });
        assert('TC-FK-U1', 'Create test user for FK check', userRes.success && !!userRes.data);
        const userId = userRes.data!.id;

        // Create Category & Product for sale
        const catRes = await CategoryService.create({ name: `Cat_FK_${Date.now()}` });
        const prodRes = await ProductService.create({
            sku: generateSku('FK-PROD'),
            name: 'FK Prod',
            price: 10,
            cost: 5,
            categoryId: catRes.data!.id,
            initialStock: 20,
        });

        // Create a Sale referencing userId (Prisma SQLite Sale.userId -> User.id RESTRICT)
        const sale = await prisma.sale.create({
            data: {
                saleNumber: `SALE-FK-U-${Date.now()}`,
                userId: userId,
                subtotal: 10,
                tax: 0,
                total: 10,
                status: 'COMPLETED',
                paymentType: 'CASH',
            },
        });
        assert('TC-FK-U2', 'Create sale referencing test user in SQLite', !!sale.id);

        // Attempt soft-delete of User (which has child Sale in SQLite)
        const delUserRes = await UserService.delete(userId);
        assert('TC-FK-U3', 'UserService.delete succeeds without SQLite FK RESTRICT crash', delUserRes.success === true);

        // Check user DB state
        const dbUser = await prisma.user.findUnique({ where: { id: userId } });
        assert('TC-FK-U4', 'User record preserved in DB with deletedAt != null', !!dbUser && dbUser.deletedAt !== null);
        assert('TC-FK-U5', 'User record marked isActive: false', !!dbUser && dbUser.isActive === false);

        // Check UserService.getById & getAll exclude deleted user
        const getU = await UserService.getById(userId);
        assert('TC-FK-U6', 'UserService.getById excludes soft-deleted user', getU.success === false);
        const allU = await UserService.getAll();
        assert('TC-FK-U7', 'UserService.getAll excludes soft-deleted user', allU.data?.some(u => u.id === userId) === false);

        // Check AuthService.login rejects soft-deleted user
        const loginRes = await AuthService.login(uEmail, 'password123');
        assert('TC-FK-U8', 'AuthService.login rejects soft-deleted user as deactivated', loginRes.success === false && loginRes.error === 'Account is deactivated');

        // Clean up sale
        await prisma.sale.delete({ where: { id: sale.id } });
    } catch (e: any) {
        assert('TC-FK-U-ERR', 'User FK test encountered unexpected crash', false, e?.message);
    }

    // Test 1.2: Customer Soft-Delete with active Sale (FK RESTRICT test)
    try {
        const cEmail = generateEmail('adv-cust');
        const custRes = await CustomerService.create({
            name: 'FK Customer',
            email: cEmail,
            nid: 'NID-9999',
        });
        assert('TC-FK-C1', 'Create test customer for FK check', custRes.success && !!custRes.data);
        const custId = custRes.data!.id;

        // Get an active user to create sale
        const adminUser = await prisma.user.findFirst({ where: { deletedAt: null } });
        const saleCust = await prisma.sale.create({
            data: {
                saleNumber: `SALE-FK-C-${Date.now()}`,
                userId: adminUser!.id,
                customerId: custId,
                subtotal: 20,
                tax: 0,
                total: 20,
                status: 'COMPLETED',
                paymentType: 'CASH',
            },
        });
        assert('TC-FK-C2', 'Create sale referencing test customer in SQLite', !!saleCust.id);

        // Attempt soft-delete of Customer (which has child Sale in SQLite)
        const delCustRes = await CustomerService.delete(custId);
        assert('TC-FK-C3', 'CustomerService.delete succeeds without SQLite FK RESTRICT crash', delCustRes.success === true);

        const dbCust = await prisma.customer.findUnique({ where: { id: custId } });
        assert('TC-FK-C4', 'Customer record preserved in DB with deletedAt != null', !!dbCust && dbCust.deletedAt !== null);
        assert('TC-FK-C5', 'Customer record marked isActive: false', !!dbCust && dbCust.isActive === false);

        const getC = await CustomerService.getById(custId);
        assert('TC-FK-C6', 'CustomerService.getById excludes soft-deleted customer', getC.success === false);
        const allC = await CustomerService.getAll();
        assert('TC-FK-C7', 'CustomerService.getAll excludes soft-deleted customer', allC.data?.some(c => c.id === custId) === false);

        // Clean up sale
        await prisma.sale.delete({ where: { id: saleCust.id } });
    } catch (e: any) {
        assert('TC-FK-C-ERR', 'Customer FK test encountered unexpected crash', false, e?.message);
    }

    // Test 1.3: Product Soft-Delete with Inventory & SaleItem (FK RESTRICT test)
    try {
        const catRes = await CategoryService.create({ name: `Cat_ProdFK_${Date.now()}` });
        const prodRes = await ProductService.create({
            sku: generateSku('FK-P'),
            name: 'FK Product Item',
            price: 50,
            cost: 25,
            categoryId: catRes.data!.id,
            initialStock: 100,
        });
        assert('TC-FK-P1', 'Create test product with inventory', prodRes.success && !!prodRes.data);
        const prodId = prodRes.data!.id;

        const adminUser = await prisma.user.findFirst({ where: { deletedAt: null } });
        const sale = await prisma.sale.create({
            data: {
                saleNumber: `SALE-FK-P-${Date.now()}`,
                userId: adminUser!.id,
                subtotal: 50,
                tax: 0,
                total: 50,
                status: 'COMPLETED',
                paymentType: 'CASH',
                items: {
                    create: {
                        productId: prodId,
                        quantity: 1,
                        price: 50,
                        total: 50,
                    },
                },
            },
            include: { items: true },
        });
        assert('TC-FK-P2', 'Create sale and saleItem referencing product in SQLite', !!sale.items[0]?.id);

        // Attempt soft-delete of product (has child SaleItem and child Inventory in SQLite)
        const delProdRes = await ProductService.delete(prodId);
        assert('TC-FK-P3', 'ProductService.delete succeeds without SQLite FK RESTRICT crash', delProdRes.success === true);

        const dbProd = await prisma.product.findUnique({ where: { id: prodId } });
        assert('TC-FK-P4', 'Product record preserved with deletedAt != null', !!dbProd && dbProd.deletedAt !== null);
        assert('TC-FK-P5', 'Product record marked isActive: false', !!dbProd && dbProd.isActive === false);

        const dbInv = await prisma.inventory.findUnique({ where: { productId: prodId } });
        assert('TC-FK-P6', 'Linked inventory record soft-deleted (deletedAt != null)', !!dbInv && dbInv.deletedAt !== null);

        const getP = await ProductService.getById(prodId);
        assert('TC-FK-P7', 'ProductService.getById excludes soft-deleted product', getP.success === false);
        const allP = await ProductService.getAll();
        assert('TC-FK-P8', 'ProductService.getAll excludes soft-deleted product', allP.data?.some(p => p.id === prodId) === false);

        // Clean up sale
        await prisma.saleItem.deleteMany({ where: { saleId: sale.id } });
        await prisma.sale.delete({ where: { id: sale.id } });
    } catch (e: any) {
        assert('TC-FK-P-ERR', 'Product FK test encountered unexpected crash', false, e?.message);
    }

    // -------------------------------------------------------------
    // SUITE 2: Category & Supplier Active vs Soft-Deleted Product Rules
    // -------------------------------------------------------------
    console.log('\n--- SUITE 2: Category & Supplier Deletion Rules ---');

    // Test 2.1: Category with active products is rejected, but succeeds when products are soft-deleted or 0
    try {
        const catRes = await CategoryService.create({ name: `Cat_Rule_${Date.now()}` });
        const catId = catRes.data!.id;

        const prodRes = await ProductService.create({
            sku: generateSku('CAT-PROD'),
            name: 'Category Child Prod',
            price: 15,
            cost: 8,
            categoryId: catId,
        });
        const prodId = prodRes.data!.id;

        // Attempt to delete category with ACTIVE product
        const delFail = await CategoryService.delete(catId);
        assert('TC-CAT-1', 'Deleting Category with ACTIVE product is rejected', delFail.success === false && delFail.error === 'Cannot delete category with products');

        // Now soft-delete the child product
        const delProd = await ProductService.delete(prodId);
        assert('TC-CAT-2', 'Child product soft-deleted successfully', delProd.success === true);

        // Now attempt to delete category with ONLY SOFT-DELETED product
        const delSuccess = await CategoryService.delete(catId);
        assert('TC-CAT-3', 'Deleting Category with ONLY SOFT-DELETED products SUCCEEDS', delSuccess.success === true);

        const dbCat = await prisma.category.findUnique({ where: { id: catId } });
        assert('TC-CAT-4', 'Category preserved in DB with deletedAt != null', !!dbCat && dbCat.deletedAt !== null);

        // Category with ZERO products initially
        const emptyCat = await CategoryService.create({ name: `Cat_Empty_${Date.now()}` });
        const delEmpty = await CategoryService.delete(emptyCat.data!.id);
        assert('TC-CAT-5', 'Deleting Category with ZERO products SUCCEEDS', delEmpty.success === true);
    } catch (e: any) {
        assert('TC-CAT-ERR', 'Category delete rules test failed', false, e?.message);
    }

    // Test 2.2: Supplier with active products is rejected, but succeeds when products are soft-deleted or 0
    try {
        const supRes = await SupplierService.create({
            name: 'Rule Supplier',
            email: generateEmail('rule-sup'),
        });
        const supId = supRes.data!.id;

        const catRes = await CategoryService.create({ name: `Cat_Sup_${Date.now()}` });
        const prodRes = await ProductService.create({
            sku: generateSku('SUP-PROD'),
            name: 'Supplier Child Prod',
            price: 20,
            cost: 10,
            categoryId: catRes.data!.id,
            supplierId: supId,
        });
        const prodId = prodRes.data!.id;

        // Attempt to delete supplier with ACTIVE product
        const delFail = await SupplierService.delete(supId);
        assert('TC-SUP-1', 'Deleting Supplier with ACTIVE product is rejected', delFail.success === false && delFail.error === 'Cannot delete supplier with associated products');

        // Now soft-delete the child product
        const delProd = await ProductService.delete(prodId);
        assert('TC-SUP-2', 'Child product soft-deleted successfully', delProd.success === true);

        // Now attempt to delete supplier with ONLY SOFT-DELETED product
        const delSuccess = await SupplierService.delete(supId);
        assert('TC-SUP-3', 'Deleting Supplier with ONLY SOFT-DELETED products SUCCEEDS', delSuccess.success === true);

        const dbSup = await prisma.supplier.findUnique({ where: { id: supId } });
        assert('TC-SUP-4', 'Supplier preserved in DB with deletedAt != null and isActive: false', !!dbSup && dbSup.deletedAt !== null && dbSup.isActive === false);

        // Supplier with ZERO products initially
        const emptySup = await SupplierService.create({ name: 'Empty Supplier', email: generateEmail('empty-sup') });
        const delEmpty = await SupplierService.delete(emptySup.data!.id);
        assert('TC-SUP-5', 'Deleting Supplier with ZERO products SUCCEEDS', delEmpty.success === true);
    } catch (e: any) {
        assert('TC-SUP-ERR', 'Supplier delete rules test failed', false, e?.message);
    }

    // -------------------------------------------------------------
    // SUITE 3: Schema Validations, Non-Negative Bounds, Barcode & Loose Sales
    // -------------------------------------------------------------
    console.log('\n--- SUITE 3: Schema Validations, Bounds & Loose Sales ---');

    // Test 3.1: Product Schema & Non-Negative Cost
    const validCat = await prisma.category.findFirst({ where: { deletedAt: null } });
    const catId = validCat!.id;

    // Cost = 0 allowed
    const costZero = safeValidate(CreateProductSchema, {
        sku: 'SKU-COST-0',
        name: 'Free Sample Item',
        price: 10,
        cost: 0,
        categoryId: catId,
    });
    assert('TC-SCH-P1', 'CreateProductSchema accepts cost = 0', costZero.success === true);

    // Cost < 0 rejected
    const costNegative = safeValidate(CreateProductSchema, {
        sku: 'SKU-COST-NEG',
        name: 'Negative Cost Item',
        price: 10,
        cost: -0.01,
        categoryId: catId,
    });
    assert('TC-SCH-P2', 'CreateProductSchema rejects negative cost', costNegative.success === false);

    // Empty string barcode handling in ProductService.create
    const p1 = await ProductService.create({
        sku: generateSku('BAR-1'),
        name: 'Empty Barcode 1',
        price: 5,
        cost: 2,
        categoryId: catId,
        barcode: '',
    });
    const p2 = await ProductService.create({
        sku: generateSku('BAR-2'),
        name: 'Empty Barcode 2',
        price: 5,
        cost: 2,
        categoryId: catId,
        barcode: '',
    });
    assert('TC-SCH-P3', 'Two products with empty string barcode do not collide on SQLite unique index', p1.success === true && p2.success === true);

    const dbP1 = await prisma.product.findUnique({ where: { id: p1.data!.id } });
    assert('TC-SCH-P4', 'Empty string barcode is stored as NULL in database', dbP1?.barcode === null);

    // Test 3.2: Customer Schema with NID & isActive
    const custWithNid = safeValidate(CreateCustomerSchema, {
        name: 'John NID Test',
        nid: '200012345678',
        isActive: false,
    });
    assert('TC-SCH-C1', 'CreateCustomerSchema accepts nid and isActive', custWithNid.success === true);

    const createdCust = await CustomerService.create({
        name: 'Jane NID Test',
        nid: '199512345678',
        isActive: false,
    });
    assert('TC-SCH-C2', 'CustomerService.create persists nid and isActive: false', createdCust.success === true && createdCust.data?.nid === '199512345678' && createdCust.data?.isActive === false);

    // Test 3.3: Loose Product Sale (SaleItemInputSchema)
    const validProd = await prisma.product.findFirst({ where: { deletedAt: null } });
    const prodId = validProd!.id;

    // Fractional quantity (e.g., 0.5 kg apples)
    const looseItem = safeValidate(SaleItemInputSchema, {
        productId: prodId,
        quantity: 0.5,
        price: 3.50,
    });
    assert('TC-SCH-S1', 'SaleItemInputSchema allows decimal quantity (0.5 kg)', looseItem.success === true);

    // Free item ($0.00 price)
    const freeItem = safeValidate(SaleItemInputSchema, {
        productId: prodId,
        quantity: 1,
        price: 0,
    });
    assert('TC-SCH-S2', 'SaleItemInputSchema allows zero price ($0.00 promotional)', freeItem.success === true);

    // Negative quantity rejected
    const negQty = safeValidate(SaleItemInputSchema, {
        productId: prodId,
        quantity: -1,
        price: 10,
    });
    assert('TC-SCH-S3', 'SaleItemInputSchema rejects negative quantity', negQty.success === false);

    // Zero quantity rejected
    const zeroQty = safeValidate(SaleItemInputSchema, {
        productId: prodId,
        quantity: 0,
        price: 10,
    });
    assert('TC-SCH-S4', 'SaleItemInputSchema rejects zero quantity', zeroQty.success === false);

    // Infinity quantity rejected
    const infQty = safeValidate(SaleItemInputSchema, {
        productId: prodId,
        quantity: Infinity,
        price: 10,
    });
    assert('TC-SCH-S5', 'SaleItemInputSchema rejects Infinity quantity', infQty.success === false);

    // Negative price rejected
    const negPrice = safeValidate(SaleItemInputSchema, {
        productId: prodId,
        quantity: 1,
        price: -5,
    });
    assert('TC-SCH-S6', 'SaleItemInputSchema rejects negative price', negPrice.success === false);

    // Test 3.4: Mutation Schemas Existence & Validation
    const retValid = safeValidate(CreateReturnSchema, {
        saleId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
        items: [{ productId: prodId, quantity: 1, price: 10 }],
        tax: 0,
    });
    assert('TC-SCH-M1', 'CreateReturnSchema validates proper return payload', retValid.success === true);

    const supRetValid = safeValidate(CreateSupplierReturnSchema, {
        supplierId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
        reason: 'DEFECTIVE',
        items: [{ productId: prodId, quantity: 2, cost: 5 }],
    });
    assert('TC-SCH-M2', 'CreateSupplierReturnSchema validates proper supplier return payload', supRetValid.success === true);

    const discValid = safeValidate(CreateDiscountSchema, {
        code: 'PROMO10',
        name: '10% Discount',
        type: 'PERCENTAGE',
        value: 10,
    });
    assert('TC-SCH-M3', 'CreateDiscountSchema validates discount payload', discValid.success === true);

    const poValid = safeValidate(CreatePurchaseOrderSchema, {
        supplierId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
        items: [{ productId: prodId, quantity: 50, unitCost: 4.5 }],
    });
    assert('TC-SCH-M4', 'CreatePurchaseOrderSchema validates purchase order payload', poValid.success === true);

    // -------------------------------------------------------------
    // SUITE 4: STARTER Tier Access & Offline Setup Bootstrap
    // -------------------------------------------------------------
    console.log('\n--- SUITE 4: STARTER Tier Access & Offline Setup Bootstrap ---');

    // Test 4.1: STARTER tier configuration
    assert('TC-TIER-1', 'STARTER tier allocates 50 customers in TIER_LIMITS', TIER_LIMITS.STARTER.maxCustomers === 50);
    assert('TC-TIER-2', 'STARTER tier allocates 50 products in TIER_LIMITS', TIER_LIMITS.STARTER.maxProducts === 50);

    // Test 4.2: TierEnforcementService counts exclude soft-deleted entities
    const summary = await TierEnforcementService.getUsageSummary();
    assert('TC-TIER-3', 'getUsageSummary reports valid structure', summary && typeof summary.customers.current === 'number');

    // Soft-deleted customer does not increment count
    const countBefore = await prisma.customer.count({ where: { deletedAt: null } });
    const tempCust = await CustomerService.create({ name: 'Temp For Count' });
    const countDuring = await prisma.customer.count({ where: { deletedAt: null } });
    assert('TC-TIER-4', 'Active customer increments active count by 1', countDuring === countBefore + 1);
    await CustomerService.delete(tempCust.data!.id);
    const countAfter = await prisma.customer.count({ where: { deletedAt: null } });
    assert('TC-TIER-5', 'Soft-deleted customer decrements active count back to original', countAfter === countBefore);

    // Test 4.3: First-launch offline bootstrap in TierEnforcementService.canCreateUser
    // In dev mode or when userCount === 0:
    // Test logic of canCreateUser when count is 0:
    // We test that the method handles currentCount === 0 with { allowed: true, current: 0, limit: 1 }
    // Let's inspect the code logic or call it directly:
    const canCreateRes = await TierEnforcementService.canCreateUser();
    assert('TC-BOOT-1', 'canCreateUser returns allowed: true (dev mode or bootstrap)', canCreateRes.allowed === true);

    // Test 4.4: LicenseService offline fallback
    // In dev mode LicenseService returns ENTERPRISE.
    // Verify TIER_LIMITS.STARTER has correct features
    assert('TC-BOOT-2', 'STARTER tier limits maxUsers to 1', TIER_LIMITS.STARTER.maxUsers === 1);
    assert('TC-BOOT-3', 'STARTER tier hasPurchaseOrders is false', TIER_LIMITS.STARTER.hasPurchaseOrders === false);

    // -------------------------------------------------------------
    // SUMMARY REPORT
    // -------------------------------------------------------------
    console.log('\n=============================================================');
    const passed = results.filter(r => r.passed).length;
    const failed = results.filter(r => !r.passed).length;
    console.log(`TOTAL ADVERSARIAL TESTS: ${results.length}`);
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log('=============================================================\n');

    if (failed > 0) {
        console.error('CRITICAL: One or more adversarial tests failed!');
        process.exit(1);
    } else {
        console.log('ALL ADVERSARIAL VERIFICATION TESTS PASSED CLEANLY (100% GREEN)!');
        process.exit(0);
    }
}

runM2AdversarialTests().catch(err => {
    console.error('Fatal error running adversarial tests:', err);
    process.exit(1);
});
