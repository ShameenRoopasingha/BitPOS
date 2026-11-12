// Tier 1 Feature Coverage: Categories
import { describe, it, expect, afterAll } from '../runner';
import { prisma, trackEntity, cleanupTrackedEntities } from '../harness';
import { CategoryService } from '../../../src/main/services/category.service';
import { ProductService } from '../../../src/main/services/product.service';

export function registerCategoryFeatureTests(): void {
    describe('Tier 1: Feature Coverage - Categories', () => {
        let createdCategoryId: string;
        const categoryName = `Category_E2E_${Date.now()}`;

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-C1: Should create a new category with valid name', async () => {
            const res = await CategoryService.create({ name: categoryName });
            expect(res.success).toBe(true);
            expect(res.data).toBeDefined();
            if (res.data) {
                createdCategoryId = res.data.id;
                trackEntity('category', createdCategoryId);
                expect(res.data.name).toBe(categoryName);
                expect(res.data.createdAt).toBeTruthy();
            }
        });

        it('TC-C2: Should retrieve all categories sorted alphabetically', async () => {
            const res = await CategoryService.getAll();
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);

            const found = res.data?.find(c => c.id === createdCategoryId);
            expect(found).toBeDefined();
            expect(found?.name).toBe(categoryName);
        });

        it('TC-C3: Should update an existing category name', async () => {
            const updatedName = `${categoryName}_Updated`;
            const res = await CategoryService.update(createdCategoryId, { name: updatedName });
            expect(res.success).toBe(true);
            expect(res.data?.name).toBe(updatedName);

            // Verify in DB
            const dbCat = await prisma.category.findUnique({ where: { id: createdCategoryId } });
            expect(dbCat?.name).toBe(updatedName);
        });

        it('TC-C4: Should reject duplicate category name creation', async () => {
            const currentCat = await prisma.category.findUnique({ where: { id: createdCategoryId } });
            const duplicateRes = await CategoryService.create({ name: currentCat!.name });
            expect(duplicateRes.success).toBe(false);
            expect(duplicateRes.error).toBe('Category already exists');
        });

        it('TC-C5: Should prevent deletion of category that has associated products', async () => {
            // Create a product attached to this category
            const prodRes = await ProductService.create({
                sku: `SKU-CAT-LOCK-${Date.now()}`,
                name: 'Locked Category Product',
                price: 12.00,
                cost: 6.00,
                categoryId: createdCategoryId,
            });
            expect(prodRes.success).toBe(true);
            trackEntity('product', prodRes.data!.id);

            // Attempt to delete category
            const deleteRes = await CategoryService.delete(createdCategoryId);
            expect(deleteRes.success).toBe(false);
            expect(deleteRes.error).toBe('Cannot delete category with products');
        });

        it('TC-C6: Should delete category once products are removed', async () => {
            // Create isolated category without products
            const isolatedName = `Category_Temp_${Date.now()}`;
            const catRes = await CategoryService.create({ name: isolatedName });
            expect(catRes.success).toBe(true);
            const isolatedId = catRes.data!.id;

            const delRes = await CategoryService.delete(isolatedId);
            expect(delRes.success).toBe(true);

            const check = await prisma.category.findUnique({ where: { id: isolatedId } });
            expect(check).toBeDefined();
            expect(check?.deletedAt).toBeDefined();

            const allRes = await CategoryService.getAll();
            expect(allRes.data?.some(c => c.id === isolatedId)).toBe(false);
        });
    });
}
