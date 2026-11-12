## 2026-10-04T21:42:57Z
You are Worker M4-2 for Milestone M4 (Sales, Cart, Returns & Validation Bounds).
Your working directory is: E:/Bitgard/pos/.agents/teamwork/worker_m4_2/
Your parent orchestrator conversation ID is: f992ad38-b65e-4104-bf38-822676860d5e

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

MANDATORY INPUTS (READ FIRST):
- ORIGINAL_REQUEST.md: E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md
- PROJECT.md: E:/Bitgard/pos/PROJECT.md
- Explorer M4-3 Handoff: E:/Bitgard/pos/.agents/teamwork/explorer_m4_3/handoff.md (specifically Blueprint 3, lines 390–455)

EXCLUSIVE FILE OWNERSHIP (Only you may modify this file):
- `src/main/database/supabase.client.ts`

SCOPE & TASK:
In `src/main/database/supabase.client.ts`, update `TABLE_CREATE_STATEMENTS` to append the PostgreSQL DDL create table statements for:
1. `Discount`:
```sql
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
```
2. `PurchaseOrder`:
```sql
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
```
3. `PurchaseOrderItem`:
```sql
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
```
4. `License`:
```sql
-- App Licensing & Subscription
CREATE TABLE IF NOT EXISTS "License" (
    "id" TEXT PRIMARY KEY DEFAULT 'singleton',
    "tier" TEXT NOT NULL,
    "cycle" TEXT DEFAULT 'MONTHLY',
    "expiresAt" TIMESTAMP NOT NULL,
    "signature" TEXT NOT NULL,
    "lastSyncAt" TIMESTAMP DEFAULT NOW()
);
```

Verification:
- Run `npx tsc --noEmit`
- Run `npx tsc -b`
- Run `npm run build:web`
- Run `npx tsx tests/e2e/run-all.ts`
All must exit with code 0.

Write your report to:
`E:/Bitgard/pos/.agents/teamwork/worker_m4_2/handoff.md`
When complete, notify parent orchestrator (Recipient: f992ad38-b65e-4104-bf38-822676860d5e).
