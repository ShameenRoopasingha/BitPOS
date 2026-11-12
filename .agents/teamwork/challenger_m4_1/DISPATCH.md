## 2026-10-04T17:37:46Z
You are Challenger M4-1 for Milestone M4 (Sales, Cart, Returns & Validation Bounds).
Your working directory is: E:/Bitgard/pos/.agents/teamwork/challenger_m4_1/
Your parent orchestrator conversation ID is: f992ad38-b65e-4104-bf38-822676860d5e

MANDATORY INPUTS:
- Read ORIGINAL_REQUEST.md: E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md
- Read PROJECT.md: E:/Bitgard/pos/PROJECT.md
- Read Worker handoff: E:/Bitgard/pos/.agents/teamwork/worker_m4_1/handoff.md

SCOPE & TASKS:
Empirically stress-test the M4 implementation by writing and executing adversarial challenge scripts:
1. Test Cart & Loose Items: Fractional quantities for LOOSE items, clamping to >= 0, tax inclusive vs exclusive math.
2. Test Return Bounds:
   - Attempt to return items from a VOIDED sale -> must fail.
   - Attempt to return product not on sale -> must fail.
   - Attempt to return quantity > original sold minus prior returns -> must fail.
   - Test review idempotency on `rejectItem` and `approveItem` -> must fail if already reviewed.
3. Test Sale Void Net Stock:
   - Create sale for 10 items. Return 4 items. Void sale -> verify exactly 6 items are restored to inventory, NOT 10!
4. Test Purchase Orders:
   - Verify unique sequential PO numbers matching `/^PO-\d+/`.
   - Test receiving bounds: negative quantity, exceeding ordered quantity.
5. Formulate your verdict: APPROVE or FAIL.
6. Write your report to:
   E:/Bitgard/pos/.agents/teamwork/challenger_m4_1/handoff.md
7. When complete, send a message to parent orchestrator (Recipient: f992ad38-b65e-4104-bf38-822676860d5e).
