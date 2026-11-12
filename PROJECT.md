# Project: POS & IMS CRUD Bug Remediation & Tauri Migration

## Architecture
- **Desktop Runtime (Target)**: Tauri (Rust backend + Webview2) + Vite + React 18 + Redux Toolkit + TypeScript (replacing Electron)
- **Database & Persistence**: SQLite via Prisma ORM / local database + Supabase PostgreSQL (cloud sync)
- **Data Flow (Tauri Target)**:
  - UI Components (React/Tailwind) -> Redux Store / Custom Hooks -> Tauri IPC (`@tauri-apps/api`)
  - Tauri Commands / Handlers -> Service Layer / Local Database Interface
  - Local Database -> SQLite (`dev.db` / AppData local storage)
- **Data Flow (Current Electron)**:
  - UI Components -> Redux Store / Custom Hooks -> `window.electronAPI` (Preload Bridge)
  - Preload Bridge -> `ipcRenderer.invoke` -> Electron Main IPC Handlers (`src/main/controllers/index.ts`)
  - Controllers -> Zod Validation (`src/shared/schemas/index.ts`) -> Service Layer (`src/main/services/*.ts`)
  - Services -> Prisma Client (`src/main/database/index.ts`) -> SQLite Database (`prisma/dev.db`)

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | TypeScript Compilation & Mock API | Fix TS2741 (`processBatchDefect`) and TS2322 (`todaySalesCount`) in `mockApi.ts` so `tsc -b` and `tsc --noEmit` pass cleanly | M1 | sentinel/survey |
| 2 | Low Stock Detection Crash | Fix `InventoryService.getLowStock` crash caused by accessing undefined `prisma.inventory.fields.minStock` | M1 | sentinel/survey |
| 3 | Controller Validation Error Handling | Wrap IPC controller Zod parsing in try/catch to return structured `{ success: false, error: ... }` instead of rejecting IPC promises | M1 | sentinel/survey |
| 4 | Stale Repository Cleanup | Remove redundant stale file `src/renderer/pages/SettingsPage.tsx_reversed` | M1 | survey |
| 5 | Product Schema & Field Persistence | Include `barcode`, `sellType`, `unitOfMeasure` in Product schemas; allow non-negative cost (`cost >= 0`); persist in `ProductService.create` & `update` | M2 | survey |
| 6 | Customer Schema & National ID | Include `nid` and `isActive` in `CreateCustomerSchema` and `UpdateCustomerSchema` | M2 | survey |
| 7 | Loose Product Sale Schema | Allow positive floating-point quantities in `SaleItemInputSchema` and non-negative line prices | M2 | survey |
| 8 | Missing Mutation Schemas | Define Zod schemas for Return, SupplierReturn, Discount, and PurchaseOrder mutations | M2 | survey |
| 9 | Relational Soft-Delete Integrity | Convert destructive hard deletes causing FK RESTRICT crashes to soft deletes (`deletedAt: new Date()`) across User, Customer, Product, Supplier, Category; filter `deletedAt: null` in reads | M2 | sentinel/survey |
| 10 | STARTER Tier Customer Access | Update `CustomersPage.tsx` `TierGate` to allow STARTER tier (allocated 50 customers in `tierConfig.ts`); synchronize customer state with Redux | M2 | survey |
| 11 | First-Launch Offline Bootstrap | Allow admin user creation in `SetupPage.tsx` when user count is 0 without active subscription check failure | M2 | survey |
| 12 | Multi-Step Transaction Atomicity | Wrap sales, returns, supplier returns, PO receipt, and product creation multi-table mutations in `prisma.$transaction` to eliminate atomicity gaps | M3 | sentinel/survey |
| 13 | Inventory & Batch Consistency | Fix `InventoryService.recalculateTotalQuantity` to not wipe non-batch products to 0 stock, and keep `InventoryBatch` synchronized with `Inventory` deductions/receipts | M3 | sentinel/survey |
| 14 | Stock Availability & Overselling Guard | Validate `inventory.quantity >= item.quantity` in `SaleService.create` to prevent negative stock and race condition overselling | M3 | survey |
| 15 | Batch Defect Atomic Processing | Validate supplier existence before modifying batch quantity/status in `processBatchDefect` | M3 | survey |
| 16 | UI Stock State Synchronization | Trigger inventory reloads (`loadInventory`, `fetchProducts`) after defect processing, return rejections, and supplier returns | M3 | survey |
| 17 | Decimal Quantities & Non-Negative Cart | Update `cartSlice.ts` to support fractional quantities for LOOSE items and clamp line item & cart totals to `>= 0` | M4 | survey |
| 18 | Tax Calculation & Inclusion Mode | Honor `taxInclusive` configuration in `cartSlice.ts` and backend `sale.service.ts` | M4 | survey |
| 19 | Return Item & Quantity Validation | Validate returned items belong to original sale, do not exceed sold quantity minus prior returns, sale is not voided; handle `PARTIALLY_RETURNED` status | M4 | sentinel/survey |
| 20 | Return Rejection Idempotency | Guard `ReturnService.rejectItem` to only allow rejecting `PENDING` items, preventing duplicate inventory inflation | M4 | survey |
| 21 | Sale Void Inventory Duplication Fix | In `SaleService.void`, calculate net items remaining after returns before restoring stock; prevent double inventory restoration | M4 | survey |
| 22 | Clean Sales Reports | Exclude `VOIDED` sales from revenue and transaction metrics in `SaleService.getByDateRange` and `ReportsPage.tsx` | M4 | survey |
| 23 | Discount Usage Tracking | Wire `DiscountService.incrementUsage` into `SaleService.create` when discount codes are applied | M4 | survey |
| 24 | Atomic PO Generation & Bounds | Generate unique PO numbers reliably; validate receiving quantities in `PurchaseOrderService` | M4 | survey |
| 25 | Reports Chart Print Selector | Fix chart selector in `ReportsPage.tsx` from `.recharts-wrapper svg` to `.apexcharts-canvas svg` | M4 | survey |
| 26 | Supabase Sync DDL & Soft Deletes | Add missing tables (`Discount`, `PurchaseOrder`, `PurchaseOrderItem`, `License`) to Supabase DDL; push soft-deleted records to cloud | M4 | survey |
| 27 | Tauri Configuration & Rust Setup | Initialize Tauri core configuration (`tauri.conf.json`), Cargo manifest, and Rust application scaffold | M5 | sentinel/user |
| 28 | Tauri IPC & API Bridge | Implement Tauri command bridge to replace Electron IPC handlers (`window.electronAPI`), ensuring full API parity for frontend | M5 | sentinel/user |
| 29 | Tauri Build & Electron Decommissioning | Update Vite config, package scripts, build pipelines for Tauri; remove Electron dependencies and verify Tauri application build/run | M5 | sentinel/user |
| 30 | Comprehensive Issue & Migration Documentation | Generate final summary report detailing all functional CRUD bugs fixed, root causes, code changes, and structural changes for Tauri migration | M6 | sentinel/user |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| 1 | M1: Build Health, Types & Core Infrastructure | Fix `mockApi.ts` build errors, `InventoryService.getLowStock` crash, controller Zod error handling, delete reversed file | none | DONE |
| 2 | M2: Schemas, Entity CRUD & Soft Deletes | Zod schemas, product/customer field persistence, soft-delete migration preventing FK RESTRICT crashes, STARTER tier gate, offline setup | M1 | DONE |
| 3 | M3: Transactions, Stock Recalculation & Atomicity | Multi-table `prisma.$transaction` wrappers, `Inventory` vs `InventoryBatch` consistency, overselling validation, defect processing, UI stock refresh | M2 | DONE |
| 4 | M4: Sales, Cart, Returns & Validation Bounds | Cart loose items & non-negative totals, return bounds & idempotency, void restore fix, discount usage, PO generation, sync DDL | M3 | DONE |
| 5 | M5: Tauri Desktop Migration | Scaffold Tauri project, implement Tauri IPC commands mirroring ElectronAPI, transition frontend bridge, decommission Electron, verify build & run | M1, M2, M3, M4 | DONE |
| 6 | M6: E2E Verification, Adversarial Hardening & Documentation | Full automated test suite execution, adversarial coverage hardening, and final comprehensive report generation | M5 | DONE |

