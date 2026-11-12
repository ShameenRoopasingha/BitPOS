# Implementation Plan: Subscription Distribution & Tier Enforcement

This plan details the architecture required to link your website subscriptions to the downloaded POS application, ensuring that features are locked or unlocked based on the customer's subscription tier.

## User Review Required
> [!IMPORTANT]
> This plan proposes using a **License Key System** where your website generates a cryptographically signed key upon purchase, which the user pastes into the app. Please confirm if this is acceptable, or if you prefer an email/password "Login to Activate" flow.

## Open Questions
1. **Website Stack:** Is your subscription website built on Supabase? If so, we can directly link the Desktop app to your website's database to verify licenses.
2. **Payment Gateway:** What payment provider (Stripe, LemonSqueezy, etc.) will you use on the website? This determines how we generate the license key upon successful payment.
3. **Offline Limit:** How often should the app "check-in" to the internet to verify the subscription hasn't been cancelled? (e.g., must connect to internet at least once every 30 days).

---

## 1. Distribution & Licensing Architecture

### Website Flow (To be built separately)
1. Customer visits your website, selects a tier (Starter, Pro, Enterprise), and pays via Stripe.
2. The website generates a cryptographically signed JWT (JSON Web Token) containing:
   - `tier: 'PRO'`
   - `expiresAt: '2027-06-02'`
   - `signature: '...'`
3. The website displays a **License Key** (or Activation Code) and provides a download link for the packaged `.exe` (Windows) or `.dmg` (Mac).

### Desktop App Activation Flow
1. User installs and opens the app.
2. An **Activation Screen** appears, blocking access to the POS.
3. User pastes their License Key.
4. The app verifies the signature using a built-in public key (preventing fake keys).
5. The license data is stored securely in the local SQLite database.

---

## 2. Proposed Technical Changes

### Schema Update
#### [MODIFY] `prisma/schema.prisma`
Add a new model to securely store the local license state:
```prisma
model License {
  id         String   @id @default("singleton")
  tier       String   // STARTER, PRO, ENTERPRISE
  expiresAt  DateTime
  signature  String   // To prevent tampering with SQLite directly
  lastSyncAt DateTime @default(now())
}
```

### Electron Backend Verification
#### [NEW] `src/main/services/license.service.ts`
*   Service responsible for parsing and verifying the License Key signature.
*   Enforces backend limits (e.g., throwing an error if the user tries to create >1 User on the Starter tier).
*   Handles the periodic online check-in to verify the subscription wasn't cancelled or refunded.

### Frontend Integration
#### [NEW] `src/renderer/pages/ActivationPage.tsx`
*   A new initial route that renders if no valid license is found.
*   Contains an input field to paste the License Key and a button to verify it via IPC.

#### [MODIFY] `src/renderer/store/slices/licenseSlice.ts`
*   New Redux slice to hold the active `tier` and `expiresAt` state.

#### [NEW] `src/renderer/components/TierGate.tsx`
*   A wrapper component to easily hide features based on tier.
*   *Example Usage:* `<TierGate required="PRO"><SuppliersPage /></TierGate>`

#### [MODIFY] Application Pages
*   **Settings/Users:** Hide "Add User" button for Starter tier.
*   **Reports:** Show a "Pro Feature" lock screen over advanced reports if on Starter tier.
*   **Suppliers:** Completely lock the Suppliers module behind the Pro/Enterprise tier.

## Verification Plan
### Offline Tamper Test
1. Generate a valid "Starter" license and activate the app.
2. Manually edit the SQLite database to change `tier` to `ENTERPRISE`.
3. Restart the app. The `license.service.ts` should detect a signature mismatch, invalidate the license, and return the user to the Activation screen.

### Tier Restrictions Test
1. Activate a "Starter" license.
2. Attempt to navigate to the Suppliers page. Verify the "Upgrade Required" modal appears.
3. Attempt to create a second User account. Verify the backend rejects the request.
