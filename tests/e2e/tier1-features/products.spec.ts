// Tier 1 Feature Coverage: Products
import { describe, it, expect, beforeAll, afterAll } from '../runner';
import { prisma, trackEntity, generateSku, cleanupTrackedEntities } from '../harness';
import { ProductService } from '../../../src/main/services/product.service';
import { CategoryService } from '../../../src/main/services/category.service';

export function registerProductFeatureTests(): void {
    describe('Tier 1: Feature Coverage - Products', () => {
        let testCategoryId: string;
        let createdProductId: string;
        const testSku = generateSku('PROD-T1');

        beforeAll(async () => {
            const catRes = await CategoryService.create({ name: `Category_${Date.now()}` });
            if (catRes.success && catRes.data) {
                testCategoryId = catRes.data.id;
                trackEntity('category', testCategoryId);
            }
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-P1: Should create a product with initial stock and create linked inventory record', async () => {
            const createRes = await ProductService.create({
                sku: testSku,
                name: 'Organic Honey 500g',
                description: 'Pure raw honey from local beekeepers',
                price: 15.50,
                cost: 9.00,
                categoryId: testCategoryId,
                initialStock: 25,
                minStock: 5,
            });

            expect(createRes.success).toBe(true);
            expect(createRes.data).toBeDefined();
            if (createRes.data) {
                createdProductId = createRes.data.id;
                trackEntity('product', createdProductId);
                expect(createRes.data.sku).toBe(testSku);
                expect(createRes.data.name).toBe('Organic Honey 500g');
                expect(createRes.data.price).toBe(15.50);
                expect(createRes.data.cost).toBe(9.00);

                // Verify inventory record was created
                const inv = await prisma.inventory.findUnique({
                    where: { productId: createdProductId },
                });
                expect(inv).toBeDefined();
                expect(inv?.quantity).toBe(25);
                expect(inv?.minStock).toBe(5);
            }
        });

        it('TC-P2: Should list all products including the newly created product', async () => {
            const listRes = await ProductService.getAll();
            expect(listRes.success).toBe(true);
            expect(Array.isArray(listRes.data)).toBe(true);

            const found = listRes.data?.find(p => p.sku === testSku);
            expect(found).toBeDefined();
            expect(found?.name).toBe('Organic Honey 500g');
        });

        it('TC-P3: Should retrieve product by ID with full relations', async () => {
            const getRes = await ProductService.getById(createdProductId);
            expect(getRes.success).toBe(true);
            expect(getRes.data).toBeDefined();
            expect(getRes.data?.id).toBe(createdProductId);
            expect(getRes.data?.categoryId).toBe(testCategoryId);
            expect(getRes.data?.inventory).toBeDefined();
            expect(getRes.data?.inventory?.quantity).toBe(25);
        });

        it('TC-P4: Should update product price, cost, and name successfully', async () => {
            const updateRes = await ProductService.update(createdProductId, {
                name: 'Organic Honey 500g (Premium)',
                price: 17.50,
                cost: 10.00,
            });

            expect(updateRes.success).toBe(true);
            expect(updateRes.data?.name).toBe('Organic Honey 500g (Premium)');
            expect(updateRes.data?.price).toBe(17.50);
            expect(updateRes.data?.cost).toBe(10.00);
        });

        it('TC-P5: Should search products by keyword and return matches', async () => {
            const searchRes = await ProductService.search('Honey');
            expect(searchRes.success).toBe(true);
            expect(Array.isArray(searchRes.data)).toBe(true);

            const matched = searchRes.data?.some(p => p.id === createdProductId);
            expect(matched).toBe(true);
        });

        it('TC-P6: Should prevent creating duplicate product with existing SKU', async () => {
            const duplicateRes = await ProductService.create({
                sku: testSku,
                name: 'Duplicate SKU Product',
                price: 20.00,
                cost: 10.00,
                categoryId: testCategoryId,
            });

            expect(duplicateRes.success).toBe(false);
            expect(duplicateRes.error).toBe('SKU already exists');
        });

        it('TC-P7: Should delete product and remove linked inventory record', async () => {
            // Create a temporary product to delete
            const tempSku = generateSku('PROD-DEL');
            const tempRes = await ProductService.create({
                sku: tempSku,
                name: 'Temporary Deletion Product',
                price: 10.00,
                cost: 5.00,
                categoryId: testCategoryId,
                initialStock: 10,
            });

            expect(tempRes.success).toBe(true);
            const tempId = tempRes.data!.id;

            const deleteRes = await ProductService.delete(tempId);
            expect(deleteRes.success).toBe(true);

            // Verify product is soft-deleted
            const checkProd = await prisma.product.findUnique({ where: { id: tempId } });
            expect(checkProd).toBeDefined();
            expect(checkProd?.deletedAt).toBeDefined();
            expect(checkProd?.isActive).toBe(false);

            const readRes = await ProductService.getById(tempId);
            expect(readRes.success).toBe(false);

            const allRes = await ProductService.getAll();
            expect(allRes.data?.some(p => p.id === tempId)).toBe(false);

            // Verify inventory is also soft-deleted
            const checkInv = await prisma.inventory.findUnique({ where: { productId: tempId } });
            expect(checkInv).toBeDefined();
            expect(checkInv?.deletedAt).toBeDefined();
        });
    });
}
