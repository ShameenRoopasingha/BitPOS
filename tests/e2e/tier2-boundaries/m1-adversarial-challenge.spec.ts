// Tier 2 Adversarial Challenge Suite: Milestone M1 Validation
// Validates:
// 1. mockApi.ts types and runtime contract compliance (processBatchDefect, todaySalesCount, search, stats)
// 2. safeValidate schema validation with extreme/hostile inputs (prototype pollution, deep nesting, type mismatch, NaN, Infinity)
// 3. Complete absence of SettingsPage.tsx_reversed

import * as fs from 'fs';
import * as path from 'path';
import { describe, it, expect } from '../runner';
import { mockApi } from '../../../src/renderer/lib/mockApi';
import {
    safeValidate,
    CreateUserSchema,
    UpdateUserSchema,
    CreateProductSchema,
    UpdateProductSchema,
    CreateCategorySchema,
    UpdateCategorySchema,
    CreateSaleSchema,
    SaleItemInputSchema,
    CreateCustomerSchema,
    UpdateCustomerSchema,
    CreateSupplierSchema,
    UpdateSupplierSchema,
    UpdateStockSchema,
    CreateBatchSchema,
} from '../../../src/shared/schemas';

export function registerM1AdversarialChallengeTests(): void {
    describe('Tier 2: Adversarial Challenge - Milestone M1', () => {

        // =====================================================================
        // SECTION 1: mockApi.ts Types & Runtime Behavior
        // =====================================================================
        describe('1. mockApi.ts Contract & Runtime Verification', () => {
            it('TC-MOCK-1: processBatchDefect should exist, accept arguments, and return { success: true, data: true }', async () => {
                expect(typeof mockApi.inventory.processBatchDefect).toBe('function');
                const res = await mockApi.inventory.processBatchDefect('batch-test-123', 'DUMP', 5, 'Damaged during transit');
                expect(res.success).toBe(true);
                expect(res.data).toBe(true);
            });

            it('TC-MOCK-2: dashboard.getStats should return all required DashboardStats fields as numbers', async () => {
                expect(typeof mockApi.dashboard.getStats).toBe('function');
                const res = await mockApi.dashboard.getStats();
                expect(res.success).toBe(true);
                expect(res.data).toBeDefined();

                const stats = res.data!;
                expect(typeof stats.totalSales).toBe('number');
                expect(typeof stats.todaySales).toBe('number');
                expect(typeof stats.todaySalesCount).toBe('number');
                expect(typeof stats.totalProducts).toBe('number');
                expect(typeof stats.lowStockCount).toBe('number');
                expect(typeof stats.expiringCount).toBe('number');
                expect(typeof stats.expiredCount).toBe('number');
                expect(typeof stats.totalCustomers).toBe('number');

                // Numbers must be finite non-NaN
                expect(Number.isFinite(stats.todaySalesCount)).toBe(true);
                expect(Number.isNaN(stats.todaySalesCount)).toBe(false);
                expect(stats.todaySalesCount).toBeGreaterThanOrEqual(0);
            });

            it('TC-MOCK-3: products.search should handle matching, non-matching, and empty queries gracefully', async () => {
                const emptyRes = await mockApi.products.search('');
                expect(emptyRes.success).toBe(true);
                expect(Array.isArray(emptyRes.data)).toBe(true);
                expect(emptyRes.data!.length).toBeGreaterThan(0);

                const matchRes = await mockApi.products.search('Cola');
                expect(matchRes.success).toBe(true);
                expect(Array.isArray(matchRes.data)).toBe(true);
                expect(matchRes.data!.some(p => p.name.includes('Cola'))).toBe(true);

                const noMatchRes = await mockApi.products.search('__NON_EXISTENT_PRODUCT_XYZ_999__');
                expect(noMatchRes.success).toBe(true);
                expect(Array.isArray(noMatchRes.data)).toBe(true);
                expect(noMatchRes.data!.length).toBe(0);
            });

            it('TC-MOCK-4: inventory.getLowStock and getStock should return valid mock data', async () => {
                const lowRes = await mockApi.inventory.getLowStock();
                expect(lowRes.success).toBe(true);
                expect(Array.isArray(lowRes.data)).toBe(true);

                const stockRes = await mockApi.inventory.getStock('prod-1');
                expect(stockRes.success).toBe(true);
            });

            it('TC-MOCK-5: license.activate should reject invalid credentials and succeed with demo credentials', async () => {
                const failRes = await mockApi.license.activate('bad@email.com', 'wrong');
                expect(failRes.success).toBe(false);
                expect(failRes.error).toBeDefined();

                const passRes = await mockApi.license.activate('demo@pos.local', 'demo123');
                expect(passRes.success).toBe(true);
                expect(passRes.status?.isActive).toBe(true);
            });
        });

        // =====================================================================
        // SECTION 2: safeValidate Schema Validation with Extreme Adversarial Inputs
        // =====================================================================
        describe('2. safeValidate Schema Stress-Testing', () => {

            // --- 2.1 Prototype Pollution Attempts ---
            it('TC-SCHEMA-PROTO-1: Should resist prototype pollution attempts via __proto__ and constructor', () => {
                const pollutionPayload = JSON.parse(`{
                    "__proto__": { "pollutedProp": "INJECTED" },
                    "constructor": { "prototype": { "pollutedConstructor": "INJECTED" } },
                    "email": "attacker@evil.com",
                    "password": "validPassword123",
                    "name": "Attacker",
                    "role": "SHOP_OWNER"
                }`);

                const result = safeValidate(CreateUserSchema, pollutionPayload);
                expect(result.success).toBe(true);
                if (result.success) {
                    // Strips unmodeled keys
                    expect((result.data as any).pollutedProp).toBeUndefined();
                    expect((result.data as any).constructor?.prototype?.pollutedConstructor).toBeUndefined();
                }

                // Global Object prototype must NOT be polluted
                expect((Object.prototype as any).pollutedProp).toBeUndefined();
                expect((Object.prototype as any).pollutedConstructor).toBeUndefined();
                expect(({} as any).pollutedProp).toBeUndefined();
            });

            it('TC-SCHEMA-PROTO-2: Should handle Object.create(null) dictionary without prototype', () => {
                const nullProtoObj = Object.create(null);
                nullProtoObj.email = 'clean@user.com';
                nullProtoObj.password = 'password123';
                nullProtoObj.name = 'Clean User';
                nullProtoObj.role = 'CASHIER';

                const result = safeValidate(CreateUserSchema, nullProtoObj);
                expect(result.success).toBe(true);
            });

            // --- 2.2 Deeply Nested & Recursive Objects ---
            it('TC-SCHEMA-NEST-1: Should safely reject arbitrary deeply nested unknown objects (depth 50)', () => {
                let deep: any = { leaf: 'data' };
                for (let i = 0; i < 50; i++) {
                    deep = { nested: deep };
                }

                const result = safeValidate(CreateUserSchema, deep);
                expect(result.success).toBe(false);
                if (!result.success) {
                    expect(result.error).toContain('Validation error');
                }
            });

            it('TC-SCHEMA-NEST-2: Should reject nested array structure in SaleItemInputSchema without stack overflow', () => {
                let deepArray: any = [1, 2, 3];
                for (let i = 0; i < 20; i++) {
                    deepArray = [deepArray];
                }

                const result = safeValidate(CreateSaleSchema, {
                    items: deepArray,
                    tax: 0,
                    paymentType: 'CASH',
                });

                expect(result.success).toBe(false);
                if (!result.success) {
                    expect(result.error).toContain('Validation error');
                }
            });

            it('TC-SCHEMA-CIRCULAR-1: Should handle self-referencing circular objects without crashing', () => {
                const circularObj: any = {
                    email: 'circular@test.com',
                    password: 'password123',
                    name: 'Circular',
                    role: 'CASHIER',
                };
                circularObj.self = circularObj;

                const result = safeValidate(CreateUserSchema, circularObj);
                expect(result.success).toBe(true);
                if (result.success) {
                    // Unknown circular property is stripped
                    expect((result.data as any).self).toBeUndefined();
                }
            });

            // --- 2.3 Arrays Instead of Objects / Objects Instead of Arrays ---
            it('TC-SCHEMA-TYPE-1: Should reject arrays passed where object is expected with clean error message', () => {
                const resArray = safeValidate(CreateUserSchema, [1, 2, 3]);
                expect(resArray.success).toBe(false);
                if (!resArray.success) {
                    expect(resArray.error).toContain('Expected object, received array');
                }

                const resEmptyArray = safeValidate(CreateProductSchema, []);
                expect(resEmptyArray.success).toBe(false);
                if (!resEmptyArray.success) {
                    expect(resEmptyArray.error).toContain('Expected object, received array');
                }
            });

            it('TC-SCHEMA-TYPE-2: Should reject objects passed where array is expected in CreateSaleSchema.items', () => {
                const res = safeValidate(CreateSaleSchema, {
                    items: { productId: '11111111-1111-1111-1111-111111111111', quantity: 1, price: 10 },
                    tax: 0,
                    paymentType: 'CASH',
                });

                expect(res.success).toBe(false);
                if (!res.success) {
                    expect(res.error).toContain('items: Expected array, received object');
                }
            });

            it('TC-SCHEMA-TYPE-3: Should reject primitive scalars passed to object schemas without throwing', () => {
                const primitives = [null, undefined, '', 'hello', 0, 42, -1, true, false, Symbol('sym'), BigInt(123)];

                for (const prim of primitives) {
                    const res = safeValidate(CreateUserSchema, prim);
                    expect(res.success).toBe(false);
                    if (!res.success) {
                        expect(res.error).toContain('Validation error');
                    }
                }
            });

            // --- 2.4 NaN, Infinity, -Infinity in Numbers ---
            it('TC-SCHEMA-NUM-1: Should strictly reject NaN in price, cost, quantity, tax, discount', () => {
                const resProdNanPrice = safeValidate(CreateProductSchema, {
                    sku: 'NAN-PRICE',
                    name: 'NaN Product',
                    price: NaN,
                    cost: 10,
                    categoryId: '11111111-1111-1111-1111-111111111111',
                });
                expect(resProdNanPrice.success).toBe(false);
                if (!resProdNanPrice.success) {
                    expect(resProdNanPrice.error).toContain('price: Expected number, received nan');
                }

                const resProdNanCost = safeValidate(CreateProductSchema, {
                    sku: 'NAN-COST',
                    name: 'NaN Product',
                    price: 20,
                    cost: NaN,
                    categoryId: '11111111-1111-1111-1111-111111111111',
                });
                expect(resProdNanCost.success).toBe(false);
                if (!resProdNanCost.success) {
                    expect(resProdNanCost.error).toContain('cost: Expected number, received nan');
                }

                const resSaleNanTax = safeValidate(CreateSaleSchema, {
                    items: [{ productId: '11111111-1111-1111-1111-111111111111', quantity: 1, price: 10 }],
                    tax: NaN,
                    paymentType: 'CASH',
                });
                expect(resSaleNanTax.success).toBe(false);
                if (!resSaleNanTax.success) {
                    expect(resSaleNanTax.error).toContain('tax: Expected number, received nan');
                }
            });

            it('TC-SCHEMA-NUM-2: Should reject negative infinity and enforce integer requirements against Infinity', () => {
                const resNegInf = safeValidate(CreateProductSchema, {
                    sku: 'NEG-INF',
                    name: 'Neg Inf Product',
                    price: -Infinity,
                    cost: 10,
                    categoryId: '11111111-1111-1111-1111-111111111111',
                });
                expect(resNegInf.success).toBe(false);
                if (!resNegInf.success) {
                    expect(resNegInf.error).toContain('price: Price must be positive');
                }

                // Integer fields must reject Infinity because Number.isInteger(Infinity) === false
                const resInfQty = safeValidate(SaleItemInputSchema, {
                    productId: '11111111-1111-1111-1111-111111111111',
                    quantity: Infinity,
                    price: 10,
                });
                expect(resInfQty.success).toBe(false);
                if (!resInfQty.success) {
                    expect(resInfQty.error).toContain('quantity: Expected integer');
                }
            });

            it('TC-SCHEMA-NUM-3: Should reject negative numbers where positive/nonnegative is required', () => {
                const resNegativePrice = safeValidate(CreateProductSchema, {
                    sku: 'NEG-PRICE',
                    name: 'Negative Price',
                    price: -5.00,
                    cost: 10,
                    categoryId: '11111111-1111-1111-1111-111111111111',
                });
                expect(resNegativePrice.success).toBe(false);
                if (!resNegativePrice.success) {
                    expect(resNegativePrice.error).toContain('Price must be positive');
                }

                const resNegativeTax = safeValidate(CreateSaleSchema, {
                    items: [{ productId: '11111111-1111-1111-1111-111111111111', quantity: 1, price: 10 }],
                    tax: -1,
                    paymentType: 'CASH',
                });
                expect(resNegativeTax.success).toBe(false);
                if (!resNegativeTax.success) {
                    expect(resNegativeTax.error).toContain('Tax must be non-negative');
                }
            });

            // --- 2.5 Field Path Formatting and Error Concatenation ---
            it('TC-SCHEMA-FMT-1: Should aggregate multiple field errors cleanly formatted with field paths', () => {
                const badUser = {
                    email: 'not-an-email',
                    password: '123', // too short
                    name: 'x',       // too short
                    role: 'SUPER_ADMIN_INVALID',
                };

                const res = safeValidate(CreateUserSchema, badUser);
                expect(res.success).toBe(false);
                if (!res.success) {
                    expect(res.error).toContain('email: Invalid email address');
                    expect(res.error).toContain('password: Password must be at least 6 characters');
                    expect(res.error).toContain('name: Name must be at least 2 characters');
                    expect(res.error).toContain('role: Invalid enum value');
                }
            });

            // --- 2.6 Valid Payloads Integrity ---
            it('TC-SCHEMA-VALID-1: Should validate and strip extra properties on completely valid payloads', () => {
                const validUser = {
                    email: 'legit.user@company.org',
                    password: 'superSecret123',
                    name: 'Jane Doe',
                    role: 'CASHIER' as const,
                    extraJunk: 'should-be-stripped',
                    anotherField: 9999,
                };

                const res = safeValidate(CreateUserSchema, validUser);
                expect(res.success).toBe(true);
                if (res.success) {
                    expect(res.data.email).toBe('legit.user@company.org');
                    expect(res.data.name).toBe('Jane Doe');
                    expect(res.data.role).toBe('CASHIER');
                    expect((res.data as any).extraJunk).toBeUndefined();
                    expect((res.data as any).anotherField).toBeUndefined();
                }
            });
        });

        // =====================================================================
        // SECTION 3: SettingsPage.tsx_reversed Inaccessibility & Absence
        // =====================================================================
        describe('3. SettingsPage.tsx_reversed Absence Verification', () => {
            it('TC-REVERSED-1: Should verify that SettingsPage.tsx_reversed does not exist in renderer/pages', () => {
                const reversedPath = path.resolve(process.cwd(), 'src/renderer/pages/SettingsPage.tsx_reversed');
                const exists = fs.existsSync(reversedPath);
                expect(exists).toBe(false);
            });

            it('TC-REVERSED-2: Should verify that SettingsPage.tsx_reversed cannot be read via filesystem', () => {
                const reversedPath = path.resolve(process.cwd(), 'src/renderer/pages/SettingsPage.tsx_reversed');
                expect(() => {
                    fs.readFileSync(reversedPath, 'utf-8');
                }).toThrow();
            });

            it('TC-REVERSED-3: Should verify that valid SettingsPage.tsx exists and is readable', () => {
                const normalPath = path.resolve(process.cwd(), 'src/renderer/pages/SettingsPage.tsx');
                const exists = fs.existsSync(normalPath);
                expect(exists).toBe(true);

                const content = fs.readFileSync(normalPath, 'utf-8');
                expect(content.length).toBeGreaterThan(0);
                expect(content).toContain('export function SettingsPage');
            });
        });
    });
}
