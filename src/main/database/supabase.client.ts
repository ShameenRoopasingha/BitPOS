// Supabase PostgreSQL Client
// Direct database access using pg driver

import type { Pool as PgPool } from 'pg'

let pool: PgPool | null = null
let pgModule: typeof import('pg') | null = null
let initError: Error | null = null
let consecutiveFailures = 0

// Lazy load pg module to handle native module issues in Electron
async function loadPgModule(): Promise<typeof import('pg') | null> {
    if (pgModule) return pgModule
    if (initError) return null

    try {
        // Dynamic import to handle potential native module issues
        pgModule = await import('pg')
        return pgModule
    } catch (error) {
        console.error('Failed to load pg module:', error)
        initError = error as Error
        return null
    }
}

export async function getSupabasePool(): Promise<PgPool | null> {
    if (pool) return pool

    const pg = await loadPgModule()
    if (!pg) {
        console.warn('pg module not available, sync will be disabled')
        return null
    }

    // Use connection string from environment variables
    const connectionString = process.env.SUPABASE_DATABASE_URL

    console.log('Supabase connection string available:', !!connectionString)

    try {
        pool = new pg.Pool({
            connectionString,
            ssl: {
                rejectUnauthorized: false // Required for Supabase
            },
            max: 10, // Maximum pool size
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 5000,
        })

        pool.on('error', (err) => {
            console.error('Unexpected error on Supabase connection pool:', err)
        })

        return pool
    } catch (error) {
        console.error('Failed to create Supabase pool:', error)
        return null
    }
}

export async function resetSupabasePool(): Promise<void> {
    if (pool) {
        try { await pool.end() } catch {}
        pool = null
    }
}

export async function testSupabaseConnection(): Promise<boolean> {
    try {
        const p = await getSupabasePool()
        if (!p) return false

        const result = await p.query('SELECT NOW()')
        if (consecutiveFailures > 0) {
            console.log('Supabase connection restored after', consecutiveFailures, 'failures')
        }
        consecutiveFailures = 0
        return true
    } catch (error) {
        consecutiveFailures++
        // Only log full details on first failure or every 10th, to reduce noise
        if (consecutiveFailures === 1 || consecutiveFailures % 10 === 0) {
            console.warn(`Supabase connection failed (attempt #${consecutiveFailures}):`, (error as Error).message)
        }
        // Reset the pool so a fresh one is created on next attempt
        await resetSupabasePool()
        return false
    }
}

export async function executeQuery(
    query: string,
    params?: any[]
): Promise<any> {
    const pool = await getSupabasePool()
    if (!pool) {
        throw new Error('Supabase pool not available')
    }
    return pool.query(query, params)
}

export async function closeSupabasePool(): Promise<void> {
    consecutiveFailures = 0
    await resetSupabasePool()
}

