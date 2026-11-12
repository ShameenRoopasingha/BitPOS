# Handoff Report — Explorer M2-3: Tier Access & Offline Bootstrap

**Author**: Explorer M2-3 (`explorer_m2_3`)  
**Milestone**: M2: Schemas, Entity CRUD & Soft Deletes  
**Assigned Features**:
- **Feature 10**: STARTER Tier Customer Access (`CustomersPage.tsx`, `tierConfig.ts`, Redux `customersSlice`, POS `SalesPage.tsx`)
- **Feature 11**: First-Launch Offline Bootstrap (`SetupPage.tsx`, `tierEnforcement.service.ts`, `license.service.ts`, `auth.service.ts`)

---

## 1. Observation

### 1.1 Feature 10: STARTER Tier Customer Lockout & State Desynchronization

#### Observation 10.1: `tierConfig.ts` Allocates 50 Customers to STARTER Plan
- **File**: `E:/Bitgard/pos/src/shared/config/tierConfig.ts`, lines 24–33
- **Verbatim Code**:
  ```ts
  STARTER: {
      maxProducts: 50,
      maxUsers: 1,
      maxCustomers: 50,
      maxSuppliers: 0,
      hasReports: false,
      hasDiscounts: false,
      hasPurchaseOrders: false,
      hasBarcode: false
  },
  ```
- **Observed Behavior**: The configuration explicitly grants subscribers on the `STARTER` plan up to 50 customers (`maxCustomers: 50`).

#### Observation 10.2: `CustomersPage.tsx` Imposes Strict PRO/ENTERPRISE TierGate Lockout
- **File**: `E:/Bitgard/pos/src/renderer/pages/CustomersPage.tsx`, line 280
- **Verbatim Code**:
  ```tsx
  <TierGate requiredTier={['PRO', 'ENTERPRISE']} featureName="Customer Management">
  ```
- **Observed Behavior**: `CustomersPage.tsx` wraps the entire customer management view inside `<TierGate requiredTier={['PRO', 'ENTERPRISE']} ...>`. Any business operating on the `STARTER` plan is presented with an "Upgrade Required" card (`TierGate.tsx:49-59`) and blocked from viewing, creating, or editing customers, directly contradicting `tierConfig.ts`.

#### Observation 10.3: `CustomersPage.tsx` Bypasses Redux Store `customersSlice`
- **File**: `E:/Bitgard/pos/src/renderer/pages/CustomersPage.tsx`, lines 43–78
- **Verbatim Code**:
  ```tsx
  const dispatch = useAppDispatch()
  const [customers, setCustomers] = useState<Customer[]>([])
  const [isLoading, setIsLoading] = useState(true)
  ...
  useEffect(() => {
      loadCustomers()
  }, [])
  ...
  const loadCustomers = async () => {
      setIsLoading(true)
      try {
          const result = await window.electronAPI.customers.getAll()
          if (result.success) {
              setCustomers(result.data || [])
          }
      } catch (error) {
          console.error('Failed to load customers:', error)
      } finally {
          setIsLoading(false)
      }
  }
  ```
- **Observed Behavior**:
  - `CustomersPage.tsx` stores customer data solely in local component state (`useState<Customer[]>([])`).
  - An entire Redux slice (`src/renderer/store/slices/customersSlice.ts`) exists with `fetchCustomers`, `searchCustomers`, `customerAdded`, `customerUpdated`, and `customerRemoved`, and is registered in `store/index.ts`.
  - Because `CustomersPage.tsx` never dispatches `fetchCustomers()` nor reads `state.customers.items`, any customer created, updated, or deleted on `CustomersPage.tsx` is completely isolated to that page's local state.

#### Observation 10.4: `SalesPage.tsx` Customer Search Desynchronization
- **File**: `E:/Bitgard/pos/src/renderer/pages/SalesPage.tsx`, lines 56, 146, 182–191, 443–445
- **Verbatim Code**:
  ```tsx
  const [customers, setCustomers] = useState<Customer[]>([])
  ...
  useEffect(() => {
      dispatch(fetchProducts())
      loadCustomers()
  }, [dispatch])
  ...
  const loadCustomers = async () => {
      try {
          const result = await window.electronAPI.customers.getAll()
          if (result.success) {
              setCustomers(result.data || [])
          }
      } catch (error) { ... }
  }
  ```
