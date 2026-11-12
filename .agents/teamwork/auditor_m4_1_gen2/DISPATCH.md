# Dispatch: Forensic Auditor M4-1 (Generation 2)

**Timestamp**: 2026-10-05T03:22:00Z
**Assignee**: `auditor_m4_1_gen2`
**Type**: `teamwork_preview_auditor`
**Working Directory**: `E:/Bitgard/pos/.agents/teamwork/auditor_m4_1_gen2/`
**Parent Conversation ID**: `f992ad38-b65e-4104-bf38-822676860d5e`

## Mandatory Directives
1. You MUST read `ORIGINAL_REQUEST.md` at `E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md` before starting work.
2. Read `PROJECT.md` at `E:/Bitgard/pos/PROJECT.md`.
3. Read worker handoff reports:
   - `E:/Bitgard/pos/.agents/teamwork/worker_m4_1/handoff.md`
   - `E:/Bitgard/pos/.agents/teamwork/worker_m4_2/handoff.md`

## Forensic Audit Scope
Perform strict forensic integrity auditing across all 9 modified files in Milestone M4:
1. `src/renderer/store/slices/cartSlice.ts`
2. `src/main/services/sale.service.ts`
3. `src/main/services/return.service.ts`
4. `src/main/services/purchaseOrder.service.ts`
5. `src/renderer/pages/ReportsPage.tsx`
6. `src/main/services/sync.service.ts`
7. `src/shared/schemas/index.ts`
8. `src/shared/types/api.ts`
9. `src/main/database/supabase.client.ts`

## Integrity Checks
- Check for test evasion, test-specific hardcoding, dummy mocks, fake returns, facades.
- Verify authenticity of business logic:
  - Loose item decimal quantities & rounding in cart
  - Tax-inclusive calculation consistency between cart and backend
  - Discount usage incrementing
  - Sale void net stock restoration (`soldQty - returnedQty`)
  - Return validation: void check, product lineage, quantity bounds (`prior + requested <= original`), review idempotency
  - Purchase order number generation format `/^PO-\d+/` and receiving bounds
  - Soft-delete handling in sync and DDL definitions in Supabase client
- Run independent verification commands:
  - `npx tsc --noEmit`
  - `npm run build:web`
  - `npx tsx tests/e2e/run-all.ts`

## Deliverable
Write your forensic audit report to `E:/Bitgard/pos/.agents/teamwork/auditor_m4_1_gen2/handoff.md`:
- Explicit Verdict: `CLEAN` or `INTEGRITY VIOLATION`. (Binary veto).
Notify parent orchestrator via `send_message`.
