// Database Sync Service
// Handles bidirectional sync between local SQLite and Supabase PostgreSQL

import { getPrismaClient } from '../database'
import {
    testSupabaseConnection,
    executeQuery,
    initializeSupabaseTables,
    getSupabasePool,
    resetSupabasePool
} from '../database/supabase.client'

// Tables to sync grouped by dependency order for parallel execution
const SYNC_PHASES = [
    // Phase 1: Independent tables
    ['Category', 'Supplier', 'Customer', 'User', 'Notification', 'License'],
    // Phase 2: Depends on Phase 1
    ['Product'],
    // Phase 3: Depends on Phase 2
    ['Inventory', 'Sale', 'Return', 'SupplierReturn', 'PurchaseOrder', 'Discount'],
    // Phase 4: Depends on Phase 3
    ['InventoryBatch', 'SaleItem', 'ReturnItem', 'SupplierReturnItem', 'PurchaseOrderItem']
] as const

const SYNC_TABLES = SYNC_PHASES.flat()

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

-- Categories & Products
CREATE TABLE IF NOT EXISTS "Category" (
    "id" TEXT PRIMARY KEY,
    "name" TEXT NOT NULL,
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
    "email" TEXT,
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
    "barcode" TEXT,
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

CREATE TABLE IF NOT EXISTS "Inventory" (
    "id" TEXT PRIMARY KEY,
    "productId" TEXT UNIQUE NOT NULL REFERENCES "Product"("id"),
    "quantity" INTEGER DEFAULT 0,
    "minStock" INTEGER DEFAULT 10,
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
    "receivedAt" TIMESTAMP DEFAULT NOW(),
    "cost" FLOAT,
    "status" TEXT DEFAULT 'GOOD',
    "createdAt" TIMESTAMP DEFAULT NOW(),
    "updatedAt" TIMESTAMP DEFAULT NOW(),
    "syncedAt" TIMESTAMP,
    "deletedAt" TIMESTAMP
);

-- Customers & Sales
CREATE TABLE IF NOT EXISTS "Customer" (
    "id" TEXT PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT,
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

CREATE TABLE IF NOT EXISTS "Sale" (
    "id" TEXT PRIMARY KEY,
    "saleNumber" TEXT UNIQUE NOT NULL,
    "userId" TEXT NOT NULL REFERENCES "User"("id"),
    "customerId" TEXT REFERENCES "Customer"("id"),
    "subtotal" FLOAT NOT NULL,
    "tax" FLOAT DEFAULT 0,
    "discount" FLOAT DEFAULT 0,
    "total" FLOAT NOT NULL,
    "paymentType" TEXT NOT NULL,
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

-- Returns
CREATE TABLE IF NOT EXISTS "Return" (
    "id" TEXT PRIMARY KEY,
    "returnNumber" TEXT UNIQUE NOT NULL,
    "saleId" TEXT NOT NULL REFERENCES "Sale"("id"),
    "userId" TEXT NOT NULL REFERENCES "User"("id"),
    "reason" TEXT,
    "subtotal" FLOAT NOT NULL,
    "tax" FLOAT DEFAULT 0,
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
    "userId" TEXT NOT NULL REFERENCES "User"("id"),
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

type SyncTable = typeof SYNC_TABLES[number]

export interface SyncResult {
    success: boolean
    pushedCount: number
    pulledCount: number
    errors: string[]
    duration: number
}

export interface SyncStatusInfo {
    isOnline: boolean
    lastSyncAt: Date | null
    syncInProgress: boolean
    pendingCount: number
}

// Notification sender callback
let notifySyncStatus: ((status: SyncStatusInfo) => void) | null = null

export class SyncService {
    private static instance: SyncService
    private prisma: any = getPrismaClient()
    private isOnline = false
    private syncInterval: NodeJS.Timeout | null = null
    private checkInterval: NodeJS.Timeout | null = null

    private constructor() { }

    static getInstance(): SyncService {
        if (!SyncService.instance) {
            SyncService.instance = new SyncService()
        }
        return SyncService.instance
    }

    static setStatusNotifier(callback: (status: SyncStatusInfo) => void): void {
        notifySyncStatus = callback
    }

    async initialize(): Promise<void> {
        console.log('Initializing Sync Service...')

        // Ensure SyncStatus singleton exists
        await this.ensureSyncStatus()

        // Check online status
        await this.checkOnlineStatus()

        // Initialize Supabase tables if online
        if (this.isOnline) {
            try {
                await initializeSupabaseTables()
                await executeQuery(TABLE_CREATE_STATEMENTS)
            } catch (error) {
                console.error('Failed to initialize Supabase tables:', error)
            }
        }

        // Start periodic online check (every 60 seconds)
        this.checkInterval = setInterval(() => {
            this.checkOnlineStatus()
        }, 60 * 1000)

        // Start sync interval (every 5 minutes)
        this.syncInterval = setInterval(() => {
            if (this.isOnline) {
                this.performSync()
            }
        }, 5 * 60 * 1000)

        console.log('Sync Service initialized')
    }

    private async ensureSyncStatus(): Promise<void> {
        const existing = await this.prisma.syncStatus.findUnique({
            where: { id: 'singleton' }
        })

        if (!existing) {
            await this.prisma.syncStatus.create({
                data: { id: 'singleton' }
            })
        }
    }

    async checkOnlineStatus(): Promise<boolean> {
        const wasOnline = this.isOnline

        try {
            this.isOnline = await testSupabaseConnection()
        } catch {
            this.isOnline = false
        }

        // Update status in database
        await this.prisma.syncStatus.update({
            where: { id: 'singleton' },
            data: {
                isOnline: this.isOnline,
                lastOnlineAt: this.isOnline ? new Date() : undefined
            }
        })

        // If we just came online, process the queue
        if (!wasOnline && this.isOnline) {
            console.log('Connection restored! Processing sync queue...')
            await this.processQueue()
        }

        // Notify status change
        await this.notifyStatus()

        return this.isOnline
    }

    private async notifyStatus(): Promise<void> {
        if (notifySyncStatus) {
            const status = await this.getStatus()
            notifySyncStatus(status)
        }
    }

    async getStatus(): Promise<SyncStatusInfo> {
        const syncStatus = await this.prisma.syncStatus.findUnique({
            where: { id: 'singleton' }
        })

        const pendingCount = await this.prisma.syncQueue.count()

        return {
            isOnline: syncStatus?.isOnline ?? false,
            lastSyncAt: syncStatus?.lastSyncAt ?? null,
            syncInProgress: syncStatus?.syncInProgress ?? false,
            pendingCount
        }
    }

    // Queue a change for sync when offline
    async queueChange(
        tableName: string,
        recordId: string,
        operation: 'CREATE' | 'UPDATE' | 'DELETE',
        data?: Record<string, any>
    ): Promise<void> {
        // If online, sync immediately
        if (this.isOnline) {
            try {
                await this.syncSingleRecord(tableName as SyncTable, recordId, operation, data)
                return
            } catch (error) {
                console.error('Immediate sync failed, queuing for later:', error)
            }
        }

        // Queue for later sync
        await this.prisma.syncQueue.create({
            data: {
                tableName,
                recordId,
                operation,
                data: data ? JSON.stringify(data) : null
            }
        })

        // Update pending count
        const pendingCount = await this.prisma.syncQueue.count()
        await this.prisma.syncStatus.update({
            where: { id: 'singleton' },
            data: { pendingCount }
        })

        await this.notifyStatus()
    }

    // Process queued changes when coming online
    async processQueue(): Promise<void> {
        const queuedItems = await this.prisma.syncQueue.findMany({
            orderBy: { createdAt: 'asc' }
        })

        if (queuedItems.length === 0) {
            return
        }

        console.log(`Processing ${queuedItems.length} queued sync items...`)

        for (const item of queuedItems) {
            try {
                const data = item.data ? JSON.parse(item.data) : undefined
                await this.syncSingleRecord(
                    item.tableName as SyncTable,
                    item.recordId,
                    item.operation as 'CREATE' | 'UPDATE' | 'DELETE',
                    data
                )

                // Remove from queue on success
                await this.prisma.syncQueue.delete({
                    where: { id: item.id }
                })
            } catch (error) {
                console.error(`Failed to sync queued item ${item.id}:`, error)

                // Increment retry count
                await this.prisma.syncQueue.update({
                    where: { id: item.id },
                    data: { retryCount: item.retryCount + 1 }
                })

                // Remove if too many retries
                if (item.retryCount >= 5) {
                    console.error(`Removing item ${item.id} after 5 failed retries`)
                    await this.prisma.syncQueue.delete({
                        where: { id: item.id }
                    })
                }
            }
        }

        // Update pending count
        const pendingCount = await this.prisma.syncQueue.count()
        await this.prisma.syncStatus.update({
            where: { id: 'singleton' },
            data: { pendingCount }
        })

        await this.notifyStatus()
    }

    // Main sync method
    async performSync(): Promise<SyncResult> {
        const startTime = Date.now()
        const result: SyncResult = {
            success: true,
            pushedCount: 0,
            pulledCount: 0,
            errors: [],
            duration: 0
        }

        if (!this.isOnline) {
            result.success = false
            result.errors.push('Not online')
            return result
        }

        // Mark sync in progress
        await this.prisma.syncStatus.update({
            where: { id: 'singleton' },
            data: { syncInProgress: true }
        })

        await this.notifyStatus()

        try {
            // 1. Process any queued changes first
            await this.processQueue()

            // Cache lastSyncTime once for the entire sync cycle
            const lastSyncTime = await this.getLastSyncTime()

            // 2. Push and pull tables in parallel phases based on dependencies
            for (const phase of SYNC_PHASES) {
                await Promise.all(phase.map(async (table) => {
                    const typedTable = table as SyncTable
                    
                    // Push
                    try {
                        const pushed = await this.pushTable(typedTable, lastSyncTime)
                        result.pushedCount += pushed
                    } catch (error) {
                        const errorMsg = `Push error for ${typedTable}: ${(error as Error).message}`
                        console.error(errorMsg)
                        result.errors.push(errorMsg)
                    }

                    // Pull
                    try {
                        const pulled = await this.pullTable(typedTable, lastSyncTime)
                        result.pulledCount += pulled
                    } catch (error) {
                        const errorMsg = `Pull error for ${typedTable}: ${(error as Error).message}`
                        console.error(errorMsg)
                        result.errors.push(errorMsg)
                    }
                }))
            }

            // Update last sync time
            await this.prisma.syncStatus.update({
                where: { id: 'singleton' },
                data: {
                    lastSyncAt: new Date(),
                    syncInProgress: false
                }
            })

        } catch (error) {
            result.success = false
            result.errors.push(`Sync failed: ${error}`)

            await this.prisma.syncStatus.update({
                where: { id: 'singleton' },
                data: { syncInProgress: false }
            })
        }

        result.duration = Date.now() - startTime
        console.log(`Sync completed in ${result.duration}ms: pushed=${result.pushedCount}, pulled=${result.pulledCount}`)

        await this.notifyStatus()

        return result
    }

    // Sync a single record immediately
    private async syncSingleRecord(
        tableName: SyncTable,
        recordId: string,
        operation: 'CREATE' | 'UPDATE' | 'DELETE',
        data?: Record<string, any>
    ): Promise<void> {
        const pool = await getSupabasePool()
        if (!pool) {
            throw new Error('Supabase pool not available')
        }

        if (operation === 'DELETE') {
            // Soft delete - update deletedAt
            await pool.query(
                `UPDATE "${tableName}" SET "deletedAt" = NOW(), "syncedAt" = NOW() WHERE "id" = $1`,
                [recordId]
            )
        } else if (operation === 'CREATE' || operation === 'UPDATE') {
            // Upsert the record
            if (!data) {
                // Fetch from local DB
                const localRecord = await this.getLocalRecord(tableName, recordId)
                if (!localRecord) return
                data = localRecord
            }

            await this.upsertToRemote(tableName, data!)

            // Mark as synced locally
            await this.markAsSynced(tableName, recordId)
        }
    }

    // Push unsynced local records to remote (batched)
    private async pushTable(tableName: SyncTable, lastSyncTime?: Date | null): Promise<number> {
        const unsyncedRecords = await this.getUnsyncedRecords(tableName, lastSyncTime ?? undefined)

        if (unsyncedRecords.length === 0) return 0

        console.log(`Pushing ${unsyncedRecords.length} ${tableName} records...`)

        const pool = await getSupabasePool()
        if (!pool) return 0

        const BATCH_SIZE = 500
        const syncedIds: string[] = []

        for (let i = 0; i < unsyncedRecords.length; i += BATCH_SIZE) {
            const batch = unsyncedRecords.slice(i, i + BATCH_SIZE)

            try {
                await this.upsertManyToRemote(tableName, batch as Record<string, any>[])
                syncedIds.push(...batch.map(r => r.id as string))
            } catch (error) {
                console.error(`Failed to push ${tableName} batch:`, (error as Error).message)
            }
        }

        // Batch mark as synced
        if (syncedIds.length > 0) {
            await this.markManySynced(tableName, syncedIds)
        }

        return syncedIds.length
    }

    // Pull newer remote records to local
    private async pullTable(tableName: SyncTable, lastSyncTime?: Date | null): Promise<number> {
        const lastSync = lastSyncTime !== undefined ? lastSyncTime : await this.getLastSyncTime()

        let query = `SELECT * FROM "${tableName}"`
        const params: any[] = []

        if (tableName === 'License') {
            if (lastSync) {
                query += ` WHERE "lastSyncAt" > $1`
                params.push(lastSync.toISOString())
            }
        } else {
            const hasUpdatedAt = !['SaleItem', 'ReturnItem', 'SupplierReturnItem', 'PurchaseOrderItem', 'Notification'].includes(tableName)
            if (lastSync) {
                if (hasUpdatedAt) {
                    query += ` WHERE ("updatedAt" > $1 OR "deletedAt" > $1)`
                } else {
                    query += ` WHERE ("createdAt" > $1 OR "deletedAt" > $1)`
                }
                params.push(lastSync.toISOString())
            } else {
                query += ` WHERE "deletedAt" IS NULL`
            }
        }

        query += ` LIMIT 500`

        try {
            const result = await executeQuery(query, params)

            if (result.rows.length === 0) return 0

            console.log(`Pulling ${result.rows.length} ${tableName} records...`)

            await this.upsertManyToLocal(tableName, result.rows)

            return result.rows.length
        } catch {
            // Table might not exist yet
            return 0
        }
    }

    private async getUnsyncedRecords(tableName: SyncTable, lastSyncTime?: Date): Promise<any[]> {
        const prismaTable = this.getPrismaTable(tableName)
        if (!prismaTable) return []

        const syncTime = lastSyncTime ?? await this.getLastSyncTime() ?? new Date(0)

        // License has custom singleton structure without standard sync timestamps
        if (tableName === 'License') {
            return (prismaTable as any).findMany({
                take: 1
            })
        }

        const hasUpdatedAt = !['SaleItem', 'ReturnItem', 'SupplierReturnItem', 'PurchaseOrderItem', 'Notification'].includes(tableName);
        
        // Push both active and soft-deleted records updated/deleted since last sync
        const whereClause: any = {}
        
        if (hasUpdatedAt) {
            whereClause.OR = [
                { syncedAt: null },
                { updatedAt: { gt: syncTime } },
                { deletedAt: { gt: syncTime } }
            ]
        } else {
            whereClause.OR = [
                { syncedAt: null },
                { deletedAt: { gt: syncTime } }
            ]
        }

        return (prismaTable as any).findMany({
            where: whereClause,
            take: 500
        })
    }

    private async getLocalRecord(tableName: SyncTable, recordId: string): Promise<any | null> {
        const prismaTable = this.getPrismaTable(tableName)
        if (!prismaTable) return null

        return (prismaTable as any).findUnique({
            where: { id: recordId }
        })
    }

    // Relation fields to exclude from sync data
    private static readonly RELATION_FIELDS = new Set([
        'category', 'product', 'user', 'customer', 'supplier', 'inventory',
        'sale', 'items', 'batches', 'sales', 'products', 'supplierReturns',
        'returns', 'returnItems', 'saleItems', 'supplierReturnItems', 'return',
        'purchaseOrders', 'purchaseOrder'
    ])

    // Legacy single-record upsert for queue processing
    private async upsertToRemote(tableName: SyncTable, data: Record<string, any>): Promise<void> {
        await this.upsertManyToRemote(tableName, [data])
    }

    private async upsertManyToRemote(tableName: SyncTable, records: Record<string, any>[]): Promise<void> {
        if (records.length === 0) return

        const pool = await getSupabasePool()
        if (!pool) {
            throw new Error('Supabase pool not available')
        }

        // Use the first record to determine columns
        const columns = Object.keys(records[0]).filter(k => !SyncService.RELATION_FIELDS.has(k))
        
        const values: any[] = []
        const valuePlaceholders: string[] = []
        
        let paramIndex = 1
        for (const record of records) {
            const rowPlaceholders: string[] = []
            for (const col of columns) {
                let val = record[col]
                if (val instanceof Date) val = val.toISOString()
                values.push(val)
                rowPlaceholders.push(`$${paramIndex++}`)
            }
            valuePlaceholders.push(`(${rowPlaceholders.join(', ')})`)
        }

        const updateColumns = columns.filter(col => col !== 'syncedAt')
        const updateSet = updateColumns.length > 0 
            ? updateColumns.map(col => `"${col}" = EXCLUDED."${col}"`).join(', ')
            : `"id" = EXCLUDED."id"`

        const query = `
            INSERT INTO "${tableName}" (${columns.map(c => `"${c}"`).join(', ')})
            VALUES ${valuePlaceholders.join(', ')}
            ON CONFLICT ("id") DO UPDATE SET ${updateSet}, "syncedAt" = NOW()
        `

        await pool.query(query, values)
    }

    // Legacy single-record upsert for queue processing
    private async upsertToLocal(tableName: SyncTable, data: Record<string, any>): Promise<void> {
        await this.upsertManyToLocal(tableName, [data])
    }

    private async upsertManyToLocal(tableName: SyncTable, records: Record<string, any>[]): Promise<void> {
        if (records.length === 0) return
        const prismaTable = this.getPrismaTable(tableName)
        if (!prismaTable) return

        // Fetch all local records that match the incoming IDs to check freshness
        const recordIds = records.map(r => r.id)
        const localRecords = await (prismaTable as any).findMany({
            where: { id: { in: recordIds } }
        })

        const localRecordMap = new Map(localRecords.map((r: any) => [r.id, new Date(r.updatedAt)]))
        const recordsToUpsert: Record<string, any>[] = []

        for (const data of records) {
            const localUpdated = localRecordMap.get(data.id)
            const remoteUpdated = new Date(data.updatedAt)

            // Skip if local record is newer
            if (localUpdated && localUpdated > remoteUpdated) {
                continue
            }
            
            recordsToUpsert.push(this.cleanDataForPrisma(data))
        }

        if (recordsToUpsert.length === 0) return

        // Execute bulk upsert in a transaction
        const transactions = recordsToUpsert.map(cleanData => 
            (prismaTable as any).upsert({
                where: { id: cleanData.id },
                update: { ...cleanData, syncedAt: new Date() },
                create: { ...cleanData, syncedAt: new Date() }
            })
        )

        await this.prisma.$transaction(transactions)
    }

    private cleanDataForPrisma(data: Record<string, any>): Record<string, any> {
        const result: Record<string, any> = {}

        for (const [key, value] of Object.entries(data)) {
            // Skip relation fields
            if (['category', 'product', 'user', 'customer', 'supplier', 'inventory',
                'sale', 'items', 'batches', 'sales', 'products', 'supplierReturns',
                'returns', 'returnItems', 'saleItems', 'supplierReturnItems', 'return',
                'purchaseOrders', 'purchaseOrder'].includes(key)) {
                continue
            }

            // Convert string dates
            if (typeof value === 'string' &&
                (key.endsWith('At') || key.endsWith('Date')) &&
                value.match(/^\d{4}-\d{2}-\d{2}/)) {
                result[key] = new Date(value)
            } else {
                result[key] = value
            }
        }

        return result
    }

    private async markAsSynced(tableName: SyncTable, recordId: string): Promise<void> {
        const prismaTable = this.getPrismaTable(tableName)
        if (!prismaTable) return

        const syncField = tableName === 'License' ? 'lastSyncAt' : 'syncedAt'
        await (prismaTable as any).update({
            where: { id: recordId },
            data: { [syncField]: new Date() }
        })
    }

    // Batch mark multiple records as synced in one query
    private async markManySynced(tableName: SyncTable, recordIds: string[]): Promise<void> {
        if (recordIds.length === 0) return
        const prismaTable = this.getPrismaTable(tableName)
        if (!prismaTable) return

        const syncField = tableName === 'License' ? 'lastSyncAt' : 'syncedAt'
        await (prismaTable as any).updateMany({
            where: { id: { in: recordIds } },
            data: { [syncField]: new Date() }
        })
    }

    private async getLastSyncTime(): Promise<Date | null> {
        const status = await this.prisma.syncStatus.findUnique({
            where: { id: 'singleton' }
        })
        return status?.lastSyncAt ?? null
    }

    private getPrismaTable(tableName: SyncTable): any {
        const tableMap: Record<SyncTable, any> = {
            'User': this.prisma.user,
            'Category': this.prisma.category,
            'Product': this.prisma.product,
            'Inventory': this.prisma.inventory,
            'InventoryBatch': this.prisma.inventoryBatch,
            'Sale': this.prisma.sale,
            'SaleItem': this.prisma.saleItem,
            'Return': this.prisma.return,
            'ReturnItem': this.prisma.returnItem,
            'Customer': this.prisma.customer,
            'Supplier': this.prisma.supplier,
            'SupplierReturn': this.prisma.supplierReturn,
            'SupplierReturnItem': this.prisma.supplierReturnItem,
            'Notification': this.prisma.notification,
            'License': this.prisma.license,
            'PurchaseOrder': this.prisma.purchaseOrder,
            'Discount': this.prisma.discount,
            'PurchaseOrderItem': this.prisma.purchaseOrderItem
        }

        return tableMap[tableName]
    }

    // Manual sync trigger
    async triggerSync(): Promise<SyncResult> {
        // Check online first
        await this.checkOnlineStatus()
        if (!this.isOnline) {
            return {
                success: false,
                pushedCount: 0,
                pulledCount: 0,
                errors: ['Not online - cannot sync'],
                duration: 0
            }
        }
        return this.performSync()
    }

    // Clean up
    destroy(): void {
        if (this.syncInterval) {
            clearInterval(this.syncInterval)
        }
        if (this.checkInterval) {
            clearInterval(this.checkInterval)
        }
    }
}

// Export singleton instance
export const syncService = SyncService.getInstance()