- **Observed Behavior**:
  - POS `SalesPage.tsx` also maintains its own private `useState<Customer[]>([])` for `SmartSearch` customer assignment.
  - When a cashier adds or edits a customer in `CustomersPage.tsx` and navigates to `SalesPage.tsx`, the customer list in `SalesPage.tsx` is stale unless the entire window is reloaded.
  - Both pages should synchronize via Redux store's `customersSlice`.

---

### 1.2 Feature 11: First-Launch Offline Bootstrap Deadlock

#### Observation 11.1: `SetupPage.tsx` Offline Promise
- **File**: `E:/Bitgard/pos/src/renderer/pages/SetupPage.tsx`, lines 27–35, 74–76
- **Verbatim Code**:
  ```tsx
  // CardDescription on line 75:
  <CardDescription className="text-zinc-400">
      Create your offline Admin account to get started. No internet required.
  </CardDescription>

  // Form submission on lines 28-34:
  const result = await window.electronAPI.users.create({
      name,
      email,
      password,
      role: 'SHOP_OWNER',
      isActive: true
  })
  ```
- **Observed Behavior**:
  - On first launch when database user count is 0, `LoginPage.tsx:28-30` detects `auth.checkSetupRequired() === true` and routes the user to `SetupPage.tsx`.
  - `SetupPage.tsx` promises offline setup ("No internet required") and submits the initial `SHOP_OWNER` account via `window.electronAPI.users.create`.

#### Observation 11.2: Controller Enforces `TierEnforcementService.canCreateUser()`
- **File**: `E:/Bitgard/pos/src/main/controllers/index.ts`, lines 85–98
- **Verbatim Code**:
  ```ts
  ipcMain.handle(IPC_CHANNELS.USERS_CREATE, async (_, data) => {
      try {
          const check = await TierEnforcementService.canCreateUser()
          if (!check.allowed) return { success: false, error: check.reason }

          const validation = safeValidate(CreateUserSchema, data)
          if (!validation.success) return { success: false, error: validation.error }

          return await UserService.create(validation.data)
      } catch (error: any) {
          console.error('USERS_CREATE error:', error)
          return { success: false, error: error?.message || 'Failed to create user' }
      }
  })
  ```
- **Observed Behavior**: Every user creation request via `USERS_CREATE` is intercepted by `TierEnforcementService.canCreateUser()`.

#### Observation 11.3: `TierEnforcementService.canCreateUser()` Blocks 100% of Offline First-Time Setups
- **File**: `E:/Bitgard/pos/src/main/services/tierEnforcement.service.ts`, lines 27–44
- **Verbatim Code**:
  ```ts
  public static async canCreateUser(): Promise<{ allowed: boolean; reason?: string; current?: number; limit?: number }> {
      const status = await LicenseService.getInstance().getCurrentStatus();
      if (!status.isActive) return { allowed: false, reason: 'No active subscription.' };
      
      const limit = status.limits?.maxUsers ?? 0;
      const prisma = getPrismaClient();
      const currentCount = await prisma.user.count({ where: { deletedAt: null } });
      
      if (currentCount >= limit) {
          return { 
              allowed: false, 
              reason: `User limit reached (${currentCount}/${limit}). Please upgrade your plan to add more users.`,
              current: currentCount,
              limit
          };
      }
      return { allowed: true };
  }
  ```
- **Observed Behavior**:
  1. `canCreateUser()` immediately queries `LicenseService.getInstance().getCurrentStatus()`.
  2. On initial launch offline, there is no license in SQLite (`prisma.license.findUnique({ where: { id: 'singleton' } })` is `null`), and no cloud connectivity.
  3. In `license.service.ts:196-198`:
     `if (!license) return { isActive: false, tier: 'NONE', expiresAt: null, limits: TIER_LIMITS.NONE }`
  4. Line 29 checks: `if (!status.isActive) return { allowed: false, reason: 'No active subscription.' }`.
  5. The initial setup submission immediately fails with `toast.error('No active subscription.')`.
  6. Even if `status.isActive` were somehow true, `status.limits?.maxUsers` for tier `NONE` is `0`. Line 35 evaluates `currentCount >= limit` (`0 >= 0` -> true), rejecting user creation with `"User limit reached (0/0). Please upgrade your plan to add more users."`.
  7. **Result**: First-launch offline bootstrap is deadlocked. The user cannot create the first administrator account.

