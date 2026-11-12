# Progress: Explorer M4-3
- Last visited: 2026-10-04T16:50:00Z
- Status: Investigation completed for Features 24, 25, 26. Writing handoff report and step-by-step blueprints for Worker M4-1.
- Findings:
  - Feature 24: `PurchaseOrderService.create` lacks transactional atomicity and robust sequential PO number generation (collides on concurrent creations and post-deletion counts). `receiveItems` does not reject negative quantities (silently no-ops) and lacks upper bound validation against `poItem.quantity`, allowing uncapped inventory inflation.
  - Feature 25: `ReportsPage.tsx` query selector targets `.recharts-wrapper svg` instead of `.apexcharts-canvas svg`, causing print reports to always render "Chart not available".
  - Feature 26: Supabase PostgreSQL DDL (`TABLE_CREATE_STATEMENTS` in `supabase.client.ts`) is missing `Discount`, `PurchaseOrder`, `PurchaseOrderItem`, and `License`. `sync.service.ts` hardcodes `where: { deletedAt: null }` in `getUnsyncedRecords`, completely blocking soft-deleted records from ever pushing to Supabase. Also discovered schema mismatches where `License` and `PurchaseOrderItem` lack `updatedAt`/`syncedAt`/`deletedAt` causing unhandled runtime errors in sync operations.
