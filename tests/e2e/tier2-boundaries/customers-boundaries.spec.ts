// Tier 2 Boundary & Corner Cases: Customers
import { describe, it, expect, afterAll } from '../runner';
import { prisma, trackEntity, cleanupTrackedEntities } from '../harness';
import { CustomerService } from '../../../src/main/services/customer.service';

export function registerCustomerBoundaryTests(): void {
    describe('Tier 2: Boundary & Corner Cases - Customers', () => {
        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-CU-B1: Should return error when querying non-existent customer ID', async () => {
            const res = await CustomerService.getById('00000000-0000-0000-0000-000000000000');
            expect(res.success).toBe(false);
            expect(res.error).toBe('Customer not found');
        });

        it('TC-CU-B2: Should return error when updating non-existent customer ID', async () => {
            const res = await CustomerService.update('00000000-0000-0000-0000-000000000000', {
                name: 'Phantom Customer',
            });
            expect(res.success).toBe(false);
            expect(res.error).toBe('Failed to update customer');
        });

        it('TC-CU-B3: Should return error when deleting non-existent customer ID', async () => {
            const res = await CustomerService.delete('00000000-0000-0000-0000-000000000000');
            expect(res.success).toBe(false);
            expect(res.error).toBe('Failed to delete customer');
        });

        it('TC-CU-B4: Should support unicode, accents, and hyphens in customer name', async () => {
            const specialName = `María José Peña-Nuñez ${Date.now()}`;
            const res = await CustomerService.create({ name: specialName });
            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('customer', res.data.id);
                expect(res.data.name).toBe(specialName);
            }
        });

        it('TC-CU-B5: Should support customer creation with undefined optional attributes', async () => {
            const res = await CustomerService.create({
                name: 'Barebones Customer',
                email: undefined,
                phone: undefined,
                address: undefined,
                notes: undefined,
                nid: undefined,
            });

            expect(res.success).toBe(true);
            if (res.data) {
                trackEntity('customer', res.data.id);
                expect(res.data.email).toBeNull();
                expect(res.data.phone).toBeNull();
            }
        });

        it('TC-CU-B6: Should handle search queries containing regex meta-characters without crashing', async () => {
            const metaQuery = '.*+?^${}()|[]\\';
            const res = await CustomerService.search(metaQuery);
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);
        });
    });
}
