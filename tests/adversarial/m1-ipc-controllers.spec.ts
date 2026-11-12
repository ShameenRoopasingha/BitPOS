// Adversarial & Stress Test Suite: 11 IPC Mutation Controllers + Extended IPC Endpoints
// Tests invalid, boundary, malformed, and stress inputs across all 11 mutation endpoints and controllers.

import '../e2e/bootstrap';
import { describe, it, expect, beforeAll, afterAll } from '../e2e/runner';
import { IPC_CHANNELS } from '../../src/shared/ipc';
import { registerAllControllers } from '../../src/main/controllers';
import { ensureAuthenticatedUser, cleanupTrackedEntities } from '../e2e/harness';

export function registerIpcControllerStressTests(): void {
    describe('M1 Adversarial Suite: 11 IPC Controllers Stress & Boundary Tests', () => {
        const handlers = new Map<string, Function>();

        beforeAll(async () => {
            await ensureAuthenticatedUser();

            // Mock IpcMain to capture registered IPC handlers
            const mockIpcMain = {
                handle: (channel: string, listener: Function) => {
                    handlers.set(channel, listener);
                },
                on: () => {},
                removeHandler: () => {},
            } as any;

            registerAllControllers(mockIpcMain);
        });

        afterAll(async () => {
            await cleanupTrackedEntities();
        });

        // Helper to invoke an IPC handler safely and assert { success: false, error: string }
        async function assertRejectionResponse(channel: string, ...args: any[]): Promise<any> {
            const handler = handlers.get(channel);
            expect(handler).toBeDefined();

            let result: any;
            let threw = false;
            try {
                result = await handler({}, ...args);
            } catch (err) {
                threw = true;
                result = err;
            }

            expect(threw).toBe(false);
            expect(result).toBeDefined();
            expect(result.success).toBe(false);
            expect(typeof result.error).toBe('string');
            expect(result.error.length > 0).toBe(true);
            return result;
        }

        // -----------------------------------------------------------------
        // 1. USERS_CREATE
        // -----------------------------------------------------------------
        describe('1. USERS_CREATE (users:create)', () => {
            it('rejects empty object payload {}', async () => {
                const res = await assertRejectionResponse(IPC_CHANNELS.USERS_CREATE, {});
                expect(res.error).toContain('Validation error');
            });

            it('rejects null and undefined payloads', async () => {
                await assertRejectionResponse(IPC_CHANNELS.USERS_CREATE, null);
                await assertRejectionResponse(IPC_CHANNELS.USERS_CREATE, undefined);
            });

            it('rejects primitive inputs (string, number, boolean, array)', async () => {
                await assertRejectionResponse(IPC_CHANNELS.USERS_CREATE, 'malicious_string');
                await assertRejectionResponse(IPC_CHANNELS.USERS_CREATE, 12345);
                await assertRejectionResponse(IPC_CHANNELS.USERS_CREATE, true);
                await assertRejectionResponse(IPC_CHANNELS.USERS_CREATE, [{}]);
            });

            it('rejects invalid email formats', async () => {
                const badEmails = [
                    'not-an-email',
                    '@missinguser.com',
                    'user@',
                    'user space@domain.com',
                    '',
                    'user@.com',
                    12345,
                    null,
                ];
                for (const email of badEmails) {
                    const res = await assertRejectionResponse(IPC_CHANNELS.USERS_CREATE, {
                        email,
                        password: 'password123',
                        name: 'Adversarial Tester',
                        role: 'CASHIER',
                    });
                    expect(res.error).toContain('email');
                }
            });

            it('rejects short passwords (< 6 chars) and missing passwords', async () => {
                const badPasswords = ['', '123', 'short', 12345, null];
                for (const password of badPasswords) {
                    await assertRejectionResponse(IPC_CHANNELS.USERS_CREATE, {
                        email: 'valid@example.com',
                        password,
                        name: 'Adversarial Tester',
                        role: 'CASHIER',
                    });
                }
            });

            it('rejects invalid names (< 2 chars, non-string, null)', async () => {
                const badNames = ['', 'a', null, 1234, {}];
                for (const name of badNames) {
                    await assertRejectionResponse(IPC_CHANNELS.USERS_CREATE, {
                        email: 'valid@example.com',
                        password: 'password123',
                        name,
                        role: 'CASHIER',
                    });
                }
            });

            it('rejects invalid roles and enum injections', async () => {
                const badRoles = ['SUPER_ADMIN', 'ROOT', 'HACKER', '', null, 99];
                for (const role of badRoles) {
                    await assertRejectionResponse(IPC_CHANNELS.USERS_CREATE, {
                        email: 'valid@example.com',
                        password: 'password123',
                        name: 'Adversarial Tester',
                        role,
                    });
                }
            });

            it('handles extra undefined/malicious fields and prototype pollution safely', async () => {
                await assertRejectionResponse(IPC_CHANNELS.USERS_CREATE, {
                    __proto__: { admin: true },
                    constructor: { prototype: { poll: true } },
                    extraGarbageField: 'unsupported',
                });
            });
        });

        // -----------------------------------------------------------------
        // 2. USERS_UPDATE
        // -----------------------------------------------------------------
        describe('2. USERS_UPDATE (users:update)', () => {
            it('rejects null and undefined data payloads', async () => {
                await assertRejectionResponse(IPC_CHANNELS.USERS_UPDATE, 'some-user-id', null);
                await assertRejectionResponse(IPC_CHANNELS.USERS_UPDATE, 'some-user-id', undefined);
                await assertRejectionResponse(IPC_CHANNELS.USERS_UPDATE, 'some-user-id', 'invalid_string');
            });

            it('rejects update with non-existent user ID and empty object {}', async () => {
                await assertRejectionResponse(IPC_CHANNELS.USERS_UPDATE, 'non-existent-uuid-999', {});
            });

            it('rejects update with null or undefined user ID', async () => {
                await assertRejectionResponse(IPC_CHANNELS.USERS_UPDATE, null, { name: 'Valid Name' });
                await assertRejectionResponse(IPC_CHANNELS.USERS_UPDATE, undefined, { name: 'Valid Name' });
            });

            it('rejects invalid email formats during update', async () => {
                await assertRejectionResponse(IPC_CHANNELS.USERS_UPDATE, 'some-id', { email: 'bad-email' });
                await assertRejectionResponse(IPC_CHANNELS.USERS_UPDATE, 'some-id', { email: 1234 });
            });

            it('rejects short passwords and names during update', async () => {
                await assertRejectionResponse(IPC_CHANNELS.USERS_UPDATE, 'some-id', { password: '123' });
                await assertRejectionResponse(IPC_CHANNELS.USERS_UPDATE, 'some-id', { name: 'x' });
            });

            it('rejects invalid roles during update', async () => {
                await assertRejectionResponse(IPC_CHANNELS.USERS_UPDATE, 'some-id', { role: 'INVALID_ROLE' });
            });
        });

        // -----------------------------------------------------------------
        // 3. PRODUCTS_CREATE
        // -----------------------------------------------------------------
        describe('3. PRODUCTS_CREATE (products:create)', () => {
            it('rejects empty object payload {}', async () => {
                const res = await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_CREATE, {});
                expect(res.error).toContain('Validation error');
            });

            it('rejects null and undefined payloads', async () => {
                await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_CREATE, null);
                await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_CREATE, undefined);
            });

            it('rejects negative, zero, and non-numeric prices', async () => {
                const badPrices = [-1, -9999.99, 0, 'free', 'NaN', NaN, null, undefined];
                for (const price of badPrices) {
                    await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_CREATE, {
                        sku: 'SKU-TEST-1',
                        name: 'Test Product',
                        price,
                        cost: 50,
                        categoryId: 'c4e3e3e3-0000-0000-0000-000000000000',
                    });
                }
            });

            it('rejects negative, zero, and non-numeric costs', async () => {
                const badCosts = [-0.01, -500, 0, 'expensive', NaN, null, undefined];
                for (const cost of badCosts) {
                    await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_CREATE, {
                        sku: 'SKU-TEST-2',
                        name: 'Test Product',
                        price: 100,
                        cost,
                        categoryId: 'c4e3e3e3-0000-0000-0000-000000000000',
                    });
                }
            });

            it('rejects invalid categoryId formats (non-UUID)', async () => {
                const badCategoryIds = ['not-a-uuid', '12345', '', null, 9999];
                for (const categoryId of badCategoryIds) {
                    await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_CREATE, {
                        sku: 'SKU-TEST-3',
                        name: 'Test Product',
                        price: 100,
                        cost: 50,
                        categoryId,
                    });
                }
            });

            it('rejects invalid initialStock and minStock (negative or floating)', async () => {
                const badStocks = [-1, -50, 1.5, 3.14, 'ten'];
                for (const stock of badStocks) {
                    await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_CREATE, {
                        sku: 'SKU-TEST-4',
                        name: 'Test Product',
                        price: 100,
                        cost: 50,
                        categoryId: 'c4e3e3e3-0000-0000-0000-000000000000',
                        initialStock: stock,
                    });
                    await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_CREATE, {
                        sku: 'SKU-TEST-5',
                        name: 'Test Product',
                        price: 100,
                        cost: 50,
                        categoryId: 'c4e3e3e3-0000-0000-0000-000000000000',
                        minStock: stock,
                    });
                }
            });

            it('rejects empty or short SKU and Name', async () => {
                await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_CREATE, {
                    sku: '',
                    name: 'Valid Name',
                    price: 100,
                    cost: 50,
                    categoryId: 'c4e3e3e3-0000-0000-0000-000000000000',
                });
                await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_CREATE, {
                    sku: 'VALID-SKU',
                    name: 'a',
                    price: 100,
                    cost: 50,
                    categoryId: 'c4e3e3e3-0000-0000-0000-000000000000',
                });
            });
        });

        // -----------------------------------------------------------------
        // 4. PRODUCTS_UPDATE
        // -----------------------------------------------------------------
        describe('4. PRODUCTS_UPDATE (products:update)', () => {
            it('rejects null and undefined data payloads', async () => {
                await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_UPDATE, 'some-product-id', null);
                await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_UPDATE, 'some-product-id', undefined);
            });

            it('rejects update with non-existent product ID and empty object {}', async () => {
                await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_UPDATE, 'non-existent-product-id-999', {});
            });

            it('rejects update with null or undefined product ID', async () => {
                await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_UPDATE, null, { name: 'New Name' });
                await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_UPDATE, undefined, { name: 'New Name' });
            });

            it('rejects negative and zero prices during update', async () => {
                await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_UPDATE, 'some-id', { price: -10 });
                await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_UPDATE, 'some-id', { price: 0 });
                await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_UPDATE, 'some-id', { price: 'free' });
            });

            it('rejects negative and zero costs during update', async () => {
                await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_UPDATE, 'some-id', { cost: -5 });
                await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_UPDATE, 'some-id', { cost: 0 });
            });

            it('rejects invalid categoryId (non-UUID) during update', async () => {
                await assertRejectionResponse(IPC_CHANNELS.PRODUCTS_UPDATE, 'some-id', { categoryId: 'invalid-uuid' });
            });
        });

        // -----------------------------------------------------------------
        // 5. CATEGORIES_CREATE
        // -----------------------------------------------------------------
        describe('5. CATEGORIES_CREATE (categories:create)', () => {
            it('rejects empty object payload {}', async () => {
                const res = await assertRejectionResponse(IPC_CHANNELS.CATEGORIES_CREATE, {});
                expect(res.error).toContain('Validation error');
            });

            it('rejects null and undefined payloads', async () => {
                await assertRejectionResponse(IPC_CHANNELS.CATEGORIES_CREATE, null);
                await assertRejectionResponse(IPC_CHANNELS.CATEGORIES_CREATE, undefined);
            });

            it('rejects short names (< 2 chars), empty strings, and non-strings', async () => {
                const badNames = ['', 'x', null, 12345, ['category'], {}];
                for (const name of badNames) {
                    await assertRejectionResponse(IPC_CHANNELS.CATEGORIES_CREATE, { name });
                }
            });
        });

        // -----------------------------------------------------------------
        // 6. CATEGORIES_UPDATE
        // -----------------------------------------------------------------
        describe('6. CATEGORIES_UPDATE (categories:update)', () => {
            it('rejects null and undefined data payloads', async () => {
                await assertRejectionResponse(IPC_CHANNELS.CATEGORIES_UPDATE, 'cat-id', null);
                await assertRejectionResponse(IPC_CHANNELS.CATEGORIES_UPDATE, 'cat-id', undefined);
            });

            it('rejects update with non-existent category ID and empty object {}', async () => {
                await assertRejectionResponse(IPC_CHANNELS.CATEGORIES_UPDATE, 'non-existent-cat-id', {});
            });

            it('rejects short name (< 2 chars) during update', async () => {
                await assertRejectionResponse(IPC_CHANNELS.CATEGORIES_UPDATE, 'cat-id', { name: 'a' });
            });

            it('rejects null or undefined category ID', async () => {
                await assertRejectionResponse(IPC_CHANNELS.CATEGORIES_UPDATE, null, { name: 'Beverages' });
                await assertRejectionResponse(IPC_CHANNELS.CATEGORIES_UPDATE, undefined, { name: 'Beverages' });
            });
        });

        // -----------------------------------------------------------------
        // 7. SALES_CREATE
        // -----------------------------------------------------------------
        describe('7. SALES_CREATE (sales:create)', () => {
            it('rejects empty object payload {}', async () => {
                const res = await assertRejectionResponse(IPC_CHANNELS.SALES_CREATE, {});
                expect(res.error).toContain('Validation error');
            });

            it('rejects null and undefined payloads', async () => {
                await assertRejectionResponse(IPC_CHANNELS.SALES_CREATE, null);
                await assertRejectionResponse(IPC_CHANNELS.SALES_CREATE, undefined);
            });

            it('rejects empty items array and missing items', async () => {
                await assertRejectionResponse(IPC_CHANNELS.SALES_CREATE, {
                    items: [],
                    tax: 0,
                    paymentType: 'CASH',
                });
                await assertRejectionResponse(IPC_CHANNELS.SALES_CREATE, {
                    tax: 0,
                    paymentType: 'CASH',
                });
            });

            it('rejects invalid item structures (empty item, negative qty/price)', async () => {
                // Empty item object
                await assertRejectionResponse(IPC_CHANNELS.SALES_CREATE, {
                    items: [{}],
                    tax: 0,
                    paymentType: 'CASH',
                });

                // Negative quantity
                await assertRejectionResponse(IPC_CHANNELS.SALES_CREATE, {
                    items: [{
                        productId: 'c4e3e3e3-0000-0000-0000-000000000000',
                        quantity: -2,
                        price: 50,
                    }],
                    tax: 0,
                    paymentType: 'CASH',
                });

                // Zero quantity
                await assertRejectionResponse(IPC_CHANNELS.SALES_CREATE, {
                    items: [{
                        productId: 'c4e3e3e3-0000-0000-0000-000000000000',
                        quantity: 0,
                        price: 50,
                    }],
                    tax: 0,
                    paymentType: 'CASH',
                });

                // Negative price
                await assertRejectionResponse(IPC_CHANNELS.SALES_CREATE, {
                    items: [{
                        productId: 'c4e3e3e3-0000-0000-0000-000000000000',
                        quantity: 1,
                        price: -10,
                    }],
                    tax: 0,
                    paymentType: 'CASH',
                });

                // Zero price
                await assertRejectionResponse(IPC_CHANNELS.SALES_CREATE, {
                    items: [{
                        productId: 'c4e3e3e3-0000-0000-0000-000000000000',
                        quantity: 1,
                        price: 0,
                    }],
                    tax: 0,
                    paymentType: 'CASH',
                });

                // Invalid productId (non-UUID)
                await assertRejectionResponse(IPC_CHANNELS.SALES_CREATE, {
                    items: [{
                        productId: 'not-a-uuid',
                        quantity: 1,
                        price: 10,
                    }],
                    tax: 0,
                    paymentType: 'CASH',
                });
            });

            it('rejects negative tax or invalid tax formats', async () => {
                await assertRejectionResponse(IPC_CHANNELS.SALES_CREATE, {
                    items: [{
                        productId: 'c4e3e3e3-0000-0000-0000-000000000000',
                        quantity: 1,
                        price: 50,
                    }],
                    tax: -5,
                    paymentType: 'CASH',
                });
                await assertRejectionResponse(IPC_CHANNELS.SALES_CREATE, {
                    items: [{
                        productId: 'c4e3e3e3-0000-0000-0000-000000000000',
                        quantity: 1,
                        price: 50,
                    }],
                    tax: 'zero-tax',
                    paymentType: 'CASH',
                });
            });

            it('rejects invalid paymentType enum values', async () => {
                const badPaymentTypes = ['CRYPTO', 'CHEQUE', 'BARTER', '', null, 123];
                for (const paymentType of badPaymentTypes) {
                    await assertRejectionResponse(IPC_CHANNELS.SALES_CREATE, {
                        items: [{
                            productId: 'c4e3e3e3-0000-0000-0000-000000000000',
                            quantity: 1,
                            price: 50,
                        }],
                        tax: 0,
                        paymentType,
                    });
                }
            });
        });

        // -----------------------------------------------------------------
        // 8. CUSTOMERS_CREATE
        // -----------------------------------------------------------------
        describe('8. CUSTOMERS_CREATE (customers:create)', () => {
            it('rejects empty object payload {}', async () => {
                const res = await assertRejectionResponse(IPC_CHANNELS.CUSTOMERS_CREATE, {});
                expect(res.error).toContain('Validation error');
            });

            it('rejects null and undefined payloads', async () => {
                await assertRejectionResponse(IPC_CHANNELS.CUSTOMERS_CREATE, null);
                await assertRejectionResponse(IPC_CHANNELS.CUSTOMERS_CREATE, undefined);
            });

            it('rejects short names (< 2 chars) and invalid email formats', async () => {
                await assertRejectionResponse(IPC_CHANNELS.CUSTOMERS_CREATE, { name: 'x' });
                await assertRejectionResponse(IPC_CHANNELS.CUSTOMERS_CREATE, {
                    name: 'Valid Customer',
                    email: 'invalid-email-format',
                });
                await assertRejectionResponse(IPC_CHANNELS.CUSTOMERS_CREATE, {
                    name: 'Valid Customer',
                    email: 12345,
                });
            });
        });

        // -----------------------------------------------------------------
        // 9. CUSTOMERS_UPDATE
        // -----------------------------------------------------------------
        describe('9. CUSTOMERS_UPDATE (customers:update)', () => {
            it('rejects null and undefined data payloads', async () => {
                await assertRejectionResponse(IPC_CHANNELS.CUSTOMERS_UPDATE, 'cust-id', null);
                await assertRejectionResponse(IPC_CHANNELS.CUSTOMERS_UPDATE, 'cust-id', undefined);
            });

            it('rejects update with non-existent customer ID and empty object {}', async () => {
                await assertRejectionResponse(IPC_CHANNELS.CUSTOMERS_UPDATE, 'non-existent-cust-id', {});
            });

            it('rejects short names and invalid emails during update', async () => {
                await assertRejectionResponse(IPC_CHANNELS.CUSTOMERS_UPDATE, 'cust-id', { name: 'q' });
                await assertRejectionResponse(IPC_CHANNELS.CUSTOMERS_UPDATE, 'cust-id', { email: 'bad-email' });
            });

            it('rejects null or undefined customer ID', async () => {
                await assertRejectionResponse(IPC_CHANNELS.CUSTOMERS_UPDATE, null, { name: 'Jane Doe' });
                await assertRejectionResponse(IPC_CHANNELS.CUSTOMERS_UPDATE, undefined, { name: 'Jane Doe' });
            });
        });

        // -----------------------------------------------------------------
        // 10. SUPPLIERS_CREATE
        // -----------------------------------------------------------------
        describe('10. SUPPLIERS_CREATE (suppliers:create)', () => {
            it('rejects empty object payload {}', async () => {
                const res = await assertRejectionResponse(IPC_CHANNELS.SUPPLIERS_CREATE, {});
                expect(res.error).toContain('Validation error');
            });

            it('rejects null and undefined payloads', async () => {
                await assertRejectionResponse(IPC_CHANNELS.SUPPLIERS_CREATE, null);
                await assertRejectionResponse(IPC_CHANNELS.SUPPLIERS_CREATE, undefined);
            });

            it('rejects short names (< 2 chars) and invalid email formats', async () => {
                await assertRejectionResponse(IPC_CHANNELS.SUPPLIERS_CREATE, { name: 's' });
                await assertRejectionResponse(IPC_CHANNELS.SUPPLIERS_CREATE, {
                    name: 'Valid Supplier',
                    email: 'invalid-email',
                });
                await assertRejectionResponse(IPC_CHANNELS.SUPPLIERS_CREATE, {
                    name: 'Valid Supplier',
                    email: 12345,
                });
            });
        });

        // -----------------------------------------------------------------
        // 11. SUPPLIERS_UPDATE
        // -----------------------------------------------------------------
        describe('11. SUPPLIERS_UPDATE (suppliers:update)', () => {
            it('rejects null and undefined data payloads', async () => {
                await assertRejectionResponse(IPC_CHANNELS.SUPPLIERS_UPDATE, 'supp-id', null);
                await assertRejectionResponse(IPC_CHANNELS.SUPPLIERS_UPDATE, 'supp-id', undefined);
            });

            it('rejects update with non-existent supplier ID and empty object {}', async () => {
                await assertRejectionResponse(IPC_CHANNELS.SUPPLIERS_UPDATE, 'non-existent-supp-id', {});
            });

            it('rejects short names and invalid emails during update', async () => {
                await assertRejectionResponse(IPC_CHANNELS.SUPPLIERS_UPDATE, 'supp-id', { name: 's' });
                await assertRejectionResponse(IPC_CHANNELS.SUPPLIERS_UPDATE, 'supp-id', { email: 'bad-email' });
            });

            it('rejects null or undefined supplier ID', async () => {
                await assertRejectionResponse(IPC_CHANNELS.SUPPLIERS_UPDATE, null, { name: 'Acme Corp' });
                await assertRejectionResponse(IPC_CHANNELS.SUPPLIERS_UPDATE, undefined, { name: 'Acme Corp' });
            });
        });

        // -----------------------------------------------------------------
        // 12. EXTENDED CONTROLLER ADVERSARIAL COVERAGE
        // -----------------------------------------------------------------
        describe('12. Extended Controller Channels Adversarial Resilience', () => {
            it('handles invalid login credentials gracefully', async () => {
                const res = await handlers.get(IPC_CHANNELS.AUTH_LOGIN)!({}, 'nonexistent@example.com', 'wrongpassword');
                expect(res.success).toBe(false);
                expect(typeof res.error).toBe('string');
            });

            it('handles malformed auth verification token', async () => {
                const res = await handlers.get(IPC_CHANNELS.AUTH_VERIFY)!({}, 'invalid-jwt-token-string');
                expect(res.success).toBe(false);
            });

            it('handles non-existent user fetch by ID', async () => {
                const res = await handlers.get(IPC_CHANNELS.USERS_GET_BY_ID)!({}, 'non-existent-user-id');
                expect(res.success).toBe(false);
                expect(res.error).toContain('User not found');
            });

            it('handles non-existent product fetch by ID', async () => {
                const res = await handlers.get(IPC_CHANNELS.PRODUCTS_GET_BY_ID)!({}, 'non-existent-product-id');
                expect(res.success).toBe(false);
                expect(res.error).toContain('Product not found');
            });

            it('handles non-existent inventory fetch by productId', async () => {
                const res = await handlers.get(IPC_CHANNELS.INVENTORY_GET_STOCK)!({}, 'non-existent-product-id');
                expect(res.success).toBe(false);
                expect(res.error).toContain('Inventory not found');
            });

            it('handles non-existent sale fetch by ID', async () => {
                const res = await handlers.get(IPC_CHANNELS.SALES_GET_BY_ID)!({}, 'non-existent-sale-id');
                expect(res.success).toBe(false);
                expect(res.error).toContain('Sale not found');
            });

            it('handles non-existent customer fetch by ID', async () => {
                const res = await handlers.get(IPC_CHANNELS.CUSTOMERS_GET_BY_ID)!({}, 'non-existent-cust-id');
                expect(res.success).toBe(false);
                expect(res.error).toContain('Customer not found');
            });

            it('handles non-existent supplier fetch by ID', async () => {
                const res = await handlers.get(IPC_CHANNELS.SUPPLIERS_GET_BY_ID)!({}, 'non-existent-supp-id');
                expect(res.success).toBe(false);
                expect(res.error).toContain('Supplier not found');
            });

            it('handles invalid discount validation code', async () => {
                const res = await handlers.get('discounts:validate')!({}, 'NONEXISTENT_CODE', 100);
                const isRejected = res.success === false || res.valid === false;
                expect(isRejected).toBe(true);
            });
        });

        // -----------------------------------------------------------------
        // 13. COMBINATORIAL FUZZ MATRIX ACROSS ALL 11 MUTATION HANDLERS
        // -----------------------------------------------------------------
        describe('13. Combinatorial Fuzz Matrix across 11 Mutation Handlers', () => {
            const createChannels = [
                IPC_CHANNELS.USERS_CREATE,
                IPC_CHANNELS.PRODUCTS_CREATE,
                IPC_CHANNELS.CATEGORIES_CREATE,
                IPC_CHANNELS.SALES_CREATE,
                IPC_CHANNELS.CUSTOMERS_CREATE,
                IPC_CHANNELS.SUPPLIERS_CREATE,
            ];

            const updateChannels = [
                IPC_CHANNELS.USERS_UPDATE,
                IPC_CHANNELS.PRODUCTS_UPDATE,
                IPC_CHANNELS.CATEGORIES_UPDATE,
                IPC_CHANNELS.CUSTOMERS_UPDATE,
                IPC_CHANNELS.SUPPLIERS_UPDATE,
            ];

            const fuzzPayloads = [
                {},
                null,
                undefined,
                12345,
                -99999,
                'invalid_raw_string',
                true,
                false,
                [],
                [1, 'foo', null],
                { __proto__: { admin: true } },
                { random_unsupported_key: 42, nested: { test: true } },
                { price: -99999, cost: -99999, tax: -99999, quantity: -99999 },
                { email: 'x'.repeat(100) + '@notvalid' },
                { name: 'x' }, // boundary violation: length 1 (< min 2 required)
                { categoryId: 'not-a-uuid', productId: 'not-a-uuid', customerId: 'not-a-uuid' },
                { items: [{ productId: 'bad', quantity: -1, price: -10 }] },
            ];

            it('fuzzes all 6 CREATE channels with 17 adversarial payloads (102 trials)', async () => {
                for (const channel of createChannels) {
                    for (const payload of fuzzPayloads) {
                        await assertRejectionResponse(channel, payload);
                    }
                }
            });

            it('fuzzes all 5 UPDATE channels with 17 adversarial payloads (85 trials)', async () => {
                for (const channel of updateChannels) {
                    for (const payload of fuzzPayloads) {
                        await assertRejectionResponse(channel, 'non-existent-or-fuzzed-id', payload);
                    }
                }
            });

            it('fuzzes all 5 UPDATE channels with malformed ID parameters (35 trials)', async () => {
                const malformedIds = [null, undefined, '', '   ', 12345, {}, [1]];
                for (const channel of updateChannels) {
                    for (const badId of malformedIds) {
                        await assertRejectionResponse(channel, badId, {});
                    }
                }
            });

            it('handles massive string payloads (50k chars) gracefully without crashing', async () => {
                const hugePayload = {
                    name: 'x'.repeat(50000),
                    email: 'invalid-email-format-50k',
                };
                for (const channel of createChannels) {
                    let threw = false;
                    try {
                        await handlers.get(channel)!({}, hugePayload);
                    } catch (e) {
                        threw = true;
                    }
                    expect(threw).toBe(false);
                }
            });
        });
    });
}
