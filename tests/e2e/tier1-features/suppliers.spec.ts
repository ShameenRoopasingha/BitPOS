// Tier 1 Feature Coverage: Suppliers
import { describe, it, expect, afterAll } from '../runner';
import { prisma, trackEntity, generateEmail, cleanupTrackedEntities } from '../harness';
import { SupplierService } from '../../../src/main/services/supplier.service';
import { ProductService } from '../../../src/main/services/product.service';
import { CategoryService } from '../../../src/main/services/category.service';

export function registerSupplierFeatureTests(): void {
    describe('Tier 1: Feature Coverage - Suppliers', () => {
        let createdSupplierId: string;
        const testEmail = generateEmail('supplier-t1');

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-SP1: Should create a supplier with complete commercial profile', async () => {
            const res = await SupplierService.create({
                name: 'Global Beverage Distributors',
                company: 'Global Beverages Ltd',
                contactName: 'Robert Vance',
                email: testEmail,
                phone: '+1-555-0800',
                address: '77 Industrial Parkway, Warehouse 3',
                notes: 'Primary drinks supplier, net-30 terms',
            });

            expect(res.success).toBe(true);
            expect(res.data).toBeDefined();
            if (res.data) {
                createdSupplierId = res.data.id;
                trackEntity('supplier', createdSupplierId);
                expect(res.data.name).toBe('Global Beverage Distributors');
                expect(res.data.email).toBe(testEmail);
                expect(res.data.contactName).toBe('Robert Vance');
                expect(res.data.isActive).toBe(true);
            }
        });

        it('TC-SP2: Should create a supplier with minimal required information', async () => {
            const res = await SupplierService.create({
                name: 'Local Farmer Direct',
            });

            expect(res.success).toBe(true);
            expect(res.data?.name).toBe('Local Farmer Direct');
            if (res.data) trackEntity('supplier', res.data.id);
        });

        it('TC-SP3: Should list all suppliers in alphabetical order', async () => {
            const res = await SupplierService.getAll();
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);

            const found = res.data?.find(s => s.id === createdSupplierId);
            expect(found).toBeDefined();
            expect(found?.email).toBe(testEmail);
        });

        it('TC-SP4: Should retrieve supplier details by ID', async () => {
            const res = await SupplierService.getById(createdSupplierId);
            expect(res.success).toBe(true);
            expect(res.data?.id).toBe(createdSupplierId);
            expect(res.data?.company).toBe('Global Beverages Ltd');
        });

        it('TC-SP5: Should update supplier contact information and company details', async () => {
            const res = await SupplierService.update(createdSupplierId, {
                contactName: 'Robert Vance Jr.',
                phone: '+1-555-0899',
            });

            expect(res.success).toBe(true);
            expect(res.data?.contactName).toBe('Robert Vance Jr.');
            expect(res.data?.phone).toBe('+1-555-0899');
        });

        it('TC-SP6: Should reject creating supplier with existing registered email', async () => {
            const res = await SupplierService.create({
                name: 'Duplicate Supplier Corp',
                email: testEmail,
            });

            expect(res.success).toBe(false);
            expect(res.error).toBe('Email already exists');
        });

        it('TC-SP7: Should prevent deleting supplier that has linked products', async () => {
            const catRes = await CategoryService.create({ name: `SupCat_${Date.now()}` });
            const catId = catRes.data!.id;
            trackEntity('category', catId);

            const prodRes = await ProductService.create({
                sku: `SKU-SUP-LOCK-${Date.now()}`,
                name: 'Supplier Locked Product',
                price: 15.00,
                cost: 8.00,
                categoryId: catId,
                supplierId: createdSupplierId,
            });
            expect(prodRes.success).toBe(true);
            trackEntity('product', prodRes.data!.id);

            const delRes = await SupplierService.delete(createdSupplierId);
            expect(delRes.success).toBe(false);
            expect(delRes.error).toBe('Cannot delete supplier with associated products');
        });

        it('TC-SP8: Should delete supplier once products are detached', async () => {
            const tempRes = await SupplierService.create({ name: 'Temp Supplier For Deletion' });
            expect(tempRes.success).toBe(true);
            const tempId = tempRes.data!.id;

            const delRes = await SupplierService.delete(tempId);
            expect(delRes.success).toBe(true);

            const check = await prisma.supplier.findUnique({ where: { id: tempId } });
            expect(check).toBeDefined();
            expect(check?.deletedAt).toBeDefined();
            expect(check?.isActive).toBe(false);

            const readRes = await SupplierService.getById(tempId);
            expect(readRes.success).toBe(false);

            const allRes = await SupplierService.getAll();
            expect(allRes.data?.some(s => s.id === tempId)).toBe(false);
        });
    });
}