#### Observation 11.4: Post-Setup Lockout in `App.tsx:ProtectedRoute`
- **File**: `E:/Bitgard/pos/src/renderer/App.tsx`, lines 43–47
- **Verbatim Code**:
  ```tsx
  // Lockout logic: block access if expired or tier is NONE
  const isLockedOut = status && (!status.isActive || status.tier === 'NONE')
  if (isLockedOut) {
      return <LockoutPage />
  }
  ```
- **Observed Behavior**:
  - Even after creating the initial account, if the machine remains offline and has no license row in SQLite, `LicenseService.getCurrentStatus()` returns `tier: 'NONE', isActive: false`.
  - When `SetupPage.tsx` navigates to `'/'`, `ProtectedRoute` detects `isLockedOut = true` and immediately diverts the user to `<LockoutPage />`, locking them out of the offline POS.
  - `tierConfig.ts:12-33` specifically defines `STARTER` limits as `"Fallback limits used when the app is offline and can't reach the server"` with `maxUsers: 1, maxProducts: 50, maxCustomers: 50`.
  - `LicenseService.getCurrentStatus()` must activate this `STARTER` fallback when active local users exist in the database!

---

## 2. Logic Chain

```
[Observation 10.1: tierConfig.ts specifies STARTER maxCustomers: 50]
        │
        ▼
[Observation 10.2: CustomersPage.tsx hardcodes TierGate(['PRO', 'ENTERPRISE'])]
        │
        ▼
[Logic Step 1: STARTER users are barred from viewing or creating customers despite quota]
        │
        ▼
[Conclusion 10A: CustomersPage TierGate must include 'STARTER': ['STARTER', 'PRO', 'ENTERPRISE']]

[Observation 10.3 & 10.4: CustomersPage and SalesPage both use independent useState]
        │
        ▼
[Logic Step 2: Redux customersSlice exists but is completely uninvoked]
        │
        ▼
[Logic Step 3: Customer mutations in CustomersPage do not update POS SalesPage customer search]
        │
        ▼
[Conclusion 10B: Wire CustomersPage and SalesPage to Redux customersSlice (fetchCustomers & state.customers.items)]

[Observation 11.1 & 11.2: SetupPage calls users.create -> USERS_CREATE controller]
        │
        ▼
[Observation 11.3: TierEnforcementService.canCreateUser checks status.isActive first]
        │
        ▼
[Logic Step 4: Fresh offline DB has 0 users and no license -> status.isActive is false]
        │
        ▼
[Logic Step 5: canCreateUser rejects with 'No active subscription' or limit (0/0) reached]
        │
        ▼
[Conclusion 11A: In canCreateUser(), if currentCount === 0, allow initial bootstrap unconditionally]

[Observation 11.4: App.tsx ProtectedRoute redirects tier 'NONE' or !isActive to LockoutPage]
        │
        ▼
[Logic Step 6: tierConfig.ts defines STARTER as offline fallback (1 user, 50 products, 50 customers)]
        │
        ▼
[Logic Step 7: When !license but local users exist (> 0), LicenseService must fallback to STARTER]
        │
        ▼
[Conclusion 11B: In LicenseService.getCurrentStatus(), provide STARTER fallback when userCount > 0]
```

---

## 3. Caveats

1. **Dev Mode vs Packaged App**: In development mode (`NODE_ENV === 'development' || !app.isPackaged`), `LicenseService.getCurrentStatus()` contains a bypass returning `ENTERPRISE` tier (`license.service.ts:175-187`). The offline bootstrap deadlock in `TierEnforcementService.canCreateUser()` and the lockout in `App.tsx` manifest in production packaged builds, staging environments, tests where `isDev` is false, or whenever license status is evaluated strictly.
2. **Setup Service**: There is no existing standalone `setup.service.ts` file in `src/main/services/`. Setup checking is hosted in `AuthService.checkSetupRequired()`, and user creation flows through `UserService.create()`. Fixing `TierEnforcementService.canCreateUser()` and `LicenseService.getCurrentStatus()` resolves the root cause cleanly without breaking existing IPC channels or interfaces.
3. **Soft-Delete Alignment**: In `AuthService.checkSetupRequired()` and `LicenseService.getCurrentStatus()`, `prisma.user.count({ where: { deletedAt: null } })` is used to maintain compatibility with M2 soft deletes.

---

## 4. Conclusion

