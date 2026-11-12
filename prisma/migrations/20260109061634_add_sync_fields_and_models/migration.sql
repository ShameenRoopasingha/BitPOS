-- AlterTable
ALTER TABLE "Category" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "Category" ADD COLUMN "syncedAt" DATETIME;

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "Customer" ADD COLUMN "syncedAt" DATETIME;

-- AlterTable
ALTER TABLE "Inventory" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "Inventory" ADD COLUMN "syncedAt" DATETIME;

-- AlterTable
ALTER TABLE "InventoryBatch" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "InventoryBatch" ADD COLUMN "syncedAt" DATETIME;

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "Notification" ADD COLUMN "syncedAt" DATETIME;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "Product" ADD COLUMN "syncedAt" DATETIME;

-- AlterTable
ALTER TABLE "Return" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "Return" ADD COLUMN "syncedAt" DATETIME;

-- AlterTable
ALTER TABLE "ReturnItem" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "ReturnItem" ADD COLUMN "syncedAt" DATETIME;

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "Sale" ADD COLUMN "syncedAt" DATETIME;

-- AlterTable
ALTER TABLE "SaleItem" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "SaleItem" ADD COLUMN "syncedAt" DATETIME;

-- AlterTable
ALTER TABLE "Supplier" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "Supplier" ADD COLUMN "syncedAt" DATETIME;

-- AlterTable
ALTER TABLE "SupplierReturn" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "SupplierReturn" ADD COLUMN "syncedAt" DATETIME;

-- AlterTable
ALTER TABLE "SupplierReturnItem" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "SupplierReturnItem" ADD COLUMN "syncedAt" DATETIME;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "User" ADD COLUMN "syncedAt" DATETIME;

-- CreateTable
CREATE TABLE "SyncQueue" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tableName" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "data" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retryCount" INTEGER NOT NULL DEFAULT 0
);

-- CreateTable
CREATE TABLE "SyncStatus" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'singleton',
    "lastSyncAt" DATETIME,
    "isOnline" BOOLEAN NOT NULL DEFAULT false,
    "lastOnlineAt" DATETIME,
    "syncInProgress" BOOLEAN NOT NULL DEFAULT false,
    "pendingCount" INTEGER NOT NULL DEFAULT 0
);

-- CreateIndex
CREATE INDEX "SyncQueue_tableName_recordId_idx" ON "SyncQueue"("tableName", "recordId");