## Interface Contracts
### Controllers / Tauri Commands ↔ Services
- All service methods return `Promise<ApiResponse<T>>` where `ApiResponse<T> = { success: true; data: T } | { success: false; error: string }`.
- Handlers/Commands must never throw uncaught exceptions; errors must be returned as `{ success: false, error: err.message }`.
- Multi-table mutations must be wrapped in `prisma.$transaction(async (tx) => { ... })`.

### Schemas ↔ Forms
- `CreateProductSchema`: includes `barcode: z.string().optional()`, `sellType: z.enum(['PACKAGED', 'LOOSE']).default('PACKAGED')`, `unitOfMeasure: z.string().default('pcs')`, `cost: z.number().nonnegative()`.
- `SaleItemInputSchema`: `quantity: z.number().positive()` (allows decimals like `0.5` for loose items), `price: z.number().nonnegative()`.
- `SaleStatus`: `'COMPLETED' | 'VOIDED' | 'PENDING' | 'PARTIALLY_RETURNED'`.

### Desktop Runtime Bridge Contract
- Frontend consumes desktop APIs via abstracted bridge (previously `window.electronAPI`, migrating to Tauri API invoking `invoke('command_name', args)`).
- All API methods signature: `(args?: T) => Promise<ApiResponse<R>>` must remain backward compatible during migration so UI components function seamlessly.

## Code Layout
- Frontend UI: `src/renderer/` (pages, components, store, lib)
- Backend Main: `src/main/` (controllers, services, database, auth)
- Shared Types & Schemas: `src/shared/` (schemas, types, config)
- Database: `prisma/` (schema.prisma, migrations, seeds)
- Tauri Core: `src-tauri/` (tauri.conf.json, Cargo.toml, src/main.rs, src/commands/)
- Agent Coordination: `.agents/teamwork/` (orchestrator, reviews, tests)
