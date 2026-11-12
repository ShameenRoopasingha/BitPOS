// Application-wide constants

export const APP_NAME = 'POS & IMS'
export const APP_VERSION = '1.0.0'

// Tax rate (can be configured)
export const DEFAULT_TAX_RATE = 0.10 // 10%

// Stock thresholds
export const EXPIRY_WARNING_DAYS = 30 // Days before expiry to show warning
export const EXPIRY_CRITICAL_DAYS = 7 // Days before expiry to show critical

// Pagination defaults
export const DEFAULT_PAGE_SIZE = 20
export const MAX_PAGE_SIZE = 100

// Sale number format
export const SALE_NUMBER_PREFIX = 'INV'

// Roles and their hierarchy
export const ROLE_HIERARCHY = {
    SHOP_OWNER: 4,
    SALES_ADMIN: 3,
    CASHIER: 2,
    SELLER: 1,
} as const

export type RoleName = keyof typeof ROLE_HIERARCHY
