// Tier 2 Boundary & Corner Cases: Discounts
import { describe, it, expect, beforeAll, afterAll } from '../runner';
import { prisma, trackEntity, cleanupTrackedEntities } from '../harness';
import { DiscountService } from '../../../src/main/services/discount.service';

export function registerDiscountBoundaryTests(): void {
    describe('Tier 2: Boundary & Corner Cases - Discounts', () => {
        const thresholdCode = `THRESH${Math.floor(1000 + Math.random() * 9000)}`;
        const expiredCode = `EXP${Math.floor(1000 + Math.random() * 9000)}`;
        const futureCode = `FUT${Math.floor(1000 + Math.random() * 9000)}`;
        const inactiveCode = `INACT${Math.floor(1000 + Math.random() * 9000)}`;

        beforeAll(async () => {
            // 1. Min purchase threshold = 100.00
            const res1 = await DiscountService.create({
                code: thresholdCode,
                name: 'Threshold Promo',
                type: 'FIXED',
                value: 10.00,
                minPurchase: 100.00,
            });
            if (res1.data) trackEntity('discount', res1.data.id);

            // 2. Expired promo (endDate in the past)
            const pastDate = new Date();
            pastDate.setDate(pastDate.getDate() - 10);
            const res2 = await DiscountService.create({
                code: expiredCode,
                name: 'Expired Promo',
                type: 'PERCENTAGE',
                value: 15,
                endDate: pastDate.toISOString(),
            });
            if (res2.data) trackEntity('discount', res2.data.id);

            // 3. Future promo (startDate in the future)
            const futureDate = new Date();
            futureDate.setDate(futureDate.getDate() + 10);
            const res3 = await DiscountService.create({
                code: futureCode,
                name: 'Future Promo',
                type: 'PERCENTAGE',
                value: 15,
                startDate: futureDate.toISOString(),
            });
            if (res3.data) trackEntity('discount', res3.data.id);

            // 4. Inactive promo
            const res4 = await DiscountService.create({
                code: inactiveCode,
                name: 'Disabled Promo',
                type: 'FIXED',
                value: 20,
            });
            if (res4.data) {
                trackEntity('discount', res4.data.id);
                await prisma.discount.update({
                    where: { id: res4.data.id },
                    data: { isActive: false },
                });
            }
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        it('TC-D-B1: Should accept discount when cart total matches minPurchase boundary exactly', async () => {
            const res = await DiscountService.validate(thresholdCode, 100.00);
            expect(res.valid).toBe(true);
            expect(res.discountAmount).toBe(10.00);
        });

        it('TC-D-B2: Should reject discount when cart total is 0.01 below minPurchase', async () => {
            const res = await DiscountService.validate(thresholdCode, 99.99);
            expect(res.valid).toBe(false);
            expect(res.error).toContain('Minimum purchase of 100 required');
        });

        it('TC-D-B3: Should reject discount with past end date (expired)', async () => {
            const res = await DiscountService.validate(expiredCode, 150.00);
            expect(res.valid).toBe(false);
            expect(res.error).toBe('Discount has expired');
        });

        it('TC-D-B4: Should reject discount with future start date (not yet active)', async () => {
            const res = await DiscountService.validate(futureCode, 150.00);
            expect(res.valid).toBe(false);
            expect(res.error).toBe('Discount is not yet active');
        });

        it('TC-D-B5: Should accept discount code regardless of case (case-insensitivity)', async () => {
            // Pass lowercase version of thresholdCode
            const res = await DiscountService.validate(thresholdCode.toLowerCase(), 120.00);
            expect(res.valid).toBe(true);
            expect(res.discount?.code).toBe(thresholdCode.toUpperCase());
        });

        it('TC-D-B6: Should reject inactive discount code', async () => {
            const res = await DiscountService.validate(inactiveCode, 100.00);
            expect(res.valid).toBe(false);
            expect(res.error).toBe('Discount is not active');
        });
    });
}