Both Features 10 and 11 suffer from gatekeeping and synchronization defects:
1. **Feature 10 Root Cause**: `CustomersPage.tsx` arbitrarily restricts access to `PRO` and `ENTERPRISE` tiers, ignoring the 50-customer allowance granted to `STARTER` in `tierConfig.ts`. Furthermore, both `CustomersPage.tsx` and `SalesPage.tsx` use disconnected `useState` arrays, bypassing the central Redux `customersSlice`.
2. **Feature 11 Root Cause**: `TierEnforcementService.canCreateUser()` requires an active subscription before checking if any users exist. On a fresh installation, this creates a catch-22: an admin account cannot be created because no subscription is active, and a subscription cannot be managed because no user account exists. Additionally, `LicenseService.getCurrentStatus()` lacks an offline bootstrap fallback to `STARTER` tier when local users exist, triggering a secondary lockout in `ProtectedRoute`.

---

## 5. Verification Method & Exact Worker Instructions

### 5.1 Verification Commands
1. **TypeScript Compilation Check**:
   ```powershell
   npx tsc --noEmit
   ```
   *Expected Result*: Must exit with code 0 (clean compilation with 0 errors).
2. **Web Build Validation**:
   ```powershell
   npm run build:web
   ```
   *Expected Result*: Vite builds frontend bundle cleanly without React or Redux type mismatches.

---

### 5.2 Exact Code Diffs for Worker M2

#### Diff 1: `src/renderer/pages/CustomersPage.tsx`
Permit `STARTER` tier in `TierGate`, bind customer state to Redux `customersSlice`, and trigger `fetchCustomers()` on mutations.

```patch
--- a/src/renderer/pages/CustomersPage.tsx
+++ b/src/renderer/pages/CustomersPage.tsx
@@ -14,2 +14,3 @@ import { useAppSelector, useAppDispatch } from '@/renderer/store/hooks'
 import { setPageHeader } from '@/renderer/store/slices/uiSlice'
+import { fetchCustomers } from '@/renderer/store/slices/customersSlice'
 import { toast } from 'react-toastify'
@@ -43,4 +44,4 @@ export function CustomersPage() {
     const dispatch = useAppDispatch()
-    const [customers, setCustomers] = useState<Customer[]>([])
-    const [isLoading, setIsLoading] = useState(true)
+    const customers = useAppSelector((state) => state.customers.items)
+    const isLoading = useAppSelector((state) => state.customers.isLoading)
     const [showModal, setShowModal] = useState(false)
@@ -55,3 +56,3 @@ export function CustomersPage() {
     useEffect(() => {
-        loadCustomers()
-    }, [])
+        dispatch(fetchCustomers())
+    }, [dispatch])
@@ -66,13 +67,2 @@ export function CustomersPage() {
-    const loadCustomers = async () => {
-        setIsLoading(true)
-        try {
-            const result = await window.electronAPI.customers.getAll()
-            if (result.success) {
-                setCustomers(result.data || [])
-            }
-        } catch (error) {
-            console.error('Failed to load customers:', error)
-        } finally {
-            setIsLoading(false)
-        }
-    }
+    const loadCustomers = () => {
+        dispatch(fetchCustomers())
+    }
@@ -118,3 +108,3 @@ export function CustomersPage() {
                 toast.success(`Customer ${customer.isActive ? 'deactivated' : 'activated'}`)
-                loadCustomers()
+                dispatch(fetchCustomers())
             } else {
@@ -164,3 +154,3 @@ export function CustomersPage() {
                 setShowModal(false)
-                loadCustomers()
+                dispatch(fetchCustomers())
             } else {
@@ -186,3 +176,3 @@ export function CustomersPage() {
                 setDeletingCustomer(null)
-                loadCustomers()
+                dispatch(fetchCustomers())
             } else {
@@ -280,1 +270,1 @@ export function CustomersPage() {
-        <TierGate requiredTier={['PRO', 'ENTERPRISE']} featureName="Customer Management">
+        <TierGate requiredTier={['STARTER', 'PRO', 'ENTERPRISE']} featureName="Customer Management">
```

---

#### Diff 2: `src/renderer/pages/SalesPage.tsx`
Synchronize POS customer search with Redux `customersSlice`.

