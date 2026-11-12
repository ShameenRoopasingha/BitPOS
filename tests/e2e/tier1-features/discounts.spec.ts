// Tier 1 Feature Coverage: Discounts & Promotions
import { describe, it, expect, afterAll } from '../runner';
import { prisma, trackEntity, cleanupTrackedEntities } from '../harness';
import { DiscountService } from '../../../src/main/services/discount.service';

export function registerDiscountFeatureTests(): void {
    describe('Tier 1: Feature Coverage - Discounts', () => {
        let createdPercentageDiscountId: string;
        let createdFixedDiscountId: string;
        const pctCode = `PROMO${Math.floor(1000 + Math.random() * 9000)}`;
        const fixCode = `FLAT${Math.floor(1000 + Math.random() * 9000)}`;

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-D1: Should create a PERCENTAGE discount with bounds and constraints', async () => {
            const res = await DiscountService.create({
                code: pctCode,
                name: 'Spring Clearance 20%',
                type: 'PERCENTAGE',
                value: 20,
                minPurchase: 50.00,
                maxDiscount: 25.00,
                usageLimit: 100,
            });

            expect(res.success).toBe(true);
            expect(res.data).toBeDefined();
            if (res.data) {
                createdPercentageDiscountId = res.data.id;
                trackEntity('discount', createdPercentageDiscountId);
                expect(res.data.code).toBe(pctCode);
                expect(res.data.type).toBe('PERCENTAGE');
                expect(res.data.value).toBe(20);
                expect(res.data.minPurchase).toBe(50.00);
                expect(res.data.maxDiscount).toBe(25.00);
            }
        });

        it('TC-D2: Should create a FIXED amount discount promotion', async () => {
            const res = await DiscountService.create({
                code: fixCode,
                name: 'Flat Rs. 15 Voucher',
                type: 'FIXED',
                value: 15.00,
                minPurchase: 60.00,
            });

            expect(res.success).toBe(true);
            if (res.data) {
                createdFixedDiscountId = res.data.id;
                trackEntity('discount', createdFixedDiscountId);
                expect(res.data.code).toBe(fixCode);
                expect(res.data.type).toBe('FIXED');
                expect(res.data.value).toBe(15.00);
            }
        });

        it('TC-D3: Should list all active promotions', async () => {
            const res = await DiscountService.getAll();
            expect(res.success).toBe(true);
            expect(Array.isArray(res.data)).toBe(true);

            const found = res.data?.find(d => d.code === pctCode);
            expect(found).toBeDefined();
        });

        it('TC-D4: Should validate percentage discount when cart exceeds minPurchase', async () => {
            // Cart total 80 -> 20% of 80 is 16 (under maxDiscount 25)
            const res = await DiscountService.validate(pctCode, 80.00);
            expect(res.valid).toBe(true);
            expect(res.discountAmount).toBe(16.00);
            expect(res.discount?.code).toBe(pctCode);
        });

        it('TC-D5: Should cap percentage discount amount when it exceeds maxDiscount', async () => {
            // Cart total 200 -> 20% of 200 is 40, but capped at maxDiscount 25
            const res = await DiscountService.validate(pctCode, 200.00);
            expect(res.valid).toBe(true);
            expect(res.discountAmount).toBe(25.00);
        });

        it('TC-D6: Should reject discount application when cart is below minPurchase requirement', async () => {
            // Cart total 40 is below minPurchase 50
            const res = await DiscountService.validate(pctCode, 40.00);
            expect(res.valid).toBe(false);
            expect(res.error).toContain('Minimum purchase');
        });

        it('TC-D7: Should reject duplicate discount code creation', async () => {
            const res = await DiscountService.create({
                code: pctCode,
                name: 'Duplicate Promo Code',
                type: 'PERCENTAGE',
                value: 10,
            });

            expect(res.success).toBe(false);
            expect(res.error).toBe('Discount code already exists');
        });

        it('TC-D8: Should delete discount and exclude it from active listings', async () => {
            const tempCode = `TMP_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
            const createRes = await DiscountService.create({
                code: tempCode,
                name: 'Temporary Code',
                type: 'FIXED',
                value: 5,
            });
            expect(createRes.success).toBe(true);
            const tempId = createRes.data!.id;

            const delRes = await DiscountService.delete(tempId);
            expect(delRes.success).toBe(true);

            // Verify not present in getAll
            const allRes = await DiscountService.getAll();
            const found = allRes.data?.find(d => d.id === tempId);
            expect(found).toBeUndefined();
        });
    });
}
