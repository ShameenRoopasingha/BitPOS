// E2E Test Harness & Execution Context
// Provides database access, entity seeding, cleanup tracking, and auth state management.

import './bootstrap';
import { getPrismaClient } from '../../src/main/database';
import { AuthService } from '../../src/main/services/auth.service';
import type { PrismaClient } from '@prisma/client';

export const prisma: PrismaClient = getPrismaClient();

// Entity tracker for automatic, relational-safe cleanup
interface TrackedEntity {
    table: 'returnItem' | 'return' | 'saleItem' | 'sale' | 'supplierReturnItem' | 'supplierReturn' | 'purchaseOrderItem' | 'purchaseOrder' | 'inventoryBatch' | 'inventory' | 'product' | 'customer' | 'supplier' | 'category' | 'discount' | 'notification' | 'user';
    id: string;
}

const trackedEntities: TrackedEntity[] = [];

export function trackEntity(table: TrackedEntity['table'], id: string): void {
    trackedEntities.push({ table, id });
}

export function generateId(prefix: string = 'TEST'): string {
    return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
}

export function generateSku(prefix: string = 'SKU'): string {
    return `${prefix}-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`;
}

export function generateEmail(prefix: string = 'test'): string {
    return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}@pos-test.local`;
}

// Ensure an authenticated session exists for services requiring currentUser
export async function ensureAuthenticatedUser(): Promise<{ id: string; email: string; name: string; role: string }> {
    // Attempt login with default seed user
    const loginRes = await AuthService.login('shop@example.com', 'password123');
    if (loginRes.success && loginRes.user) {
        return loginRes.user;
    }

    // Fallback: check if any user exists or create test user
    const existingUser = await prisma.user.findFirst({ where: { isActive: true } });
    if (existingUser) {
        const fallbackRes = await AuthService.login(existingUser.email, 'password123');
        if (fallbackRes.success && fallbackRes.user) {
            return fallbackRes.user;
        }
    }

    // Create a dedicated test user if needed
    const { UserService } = await import('../../src/main/services/user.service');
    const email = generateEmail('auth-test');
    const created = await UserService.create({
        email,
        password: 'password123',
        name: 'Test Cashier',
        role: 'CASHIER',
    });

    if (created.success && created.data) {
        trackEntity('user', created.data.id);
        const loggedIn = await AuthService.login(email, 'password123');
        if (loggedIn.success && loggedIn.user) {
            return loggedIn.user;
        }
    }

    throw new Error('Unable to establish authenticated session for E2E tests');
}

// Clean up all tracked entities in reverse relational dependency order
export async function cleanupTrackedEntities(): Promise<void> {
    if (trackedEntities.length === 0) return;

    // Process from last to first
    const items = [...trackedEntities].reverse();
    trackedEntities.length = 0;

    for (const item of items) {
        try {
            switch (item.table) {
                case 'returnItem':
                    await prisma.returnItem.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'return':
                    await prisma.return.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'saleItem':
                    await prisma.saleItem.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'sale':
                    await prisma.sale.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'supplierReturnItem':
                    await prisma.supplierReturnItem.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'supplierReturn':
                    await prisma.supplierReturn.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'purchaseOrderItem':
                    await prisma.purchaseOrderItem.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'purchaseOrder':
                    await prisma.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: item.id } }).catch(() => {});
                    await prisma.purchaseOrder.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'inventoryBatch':
                    await prisma.inventoryBatch.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'inventory':
                    await prisma.inventory.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'product':
                    await prisma.inventory.deleteMany({ where: { productId: item.id } }).catch(() => {});
                    await prisma.product.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'customer':
                    await prisma.customer.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'supplier':
                    await prisma.supplier.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'category':
                    await prisma.category.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'discount':
                    await prisma.discount.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'notification':
                    await prisma.notification.delete({ where: { id: item.id } }).catch(() => {});
                    break;
                case 'user':
                    await prisma.user.delete({ where: { id: item.id } }).catch(() => {});
                    break;
            }
        } catch {
            // Ignore individual deletion errors during cleanup
        }
    }
}

export async function clearTestPurchaseOrders(): Promise<void> {
    try {
        await prisma.purchaseOrderItem.deleteMany();
        await prisma.purchaseOrder.deleteMany();
    } catch {
        // ignore
    }
}
