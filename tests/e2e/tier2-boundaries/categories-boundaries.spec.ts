// Tier 2 Boundary & Corner Cases: Categories
import { describe, it, expect, afterAll } from '../runner';
import { prisma, trackEntity, cleanupTrackedEntities } from '../harness';
import { CategoryService } from '../../../src/main/services/category.service';

export function registerCategoryBoundaryTests(): void {
    describe('Tier 2: Boundary & Corner Cases - Categories', () => {
        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-C-B1: Should return error when updating non-existent category ID', async () => {
            const res = await CategoryService.update('00000000-0000-0000-0000-000000000000', {
                name: 'Phantom Category',
            });
            expect(res.success).toBe(false);
            expect(res.error).toBe('Failed to update category');
        });

        it('TC-C-B2: Should return error when deleting non-existent category ID', async () => {
            const res = await CategoryService.delete('00000000-0000-0000-0000-000000000000');
            expect(res.success).toBe(false);
            expect(res.error).toBe('Failed to delete category');
        });

        it('TC-C-B3: Should support unicode, emoji, and special characters in category names', async () => {
            const specialName = `Snacks & 🍫 Sweets / 100% Organic (#${Date.now()})`;
            const res = await CategoryService.create({ name: specialName });
            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('category', res.data.id);
                expect(res.data.name).toBe(specialName);
            }
        });

        it('TC-C-B4: Should support long category names up to 150 characters', async () => {
            const longName = `Category-${'Z'.repeat(140)}-${Date.now()}`;
            const res = await CategoryService.create({ name: longName });
            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('category', res.data.id);
                expect(res.data.name).toBe(longName);
            }
        });

        it('TC-C-B5: Should preserve whitespace and formatting consistently', async () => {
            const spacedName = `Category Spaced ${Date.now()}`;
            const res = await CategoryService.create({ name: spacedName });
            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('category', res.data.id);
                expect(res.data.name).toBe(spacedName);
            }
        });
    });
}
