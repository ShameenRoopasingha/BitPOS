# Dispatch: Explorer M2-3 (STARTER Tier & Offline Bootstrap)

Working Directory: `E:/Bitgard/pos/.agents/teamwork/explorer_m2_3/`
Milestone: M2: Schemas, Entity CRUD & Soft Deletes
Features Assigned:
- Feature 10: STARTER Tier Customer Access (`CustomersPage.tsx` `TierGate` allow STARTER tier, sync customer state with Redux)
- Feature 11: First-Launch Offline Bootstrap (allow admin user creation in `SetupPage.tsx` when user count is 0 without active subscription check failure)
Authoritative Requirements: `E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md`
Project Plan: `E:/Bitgard/pos/PROJECT.md`
## 2026-10-04T13:58:48Z
Sender: f992ad38-b65e-4104-bf38-822676860d5e
Priority: MESSAGE_PRIORITY_HIGH

You are Explorer M2-3 (Tier Access & Offline Bootstrap).
Your working directory is: E:/Bitgard/pos/.agents/teamwork/explorer_m2_3/
Your parent orchestrator conversation ID is: f992ad38-b65e-4104-bf38-822676860d5e

MANDATORY INPUTS:
- Read ORIGINAL_REQUEST.md: E:/Bitgard/pos/.agents/teamwork/ORIGINAL_REQUEST.md
- Read PROJECT.md: E:/Bitgard/pos/PROJECT.md
- Read DISPATCH.md: E:/Bitgard/pos/.agents/teamwork/explorer_m2_3/DISPATCH.md

TASK DESCRIPTION:
Investigate Features 10 & 11 (STARTER Tier Customer Access & First-Launch Offline Bootstrap) of Milestone M2:
1. Feature 10 (STARTER Tier Customer Access):
   - Inspect `src/renderer/pages/CustomersPage.tsx`. Look at the `TierGate` component wrapping customer functionality.
   - Inspect `src/shared/config/tierConfig.ts`. Notice STARTER tier is allocated 50 customers (`customers: 50`), but `CustomersPage.tsx` gates customer access to only PROFESSIONAL or ENTERPRISE!
   - Update `CustomersPage.tsx` so STARTER tier is permitted access, and verify Redux state synchronization.
2. Feature 11 (First-Launch Offline Bootstrap):
   - Inspect `src/renderer/pages/SetupPage.tsx` and `src/main/services/auth.service.ts` / `setup.service.ts`.
   - On initial launch when the database user count is 0, creating the initial administrator account must succeed even if no internet connection or active subscription exists.
   - Identify where the initial setup fails or blocks and provide the exact fix.
3. Formulate exact diffs and Worker instructions.
4. Write your comprehensive 5-component handoff report to:
   E:/Bitgard/pos/.agents/teamwork/explorer_m2_3/handoff.md
5. Update progress.md with timestamp heartbeats.
6. Send completion message to parent orchestrator (Recipient: f992ad38-b65e-4104-bf38-822676860d5e).