// Table definitions for Supabase PostgreSQL
// These match the local SQLite Prisma schema
export const TABLE_CREATE_STATEMENTS = `
-- Sync Management Tables
CREATE TABLE IF NOT EXISTS "SyncQueue" (
    "id" TEXT PRIMARY KEY,
    "tableName" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "data" TEXT,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "retryCount" INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS "SyncQueue_tableName_recordId_idx" ON "SyncQueue"("tableName", "recordId");

CREATE TABLE IF NOT EXISTS "SyncStatus" (
    "id" TEXT PRIMARY KEY DEFAULT 'singleton',
    "lastSyncAt" TIMESTAMP,
    "isOnline" BOOLEAN DEFAULT FALSE,
    "lastOnlineAt" TIMESTAMP,
    "syncInProgress" BOOLEAN DEFAULT FALSE,
    "pendingCount" INTEGER DEFAULT 0
);

-- User Management
CREATE TABLE IF NOT EXISTS "User" (
    "id" TEXT PRIMARY KEY,
    "email" TEXT UNIQUE NOT NULL,
    "password" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT DEFAULT 'SELLER',
    "isActive" BOOLEAN DEFAULT TRUE,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "updatedAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

-- Product Management
CREATE TABLE IF NOT EXISTS "Category" (
    "id" TEXT PRIMARY KEY,
    "name" TEXT UNIQUE NOT NULL,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "updatedAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "Supplier" (
    "id" TEXT PRIMARY KEY,
    "name" TEXT NOT NULL,
    "company" TEXT,
    "contactName" TEXT,
    "email" TEXT UNIQUE,
    "phone" TEXT,
    "address" TEXT,
    "notes" TEXT,
    "isActive" BOOLEAN DEFAULT TRUE,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "updatedAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "Product" (
    "id" TEXT PRIMARY KEY,
    "sku" TEXT UNIQUE NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price" FLOAT NOT NULL,
    "cost" FLOAT NOT NULL,
    "categoryId" TEXT NOT NULL REFERENCES "Category"("id"),
    "supplierId" TEXT REFERENCES "Supplier"("id"),
    "sellType" TEXT DEFAULT 'PACKAGED',
    "unitOfMeasure" TEXT DEFAULT 'pcs',
    "isActive" BOOLEAN DEFAULT TRUE,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "updatedAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

-- Inventory Management
CREATE TABLE IF NOT EXISTS "Inventory" (
    "id" TEXT PRIMARY KEY,
    "productId" TEXT UNIQUE NOT NULL REFERENCES "Product"("id"),
    "quantity" INTEGER DEFAULT 0,
    "minStock" INTEGER DEFAULT 10,
    "location" TEXT,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "updatedAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "InventoryBatch" (
    "id" TEXT PRIMARY KEY,
    "inventoryId" TEXT NOT NULL REFERENCES "Inventory"("id"),
    "batchNo" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "expiryDate" TIMESTAMP,
    "status" TEXT DEFAULT 'GOOD',
    "receivedAt" TIMESTAMP DEFAULT NOW(),
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "updatedAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

-- Customer Management
CREATE TABLE IF NOT EXISTS "Customer" (
    "id" TEXT PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT UNIQUE,
    "phone" TEXT,
    "address" TEXT,
    "notes" TEXT,
    "nid" TEXT,
    "isActive" BOOLEAN DEFAULT TRUE,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "updatedAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

-- Sales Management
CREATE TABLE IF NOT EXISTS "Sale" (
    "id" TEXT PRIMARY KEY,
    "saleNumber" TEXT UNIQUE NOT NULL,
    "userId" TEXT NOT NULL REFERENCES "User"("id"),
    "customerId" TEXT REFERENCES "Customer"("id"),
    "subtotal" FLOAT NOT NULL,
    "tax" FLOAT NOT NULL,
    "discount" FLOAT DEFAULT 0,
    "total" FLOAT NOT NULL,
    "paymentType" TEXT DEFAULT 'CASH',
    "status" TEXT DEFAULT 'COMPLETED',
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "updatedAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "SaleItem" (
    "id" TEXT PRIMARY KEY,
    "saleId" TEXT NOT NULL REFERENCES "Sale"("id") ON DELETE CASCADE,
    "productId" TEXT NOT NULL REFERENCES "Product"("id"),
    "quantity" INTEGER NOT NULL,
    "price" FLOAT NOT NULL,
    "discount" FLOAT DEFAULT 0,
    "total" FLOAT NOT NULL,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

-- Returns Management
CREATE TABLE IF NOT EXISTS "Return" (
    "id" TEXT PRIMARY KEY,
    "returnNumber" TEXT UNIQUE NOT NULL,
    "saleId" TEXT NOT NULL REFERENCES "Sale"("id"),
    "userId" TEXT NOT NULL,
    "reason" TEXT,
    "subtotal" FLOAT NOT NULL,
    "tax" FLOAT NOT NULL,
    "total" FLOAT NOT NULL,
    "status" TEXT DEFAULT 'COMPLETED',
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "updatedAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "ReturnItem" (
    "id" TEXT PRIMARY KEY,
    "returnId" TEXT NOT NULL REFERENCES "Return"("id") ON DELETE CASCADE,
    "productId" TEXT NOT NULL REFERENCES "Product"("id"),
    "quantity" INTEGER NOT NULL,
    "price" FLOAT NOT NULL,
    "total" FLOAT NOT NULL,
    "reviewStatus" TEXT DEFAULT 'NOT_APPLICABLE',
    "reviewedAt" TIMESTAMP,
    "reviewNotes" TEXT,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

-- Supplier Returns
CREATE TABLE IF NOT EXISTS "SupplierReturn" (
    "id" TEXT PRIMARY KEY,
    "returnNumber" TEXT UNIQUE NOT NULL,
    "supplierId" TEXT NOT NULL REFERENCES "Supplier"("id"),
    "userId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "creditNoteNo" TEXT,
    "subtotal" FLOAT NOT NULL,
    "total" FLOAT NOT NULL,
    "status" TEXT DEFAULT 'COMPLETED',
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "updatedAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "SupplierReturnItem" (
    "id" TEXT PRIMARY KEY,
    "supplierReturnId" TEXT NOT NULL REFERENCES "SupplierReturn"("id") ON DELETE CASCADE,
    "productId" TEXT NOT NULL REFERENCES "Product"("id"),
    "quantity" INTEGER NOT NULL,
    "cost" FLOAT NOT NULL,
    "total" FLOAT NOT NULL,
    "batchNo" TEXT,
    "expiryDate" TIMESTAMP,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

-- Notifications
CREATE TABLE IF NOT EXISTS "Notification" (
    "id" TEXT PRIMARY KEY,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "data" TEXT,
    "isRead" BOOLEAN DEFAULT FALSE,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

-- Discounts & Promotions
CREATE TABLE IF NOT EXISTS "Discount" (
    "id" TEXT PRIMARY KEY,
    "code" TEXT UNIQUE NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" FLOAT NOT NULL,
    "minPurchase" FLOAT,
    "maxDiscount" FLOAT,
    "startDate" TIMESTAMP,
    "endDate" TIMESTAMP,
    "isActive" BOOLEAN DEFAULT TRUE,
    "usageLimit" INTEGER,
    "usageCount" INTEGER DEFAULT 0,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "updatedAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

-- Purchase Orders
CREATE TABLE IF NOT EXISTS "PurchaseOrder" (
    "id" TEXT PRIMARY KEY,
    "poNumber" TEXT UNIQUE NOT NULL,
    "supplierId" TEXT NOT NULL REFERENCES "Supplier"("id"),
    "subtotal" FLOAT NOT NULL,
    "tax" FLOAT DEFAULT 0,
    "total" FLOAT NOT NULL,
    "status" TEXT DEFAULT 'DRAFT',
    "notes" TEXT,
    "orderedAt" TIMESTAMP,
    "receivedAt" TIMESTAMP,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "updatedAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "PurchaseOrderItem" (
    "id" TEXT PRIMARY KEY,
    "purchaseOrderId" TEXT NOT NULL REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE,
    "productId" TEXT NOT NULL REFERENCES "Product"("id"),
    "quantity" INTEGER NOT NULL,
    "unitCost" FLOAT NOT NULL,
    "receivedQty" INTEGER DEFAULT 0,
    "total" FLOAT NOT NULL,
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

-- App Licensing & Subscription
CREATE TABLE IF NOT EXISTS "License" (
    "id" TEXT PRIMARY KEY DEFAULT 'singleton',
    "tier" TEXT NOT NULL,
    "cycle" TEXT DEFAULT 'MONTHLY',
    "expiresAt" TIMESTAMP NOT NULL,
    "signature" TEXT NOT NULL,
    "lastSyncAt" TIMESTAMP DEFAULT NOW()
);
`

export async function initializeSupabaseTables(): Promise<void> {
    console.log('Initializing Supabase tables...')
    try {
        await executeQuery(TABLE_CREATE_STATEMENTS)
        console.log('Supabase tables initialized successfully')
    } catch (error) {
        console.error('Failed to initialize Supabase tables:', error)
        throw error
    }
}
