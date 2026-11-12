export interface TierLimits {
    maxProducts: number;
    maxUsers: number;
    maxCustomers: number;
    maxSuppliers: number;
    hasReports: boolean;
    hasDiscounts: boolean;
    hasPurchaseOrders: boolean;
    hasBarcode?: boolean;
}

// Fallback limits used when the app is offline and can't reach the server
export const TIER_LIMITS: Record<string, TierLimits> = {
    NONE: {
        maxProducts: 0,
        maxUsers: 0,
        maxCustomers: 0,
        maxSuppliers: 0,
        hasReports: false,
        hasDiscounts: false,
        hasPurchaseOrders: false,
        hasBarcode: false
    },
    STARTER: {
        maxProducts: 50,
        maxUsers: 1,
        maxCustomers: 50,
        maxSuppliers: 0,
        hasReports: false,
        hasDiscounts: false,
        hasPurchaseOrders: false,
        hasBarcode: false
    },
    PRO: {
        maxProducts: 500,
        maxUsers: 5,
        maxCustomers: 500,
        maxSuppliers: 50,
        hasReports: true,
        hasDiscounts: true,
        hasPurchaseOrders: true,
        hasBarcode: true
    },
    ENTERPRISE: {
        maxProducts: 999999,
        maxUsers: 999999,
        maxCustomers: 999999,
        maxSuppliers: 999999,
        hasReports: true,
        hasDiscounts: true,
        hasPurchaseOrders: true,
        hasBarcode: true
    },
};
