// Tier 2 Boundary & Corner Cases: Suppliers
import { describe, it, expect, afterAll } from '../runner';
import { prisma, trackEntity, cleanupTrackedEntities } from '../harness';
import { SupplierService } from '../../../src/main/services/supplier.service';

export function registerSupplierBoundaryTests(): void {
    describe('Tier 2: Boundary & Corner Cases - Suppliers', () => {
        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-SP-B1: Should return error when querying non-existent supplier ID', async () => {
            const res = await SupplierService.getById('00000000-0000-0000-0000-000000000000');
            expect(res.success).toBe(false);
            expect(res.error).toBe('Supplier not found');
        });

        it('TC-SP-B2: Should return error when updating non-existent supplier ID', async () => {
            const res = await SupplierService.update('00000000-0000-0000-0000-000000000000', {
                company: 'Phantom Logistics',
            });
            expect(res.success).toBe(false);
            expect(res.error).toBe('Failed to update supplier');
        });

        it('TC-SP-B3: Should return error when deleting non-existent supplier ID', async () => {
            const res = await SupplierService.delete('00000000-0000-0000-0000-000000000000');
            expect(res.success).toBe(false);
            expect(res.error).toBe('Failed to delete supplier');
        });

        it('TC-SP-B4: Should support supplier creation without optional attributes', async () => {
            const res = await SupplierService.create({
                name: 'Minimal Vendor Ltd',
            });

            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('supplier', res.data.id);
                expect(res.data.email).toBeNull();
                expect(res.data.company).toBeNull();
            }
        });

        it('TC-SP-B5: Should support extensive notes and specifications (500+ characters)', async () => {
            const longNotes = 'Quality Specs: '.concat('X'.repeat(550));
            const res = await SupplierService.create({
                name: `Enterprise Partner ${Date.now()}`,
                notes: longNotes,
            });

            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('supplier', res.data.id);
                expect(res.data.notes?.length).toBeGreaterThan(500);
            }
        });

        it('TC-SP-B6: Should allow setting supplier to inactive', async () => {
            const res = await SupplierService.create({ name: 'Seasonal Vendor' });
            expect(res.success).toBe(true);
            const supId = res.data!.id;
            trackEntity('supplier', supId);

            const updateRes = await SupplierService.update(supId, { isActive: false });
            expect(updateRes.success).toBe(true);
            expect(updateRes.data?.isActive).toBe(false);
        });
    });
}
