import { getPrismaClient } from '../database';
import { LicenseService } from './license.service';

export class TierEnforcementService {
    public static async canCreateProduct(): Promise<{ allowed: boolean; reason?: string; current?: number; limit?: number }> {
        const status = await LicenseService.getInstance().getCurrentStatus();
        if (!status.isActive) {
            return { allowed: false, reason: 'No active subscription. Please renew your plan.' };
        }
        
        const limit = status.limits?.maxProducts ?? 0;
        const prisma = getPrismaClient();
        const currentCount = await prisma.product.count({ where: { deletedAt: null } });
        
        if (currentCount >= limit) {
            return { 
                allowed: false, 
                reason: `Product limit reached (${currentCount}/${limit}). Please upgrade your plan to add more products.`,
                current: currentCount,
                limit
            };
        }
        
        return { allowed: true };
    }

    public static async canCreateUser(): Promise<{ allowed: boolean; reason?: string; current?: number; limit?: number }> {
        const prisma = getPrismaClient();
        const currentCount = await prisma.user.count({ where: { deletedAt: null } });

        // Allow initial administrator setup during first-launch bootstrap
        if (currentCount === 0) {
            return { allowed: true, current: 0, limit: 1 };
        }

        const status = await LicenseService.getInstance().getCurrentStatus();
        if (!status.isActive) return { allowed: false, reason: 'No active subscription.' };
        
        const limit = status.limits?.maxUsers ?? 0;
        
        if (currentCount >= limit) {
            return { 
                allowed: false, 
                reason: `User limit reached (${currentCount}/${limit}). Please upgrade your plan to add more users.`,
                current: currentCount,
                limit
            };
        }
        return { allowed: true };
    }

    public static async canCreateCustomer(): Promise<{ allowed: boolean; reason?: string; current?: number; limit?: number }> {
        const status = await LicenseService.getInstance().getCurrentStatus();
        if (!status.isActive) return { allowed: false, reason: 'No active subscription.' };
        
        const limit = status.limits?.maxCustomers ?? 0;
        const prisma = getPrismaClient();
        const currentCount = await prisma.customer.count({ where: { deletedAt: null } });
        
        if (currentCount >= limit) {
            return { 
                allowed: false, 
                reason: `Customer limit reached (${currentCount}/${limit}). Please upgrade your plan.`,
                current: currentCount,
                limit
            };
        }
        return { allowed: true };
    }

    public static async canCreateSupplier(): Promise<{ allowed: boolean; reason?: string; current?: number; limit?: number }> {
        const status = await LicenseService.getInstance().getCurrentStatus();
        if (!status.isActive) return { allowed: false, reason: 'No active subscription.' };
        
        const limit = status.limits?.maxSuppliers ?? 0;
        const prisma = getPrismaClient();
        const currentCount = await prisma.supplier.count({ where: { deletedAt: null } });
        
        if (currentCount >= limit) {
            return { 
                allowed: false, 
                reason: `Supplier limit reached (${currentCount}/${limit}). Please upgrade your plan.`,
                current: currentCount,
                limit
            };
        }
        return { allowed: true };
    }

    public static async canAccessFeature(feature: 'hasReports' | 'hasDiscounts' | 'hasPurchaseOrders' | 'hasBarcode'): Promise<{ allowed: boolean }> {
        const status = await LicenseService.getInstance().getCurrentStatus();
        if (!status.isActive) return { allowed: false };
        
        const isAllowed = status.limits?.[feature] === true;
        return { allowed: isAllowed };
    }

    public static async getUsageSummary() {
        const status = await LicenseService.getInstance().getCurrentStatus();
        const prisma = getPrismaClient();
        
        const productsCount = await prisma.product.count({ where: { deletedAt: null } });
        const usersCount = await prisma.user.count({ where: { deletedAt: null } });
        const customersCount = await prisma.customer.count({ where: { deletedAt: null } });
        const suppliersCount = await prisma.supplier.count({ where: { deletedAt: null } });
        
        return {
            products: { current: productsCount, limit: status.limits?.maxProducts ?? 0 },
            users: { current: usersCount, limit: status.limits?.maxUsers ?? 0 },
            customers: { current: customersCount, limit: status.limits?.maxCustomers ?? 0 },
            suppliers: { current: suppliersCount, limit: status.limits?.maxSuppliers ?? 0 },
            tier: status.tier,
            isActive: status.isActive
        };
    }
}
