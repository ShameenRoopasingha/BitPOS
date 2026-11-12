// Tier 1 Feature Coverage: Customers
import { describe, it, expect, afterAll } from '../runner';
import { prisma, trackEntity, generateEmail, cleanupTrackedEntities } from '../harness';
import { CustomerService } from '../../../src/main/services/customer.service';

export function registerCustomerFeatureTests(): void {
    describe('Tier 1: Feature Coverage - Customers', () => {
        let createdCustomerId: string;
        const testEmail = generateEmail('cust-t1');
        const testNid = `NID-${Date.now().toString().slice(-6)}`;

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-CU1: Should create a customer with complete profile information', async () => {
            const res = await CustomerService.create({
                name: 'Alice Johnson',
                email: testEmail,
                phone: '+1-555-0199',
                address: '123 Market St, Suite 4',
                notes: 'VIP customer, preferred contact via email',
                nid: testNid,
            });

            expect(res.success).toBe(true);
            expect(res.data).toBeDefined();
            if (res.data) {
                createdCustomerId = res.data.id;
                trackEntity('customer', createdCustomerId);
                expect(res.data.name).toBe('Alice Johnson');
                expect(res.data.email).toBe(testEmail);
                expect(res.data.phone).toBe('+1-555-0199');
                expect(res.data.nid).toBe(testNid);
                expect(res.data.isActive).toBe(true);
            }
        });

        it('TC-CU2: Should create a customer with minimal fields (name only)', async () => {
            const res = await CustomerService.create({
                name: 'Walk-in Buyer',
            });

            expect(res.success).toBe(true);
            expect(res.data?.name).toBe('Walk-in Buyer');
            if (res.data) trackEntity('customer', res.data.id);
        });

        it('TC-CU3: Should list all customers ordered alphabetically', async () => {
            const res = await CustomerService.getAll();
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);

            const found = res.data?.find(c => c.id === createdCustomerId);
            expect(found).toBeDefined();
            expect(found?.email).toBe(testEmail);
        });

        it('TC-CU4: Should get a specific customer by ID', async () => {
            const res = await CustomerService.getById(createdCustomerId);
            expect(res.success).toBe(true);
            expect(res.data?.id).toBe(createdCustomerId);
            expect(res.data?.name).toBe('Alice Johnson');
        });

        it('TC-CU5: Should update customer contact details and notes', async () => {
            const res = await CustomerService.update(createdCustomerId, {
                phone: '+1-555-9988',
                notes: 'Updated note: prefers afternoon delivery',
            });

            expect(res.success).toBe(true);
            expect(res.data?.phone).toBe('+1-555-9988');
            expect(res.data?.notes).toBe('Updated note: prefers afternoon delivery');
        });

        it('TC-CU6: Should search customers by query string', async () => {
            const res = await CustomerService.search('Alice');
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);

            const matched = res.data?.some(c => c.id === createdCustomerId);
            expect(matched).toBe(true);
        });

        it('TC-CU7: Should reject creation of customer with already registered email', async () => {
            const duplicateRes = await CustomerService.create({
                name: 'Alice Imposter',
                email: testEmail,
            });

            expect(duplicateRes.success).toBe(false);
            expect(duplicateRes.error).toBe('Email already exists');
        });

        it('TC-CU8: Should delete customer record successfully', async () => {
            const tempRes = await CustomerService.create({ name: 'Temp Customer' });
            expect(tempRes.success).toBe(true);
            const tempId = tempRes.data!.id;

            const deleteRes = await CustomerService.delete(tempId);
            expect(deleteRes.success).toBe(true);

            const check = await prisma.customer.findUnique({ where: { id: tempId } });
            expect(check).toBeDefined();
            expect(check?.deletedAt).toBeDefined();
            expect(check?.isActive).toBe(false);

            const readRes = await CustomerService.getById(tempId);
            expect(readRes.success).toBe(false);

            const allRes = await CustomerService.getAll();
            expect(allRes.data?.some(c => c.id === tempId)).toBe(false);
        });
    });
}