```patch
--- a/src/renderer/pages/SalesPage.tsx
+++ b/src/renderer/pages/SalesPage.tsx
@@ -28,2 +28,3 @@ import { fetchProducts } from '@/renderer/store/slices/productsSlice'
+import { fetchCustomers } from '@/renderer/store/slices/customersSlice'
 import { setPageHeader } from '@/renderer/store/slices/uiSlice'
@@ -53,4 +54,4 @@ export function SalesPage() {
     const { items: products, isLoading: productsLoading } = useAppSelector((state) => state.products)
+    const customers = useAppSelector((state) => state.customers.items)
     const cart = useAppSelector((state) => state.cart)
     const { currency, currencySymbol, autoPrintReceipt, taxRate, businessName, businessAddress, businessPhone } = useAppSelector((state) => state.settings)
-    const [customers, setCustomers] = useState<Customer[]>([])
@@ -146,3 +147,3 @@ export function SalesPage() {
         dispatch(fetchProducts())
-        loadCustomers()
+        dispatch(fetchCustomers())
     }, [dispatch])
@@ -182,10 +183,0 @@ export function SalesPage() {
-    const loadCustomers = async () => {
-        try {
-            const result = await window.electronAPI.customers.getAll()
-            if (result.success) {
-                setCustomers(result.data || [])
-            }
-        } catch (error) {
-            console.error('Failed to load customers:', error)
-        }
-    }
```

---

#### Diff 3: `src/renderer/store/slices/customersSlice.ts`
Ensure null safety on fetch fulfilled payload:

```patch
--- a/src/renderer/store/slices/customersSlice.ts
+++ b/src/renderer/store/slices/customersSlice.ts
@@ -27,1 +27,1 @@ export const fetchCustomers = createAsyncThunk(
-            return response.data!
+            return response.data || []
```

---

#### Diff 4: `src/main/services/tierEnforcement.service.ts`
Allow initial administrator account creation during first-launch bootstrap when user count is 0.

```patch
--- a/src/main/services/tierEnforcement.service.ts
+++ b/src/main/services/tierEnforcement.service.ts
@@ -27,7 +27,14 @@ export class TierEnforcementService {
     public static async canCreateUser(): Promise<{ allowed: boolean; reason?: string; current?: number; limit?: number }> {
+        const prisma = getPrismaClient();
+        const currentCount = await prisma.user.count({ where: { deletedAt: null } });
+
+        // Allow initial administrator setup during first-launch bootstrap
+        if (currentCount === 0) {
+            return { allowed: true, current: 0, limit: 1 };
+        }
+
         const status = await LicenseService.getInstance().getCurrentStatus();
         if (!status.isActive) return { allowed: false, reason: 'No active subscription.' };
         
         const limit = status.limits?.maxUsers ?? 0;
-        const prisma = getPrismaClient();
-        const currentCount = await prisma.user.count({ where: { deletedAt: null } });
```

---

#### Diff 5: `src/main/services/license.service.ts`
Provide offline `STARTER` tier fallback when active local users exist in the database.

```patch
--- a/src/main/services/license.service.ts
+++ b/src/main/services/license.service.ts
@@ -196,3 +196,15 @@ export class LicenseService {
             if (!license) {
+                // Offline fallback: If an admin user exists in local DB, grant STARTER tier access
+                const userCount = await prisma.user.count({ where: { deletedAt: null } })
+                if (userCount > 0) {
+                    return {
+                        isActive: true,
+                        tier: 'STARTER',
+                        cycle: null,
+                        expiresAt: null,
+                        email: null,
+                        limits: TIER_LIMITS.STARTER,
+                        serverTime: new Date().toISOString()
+                    }
+                }
                 return { isActive: false, tier: 'NONE', expiresAt: null, limits: TIER_LIMITS.NONE }
             }
```

---

#### Diff 6: `src/main/services/auth.service.ts`
Include soft-delete filter `{ where: { deletedAt: null } }` in `checkSetupRequired`:

```patch
--- a/src/main/services/auth.service.ts
+++ b/src/main/services/auth.service.ts
@@ -97,1 +97,1 @@ export class AuthService {
-            const userCount = await prisma.user.count()
+            const userCount = await prisma.user.count({ where: { deletedAt: null } })
```

---

#### Diff 7: `src/renderer/pages/SetupPage.tsx`
Refresh Redux license status after initial login before navigating to dashboard:

```patch
--- a/src/renderer/pages/SetupPage.tsx
+++ b/src/renderer/pages/SetupPage.tsx
@@ -13,2 +13,3 @@ import { useAppDispatch } from '@/renderer/store/hooks'
 import { login } from '@/renderer/store/slices/authSlice'
+import { fetchLicenseStatus } from '@/renderer/store/slices/licenseSlice'
@@ -41,2 +42,3 @@ export function SetupPage() {
                 if (login.fulfilled.match(loginResult)) {
+                    await dispatch(fetchLicenseStatus())
                     navigate('/')
```
