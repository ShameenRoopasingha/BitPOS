// Tier 2 Boundary & Corner Cases: Products
import { describe, it, expect, beforeAll, afterAll } from '../runner';
import { prisma, trackEntity, generateSku, cleanupTrackedEntities } from '../harness';
import { ProductService } from '../../../src/main/services/product.service';
import { CategoryService } from '../../../src/main/services/category.service';

export function registerProductBoundaryTests(): void {
    describe('Tier 2: Boundary & Corner Cases - Products', () => {
        let testCategoryId: string;

        beforeAll(async () => {
            const catRes = await CategoryService.create({ name: `ProdBoundCat_${Date.now()}` });
            if (catRes.success && catRes.data) {
                testCategoryId = catRes.data.id;
                trackEntity('category', testCategoryId);
            }
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-P-B1: Should handle product creation with non-existent category ID gracefully', async () => {
            const res = await ProductService.create({
                sku: generateSku('NON-CAT'),
                name: 'Orphan Category Product',
                price: 10.00,
                cost: 5.00,
                categoryId: '00000000-0000-0000-0000-000000000000',
            });

            expect(res.success).toBe(false);
            expect(res.error).toBeDefined();
        });

        it('TC-P-B2: Should return error when querying non-existent product by ID', async () => {
            const res = await ProductService.getById('00000000-0000-0000-0000-000000000000');
            expect(res.success).toBe(false);
            expect(res.error).toBe('Product not found');
        });

        it('TC-P-B3: Should return error when updating non-existent product', async () => {
            const res = await ProductService.update('00000000-0000-0000-0000-000000000000', {
                name: 'Ghost Update',
            });
            expect(res.success).toBe(false);
            expect(res.error).toBe('Failed to update product');
        });

        it('TC-P-B4: Should handle search with empty or whitespace-only queries gracefully', async () => {
            const emptyRes = await ProductService.search('');
            expect(emptyRes.success).toBe(true);

            const spaceRes = await ProductService.search('     ');
            expect(spaceRes.success).toBe(true);
        });

        it('TC-P-B5: Should return empty results for unmatched gibberish queries', async () => {
            const res = await ProductService.search('__ZZ_NON_EXISTENT_QUERY_99999_%%');
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);
            expect(res.data?.length).toBe(0);
        });

        it('TC-P-B6: Should support extreme length descriptions (500+ characters)', async () => {
            const longDesc = 'A'.repeat(600);
            const res = await ProductService.create({
                sku: generateSku('LONG-DESC'),
                name: 'Product with Long Description',
                description: longDesc,
                price: 20.00,
                cost: 10.00,
                categoryId: testCategoryId,
            });

            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('product', res.data.id);
                expect(res.data.description?.length).toBe(600);
            }
        });
    });
}
