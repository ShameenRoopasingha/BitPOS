# BRIEFING — 2026-10-04T16:52:00Z

## Mission
Analyze Features 17 (fractional/decimal quantities for loose items, line/cart totals precision & clamping), 18 (tax calculation & taxInclusive mode in cart and sale.service), 23 (discount usage tracking in SaleService.create), and CH-MS3 discount schema validation failure in discounts.spec.ts / schemas/index.ts. Produce detailed blueprint for Worker M4-1.

## 🔒 My Identity
- Archetype: explorer
- Roles: investigation, blueprinting
- Working directory: E:/Bitgard/pos/.agents/teamwork/explorer_m4_1
- Original parent: f992ad38-b65e-4104-bf38-822676860d5e
- Milestone: M4

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- Produce concrete step-by-step blueprints for Worker M4-1 with exact code snippets

## Current Parent
- Conversation ID: f992ad38-b65e-4104-bf38-822676860d5e
- Updated: not yet

## Investigation State
- **Explored paths**:
  - `src/renderer/store/slices/cartSlice.ts`
  - `src/renderer/store/slices/settingsSlice.ts`
  - `src/renderer/pages/SalesPage.tsx`
  - `src/renderer/pages/SettingsPage.tsx`
  - `src/main/services/sale.service.ts`
  - `src/main/services/discount.service.ts`
  - `src/shared/schemas/index.ts`
  - `src/shared/types/api.ts`
  - `tests/adversarial/m2-challenge.spec.ts`
  - `tests/e2e/run-all.ts`
- **Key findings**:
  1. `cartSlice.ts` currently hardcodes `Math.max(1, quantity)` in `updateQuantity`, blocking fractional quantities for LOOSE items like 0.5 kg. Line item and cart totals are not rounded to 2 decimal places and not clamped to `>= 0`.
  2. `taxInclusive` exists in `settingsSlice.ts` and `SettingsPage.tsx`, but `cartSlice.ts` and `sale.service.ts` have no awareness of `taxInclusive`. `CreateSaleSchema` does not accept `taxInclusive` or `discountCode`.
  3. `DiscountService.incrementUsage` exists but is never invoked when a sale is created in `SaleService.create`.
  4. CH-MS3 fails because `usageLimit` in `CreateDiscountSchema` uses `z.number().int().positive(...)` without a custom message on `.int()`. Floats like `3.5` trigger `"Expected integer, received float"` rather than `"Usage limit must be a positive integer"`.
- **Unexplored areas**: None within M4-1 scope.

## Key Decisions Made
- Fully specified arithmetic formulas for inclusive vs exclusive tax matching retail standard and preserving backward compatibility.
- Designed schema additions (`taxInclusive?: boolean`, `discountCode?: string | null`) in `CreateSaleSchema` and `CreateSaleInput`.
- Designed exact blueprints for Worker M4-1 across 5 target files.

## Artifact Index
- E:/Bitgard/pos/.agents/teamwork/explorer_m4_1/DISPATCH.md — Dispatch log
- E:/Bitgard/pos/.agents/teamwork/explorer_m4_1/progress.md — Liveness heartbeat
- E:/Bitgard/pos/.agents/teamwork/explorer_m4_1/handoff.md — Final handoff report
