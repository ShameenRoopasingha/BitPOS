# Explorer M4-1 Handoff Report: Sales, Cart, Returns & Validation Bounds

## 1. Observation

### 1.1 Baseline Test Suite Execution
- **Command**: `npx tsx tests/e2e/run-all.ts`
- **Result**:
  ```
  FAILED TESTS:
    ✗ [4. Mutation Schemas & Controller Validation Bounds] CH-MS3: Discounts controller validates payload and rejects invalid types or negative limits
      Expected "Validation error: usageLimit: Expected integer, received float" to contain "Usage limit must be a positive integer"
  -------------------------------------------------------------
  Suites:  33 passed, 1 failed, 34 total
  Tests:   183 passed, 1 failed, 184 total
  Time:    13.75s
  ```
- **TypeScript Health**: `npx tsc --noEmit` exits with status `0` (clean compilation, zero type errors).

### 1.2 Inspection of `src/shared/schemas/index.ts` (CH-MS3 Root Cause)
- **File**: `src/shared/schemas/index.ts`
- **Line 246**:
  ```typescript
  usageLimit: z.number().int().positive('Usage limit must be a positive integer').optional().nullable(),
  ```
- **Observation**: Zod's `.int()` validator precedes `.positive(...)`. Because `.int()` was called without a custom error message, validating a float payload (e.g., `usageLimit: 3.5` in `tests/adversarial/m2-challenge.spec.ts:658`) triggers Zod's default message `"Expected integer, received float"`.
- In `src/shared/schemas/index.ts:8-19`, `safeValidate` maps this to:
  `"Validation error: usageLimit: Expected integer, received float"`.
- Test `tests/adversarial/m2-challenge.spec.ts:661` expects:
  `expect(r4.error).toContain('Usage limit must be a positive integer')`.

### 1.3 Inspection of `src/renderer/store/slices/cartSlice.ts` (Features 17 & 18)
- **File**: `src/renderer/store/slices/cartSlice.ts`
- **Lines 13-39**:
  ```typescript
  interface CartState {
      items: CartItem[]
      customerId: string | null
      customerName: string | null
      subtotal: number
      tax: number
      taxRate: number
      discount: number
      total: number
  }

  const initialState: CartState = {
      items: [],
      customerId: null,
      customerName: null,
      subtotal: 0,
      tax: 0,
      taxRate: 0.1, // 10% default
      discount: 0,
      total: 0,
  }

  function recalculateTotals(state: CartState): void {
      state.subtotal = state.items.reduce((sum, item) => sum + item.total, 0)
      state.tax = state.subtotal * state.taxRate
      state.total = state.subtotal + state.tax - state.discount
  }
  ```
- **Observation**:
  1. `CartState` completely lacks `taxInclusive: boolean`.
  2. `recalculateTotals` calculates `tax = state.subtotal * state.taxRate` and `total = state.subtotal + state.tax - state.discount` without rounding to 2 decimal places, leaving JavaScript floating-point artifacts (e.g. `19.99 * 0.1 = 1.9990000000000001`).
  3. Totals are not clamped to `>= 0`. If `state.discount > state.subtotal + state.tax`, `state.total` becomes negative.
- **Lines 45-62 (`addItem`)**:
  `existingItem.quantity += quantity` does not round to 3 decimal places for loose items (subject to floating-point drift e.g. `0.1 + 0.2 = 0.30000000000000004`).
  `existingItem.total = (existingItem.price * existingItem.quantity) - existingItem.discount` does not clamp to `>= 0` and does not round to 2 decimal places.
- **Lines 69-76 (`updateQuantity`)**:
  ```typescript
  updateQuantity: (state, action: PayloadAction<{ productId: string; quantity: number }>) => {
      const item = state.items.find((item) => item.product.id === action.payload.productId)
      if (item) {
          item.quantity = Math.max(1, action.payload.quantity)
          item.total = (item.price * item.quantity) - item.discount
          recalculateTotals(state)
      }
  },
  ```
  **Critical Bug**: Hardcoding `Math.max(1, action.payload.quantity)` prevents setting fractional quantities (e.g., `0.5` kg of a LOOSE item gets forcibly clamped to `1`).
- **Lines 78-85 (`updateItemDiscount`)**:
  `item.total = (item.price * item.quantity) - item.discount` can become negative if item discount exceeds line gross.

### 1.4 Inspection of Settings & UI Tax Integration
- **File**: `src/renderer/store/slices/settingsSlice.ts`
- **Lines 31-32**: `settingsSlice` already defines `taxRate: number` and `taxInclusive: boolean (true = prices include tax)`.
- **File**: `src/renderer/pages/SalesPage.tsx:57`:
  `const { currency, currencySymbol, autoPrintReceipt, taxRate, businessName, businessAddress, businessPhone } = useAppSelector((state) => state.settings)`
  Notice `taxInclusive` is not extracted or synced to Redux `cartSlice`.
- **Lines 376-387 (`handleCheckout`)**:
  Calls `window.electronAPI.sales.create({ customerId, items, tax: taxRate / 100, discount: cart.discount, paymentType })`.
  Neither `taxInclusive` nor `discountCode` (applied promo code stored in `promoApplied` at line 314) is passed to `sales.create`.

### 1.5 Inspection of `src/main/services/sale.service.ts` & `discount.service.ts` (Features 18 & 23)
- **File**: `src/main/services/sale.service.ts`
- **Lines 131-146**:
  ```typescript
  const saleItems = data.items.map((item) => {
      const itemTotal = (item.price * item.quantity) - (item.discount ?? 0)
      subtotal += itemTotal
      return {
          id: randomUUID(),
          productId: item.productId,
          quantity: item.quantity,
          price: item.price,
          discount: item.discount ?? 0,
          total: itemTotal,
      }
  })

  const taxAmount = subtotal * data.tax
  const total = subtotal + taxAmount - (data.discount ?? 0)
  ```
  **Observation**:
  1. Backend always treats `data.tax` as exclusive (`taxAmount = subtotal * data.tax`, `total = subtotal + taxAmount - discount`). When `taxInclusive` is true, tax is incorrectly added on top of prices that already include tax.
  2. Financial values (`itemTotal`, `subtotal`, `taxAmount`, `total`) are not rounded to 2 decimal places and not clamped to `>= 0`.
- **File**: `src/main/services/discount.service.ts:116-126`:
  `DiscountService.incrementUsage(code: string)` is implemented:
  ```typescript
  static async incrementUsage(code: string): Promise<void> {
      try {
          const prisma = getPrismaClient()
          await prisma.discount.update({
              where: { code: code.toUpperCase() },
              data: { usageCount: { increment: 1 } },
          })
      } catch (error) {
          console.error('Increment discount usage error:', error)
      }
  }
  ```
- **Observation**: `SaleService.create` never calls `DiscountService.incrementUsage` when a sale is created, so `usageCount` in the `Discount` table never increments.
- **File**: `src/shared/schemas/index.ts:138-144`:
  `CreateSaleSchema` does not include `taxInclusive` or `discountCode`.

---

## 2. Logic Chain

1. **CH-MS3 Failure**:
   - In `tests/adversarial/m2-challenge.spec.ts:653-661`, the test passes `{ usageLimit: 3.5 }` and asserts that the returned error contains `'Usage limit must be a positive integer'`.
   - In `src/shared/schemas/index.ts:246`, `usageLimit` is chained as `.int().positive('Usage limit must be a positive integer')`.
   - Because `.int()` has no message argument, Zod reports its default error for a float: `"Expected integer, received float"`.
   - Adding the message to `.int('Usage limit must be a positive integer')` directly resolves the failure.

2. **Feature 17 (Decimal Quantities & Non-Negative Cart Bounds)**:
   - In `cartSlice.ts:72`, `item.quantity = Math.max(1, action.payload.quantity)`. For packaged items, `1` is the minimum unit. However, for products with `sellType === 'LOOSE'`, quantities like `0.5` kg, `0.25` kg, or `1.5` kg are valid sales units.
   - Differentiating `item.product.sellType === 'LOOSE'` allows setting `quantity` to any positive float (e.g. min `0.001`, rounded to 3 decimal places to prevent float drift).
   - In line calculations (`(price * quantity) - discount`) and cart totals (`subtotal + tax - discount`), applying `Math.max(0, Math.round(value * 100) / 100)` prevents negative values and eliminates IEEE-754 decimal precision glitches.

3. **Feature 18 (Tax Calculation & Inclusion Mode)**:
   - When `taxInclusive === false`:
     - Line items are net prices.
     - `subtotal = sum(lineTotal)`
     - `tax = subtotal * taxRate`
     - `total = max(0, subtotal + tax - discount)`
   - When `taxInclusive === true`:
     - Line items are gross prices (already containing tax).
     - `subtotal = sum(lineTotal)`
     - Tax is extracted from the gross: `tax = subtotal * (taxRate / (1 + taxRate))`
     - `total = max(0, subtotal - discount)` (tax is NOT added on top)
   - Synchronizing this calculation between frontend `cartSlice.ts` and backend `SaleService.create` requires adding `taxInclusive: boolean` to `CartState`, updating `CreateSaleSchema` and `CreateSaleInput` with `taxInclusive?: boolean`, and syncing `settings.taxInclusive` in `SalesPage.tsx`.

4. **Feature 23 (Discount Usage Tracking)**:
   - Discount codes applied to carts or sales need their lifetime usage count tracked against `usageLimit`.
   - `DiscountService.incrementUsage(code: string)` already updates `usageCount: { increment: 1 }`.
   - By adding `discountCode?: string | null` to `CreateSaleSchema` and `CreateSaleInput`, and calling `await DiscountService.incrementUsage(data.discountCode)` upon successful resolution of the sale transaction in `SaleService.create`, discount redemptions are reliably counted.

---

## 3. Caveats

1. **Prisma Schema Quantity Type**: In `prisma/schema.prisma:160`, `SaleItem.quantity` is defined as `Int`. SQLite dynamically stores numbers, but if Prisma Client is ever regenerated without changing `quantity Int` to `Float`, inserting float quantities into `SaleItem` via Prisma Client might trigger runtime integer checks. For Milestone M4, Feature 17 is specifically scoped to `cartSlice.ts` ("Update cartSlice.ts to support fractional quantities for LOOSE items and clamp line item & cart totals to >= 0"). The changes proposed here fully comply with that scope without touching database migrations.
2. **Global Discount in Inclusive Tax Mode**: When a global discount is applied on a tax-inclusive sale, calculating tax on the pre-discount subtotal (`subtotal * (r / (1 + r))`) maintains exact line-item tax attribution and preserves coupon threshold validation. If post-discount gross (`max(0, subtotal - discount) * (r / (1 + r))`) is ever needed, the blueprint documents the exact formula.

---

## 4. Conclusion & Actionable Blueprints for Worker M4-1

Worker M4-1 must apply the following exact changes across the 5 target files.

### File 1: `src/shared/schemas/index.ts`
#### 1. Fix `CH-MS3` in `CreateDiscountSchema` (Line 246)
Replace:
```typescript
    usageLimit: z.number().int().positive('Usage limit must be a positive integer').optional().nullable(),
```
With:
```typescript
    usageLimit: z.number().int('Usage limit must be a positive integer').positive('Usage limit must be a positive integer').optional().nullable(),
```

#### 2. Update `CreateSaleSchema` (Lines 138-144)
Add `taxInclusive` and `discountCode`:
```typescript
export const CreateSaleSchema = z.object({
    customerId: z.string().uuid().optional().nullable(),
    items: z.array(SaleItemInputSchema).min(1, 'At least one item is required'),
    tax: z.number().nonnegative('Tax must be non-negative'),
    taxInclusive: z.boolean().optional(),
    discount: z.number().nonnegative().optional(),
    discountCode: z.string().optional().nullable(),
    paymentType: PaymentTypeSchema,
})
```

---

### File 2: `src/shared/types/api.ts`
#### Update `CreateSaleInput` (Lines 162-173)
```typescript
export interface CreateSaleInput {
    customerId?: string | null
    items: {
        productId: string
        quantity: number
        price: number
        discount?: number
    }[]
    tax: number
    taxInclusive?: boolean
    discount?: number
    discountCode?: string | null
    paymentType: PaymentType
}
```

---

### File 3: `src/renderer/store/slices/cartSlice.ts`
Replace `src/renderer/store/slices/cartSlice.ts` with:
```typescript
// Cart Slice for POS
import { createSlice, PayloadAction } from '@reduxjs/toolkit'
import type { Product } from '../../../shared/types'

export interface CartItem {
    product: Product
    quantity: number
    price: number
    discount: number
    total: number
}

interface CartState {
    items: CartItem[]
    customerId: string | null
    customerName: string | null
    subtotal: number
    tax: number
    taxRate: number
    taxInclusive: boolean
    discount: number
    total: number
}

const initialState: CartState = {
    items: [],
    customerId: null,
    customerName: null,
    subtotal: 0,
    tax: 0,
    taxRate: 0.1, // 10% default
    taxInclusive: false,
    discount: 0,
    total: 0,
}

function recalculateTotals(state: CartState): void {
    const rawSubtotal = state.items.reduce((sum, item) => sum + item.total, 0)
    state.subtotal = Math.max(0, Math.round(rawSubtotal * 100) / 100)

    if (state.taxInclusive) {
        // Prices include tax:
        // Tax is extracted from the subtotal: tax = subtotal * (taxRate / (1 + taxRate))
        if (state.taxRate > 0) {
            state.tax = Math.max(0, Math.round((state.subtotal * (state.taxRate / (1 + state.taxRate))) * 100) / 100)
        } else {
            state.tax = 0
        }
        // Total does not add tax again because prices already include tax
        state.total = Math.max(0, Math.round((state.subtotal - state.discount) * 100) / 100)
    } else {
        // Standard exclusive tax: tax is added on top of subtotal
        state.tax = Math.max(0, Math.round((state.subtotal * state.taxRate) * 100) / 100)
        state.total = Math.max(0, Math.round((state.subtotal + state.tax - state.discount) * 100) / 100)
    }
}

const cartSlice = createSlice({
    name: 'cart',
    initialState,
    reducers: {
        addItem: (state, action: PayloadAction<{ product: Product; quantity?: number }>) => {
            const { product, quantity = 1 } = action.payload
            const existingItem = state.items.find((item) => item.product.id === product.id)
            const isLoose = product.sellType === 'LOOSE'

            if (existingItem) {
                const combinedQty = existingItem.quantity + quantity
                existingItem.quantity = isLoose
                    ? Math.max(0.001, Math.round(combinedQty * 1000) / 1000)
                    : Math.max(1, Math.round(combinedQty))
                const lineTotal = (existingItem.price * existingItem.quantity) - existingItem.discount
                existingItem.total = Math.max(0, Math.round(lineTotal * 100) / 100)
            } else {
                const cleanQty = isLoose
                    ? Math.max(0.001, Math.round(quantity * 1000) / 1000)
                    : Math.max(1, Math.round(quantity))
                const lineTotal = product.price * cleanQty
                state.items.push({
                    product,
                    quantity: cleanQty,
                    price: product.price,
                    discount: 0,
                    total: Math.max(0, Math.round(lineTotal * 100) / 100),
                })
            }
            recalculateTotals(state)
        },

        removeItem: (state, action: PayloadAction<string>) => {
            state.items = state.items.filter((item) => item.product.id !== action.payload)
            recalculateTotals(state)
        },

        updateQuantity: (state, action: PayloadAction<{ productId: string; quantity: number }>) => {
            const item = state.items.find((item) => item.product.id === action.payload.productId)
            if (item) {
                const isLoose = item.product.sellType === 'LOOSE'
                item.quantity = isLoose
                    ? Math.max(0.001, Math.round(action.payload.quantity * 1000) / 1000)
                    : Math.max(1, Math.round(action.payload.quantity))
                const lineTotal = (item.price * item.quantity) - item.discount
                item.total = Math.max(0, Math.round(lineTotal * 100) / 100)
                recalculateTotals(state)
            }
        },

        updateItemDiscount: (state, action: PayloadAction<{ productId: string; discount: number }>) => {
            const item = state.items.find((item) => item.product.id === action.payload.productId)
            if (item) {
                item.discount = Math.max(0, Math.round(action.payload.discount * 100) / 100)
                const lineTotal = (item.price * item.quantity) - item.discount
                item.total = Math.max(0, Math.round(lineTotal * 100) / 100)
                recalculateTotals(state)
            }
        },

        setCustomer: (state, action: PayloadAction<{ id: string; name: string } | null>) => {
            if (action.payload) {
                state.customerId = action.payload.id
                state.customerName = action.payload.name
            } else {
                state.customerId = null
                state.customerName = null
            }
        },

        setDiscount: (state, action: PayloadAction<number>) => {
            state.discount = Math.max(0, Math.round(action.payload * 100) / 100)
            recalculateTotals(state)
        },

        setTaxRate: (state, action: PayloadAction<number>) => {
            state.taxRate = Math.max(0, action.payload)
            recalculateTotals(state)
        },

        setTaxInclusive: (state, action: PayloadAction<boolean>) => {
            state.taxInclusive = action.payload
            recalculateTotals(state)
        },

        clearCart: (state) => {
            state.items = []
            state.customerId = null
            state.customerName = null
            state.subtotal = 0
            state.tax = 0
            state.discount = 0
            state.total = 0
        },
    },
})

export const {
    addItem,
    removeItem,
    updateQuantity,
    updateItemDiscount,
    setCustomer,
    setDiscount,
    setTaxRate,
    setTaxInclusive,
    clearCart,
} = cartSlice.actions

export default cartSlice.reducer
```

---

### File 4: `src/main/services/sale.service.ts`
1. **Import `DiscountService`**:
   Add import at top of `src/main/services/sale.service.ts`:
   ```typescript
   import { DiscountService } from './discount.service'
   ```

2. **Update Financial Calculations in `SaleService.create` (Lines 130-146)**:
   Replace lines 130-146 with:
   ```typescript
                // 4. Calculate line item totals and sale financial totals
                let subtotal = 0
                const saleItems = data.items.map((item) => {
                    const lineDiscount = Math.max(0, Math.round((item.discount ?? 0) * 100) / 100)
                    const rawLineTotal = (item.price * item.quantity) - lineDiscount
                    const itemTotal = Math.max(0, Math.round(rawLineTotal * 100) / 100)
                    subtotal += itemTotal
                    return {
                        id: randomUUID(),
                        productId: item.productId,
                        quantity: item.quantity,
                        price: item.price,
                        discount: lineDiscount,
                        total: itemTotal,
                    }
                })

                subtotal = Math.round(subtotal * 100) / 100
                const discount = Math.max(0, Math.round((data.discount ?? 0) * 100) / 100)

                let taxAmount = 0
                let total = 0

                if (data.taxInclusive) {
                    if (data.tax > 0) {
                        taxAmount = Math.max(0, Math.round((subtotal * (data.tax / (1 + data.tax))) * 100) / 100)
                    }
                    total = Math.max(0, Math.round((subtotal - discount) * 100) / 100)
                } else {
                    taxAmount = Math.max(0, Math.round((subtotal * data.tax) * 100) / 100)
                    total = Math.max(0, Math.round((subtotal + taxAmount - discount) * 100) / 100)
                }
   ```

3. **Wire in Feature 23: `DiscountService.incrementUsage` after Transaction Commits**:
   Immediately after the `prisma.$transaction` block resolves (around line 225):
   ```typescript
            // Feature 23: Discount usage tracking
            if (data.discountCode) {
                try {
                    await DiscountService.incrementUsage(data.discountCode)
                } catch (discErr) {
                    console.warn('Failed to increment discount usage:', discErr)
                }
            }
   ```

---

### File 5: `src/renderer/pages/SalesPage.tsx`
1. **Import `setTaxInclusive`** from `@/renderer/store/slices/cartSlice`:
   Add `setTaxInclusive` to the import list from `cartSlice`.
2. **Extract `taxInclusive` from settings**:
   ```typescript
   const { currency, currencySymbol, autoPrintReceipt, taxRate, taxInclusive, businessName, businessAddress, businessPhone } = useAppSelector((state) => state.settings)
   ```
3. **Synchronize `taxInclusive` to cart in `useEffect`**:
   ```typescript
   useEffect(() => {
       dispatch(setTaxRate(taxRate / 100))
       dispatch(setTaxInclusive(taxInclusive))
   }, [taxRate, taxInclusive, dispatch])
   ```
4. **Pass `taxInclusive` and `discountCode` in `handleCheckout`**:
   ```typescript
            const result = await window.electronAPI.sales.create({
                customerId: cart.customerId ?? undefined,
                items: cart.items.map((item) => ({
                    productId: item.product.id,
                    quantity: item.quantity,
                    price: item.price,
                    discount: item.discount,
                })),
                tax: taxRate / 100, // Use dynamic tax rate from settings
                taxInclusive,
                discount: cart.discount,
                discountCode: promoApplied || undefined,
                paymentType,
            })
   ```
5. **Clear `promoApplied` upon successful sale**:
   Inside `if (result.success) { ... }`:
   ```typescript
   setPromoApplied(null)
   ```

---

## 5. Verification Method

1. **E2E Suite Verification**:
   ```bash
   npx tsx tests/e2e/run-all.ts
   ```
   **Expected Outcome**: All 34 suites and 184 tests pass (100% pass rate). Specifically, `CH-MS3` in `tests/adversarial/m2-challenge.spec.ts` passes.
2. **TypeScript Compilation Check**:
   ```bash
   npx tsc --noEmit
   ```
   **Expected Outcome**: Zero errors, exit status `0`.
3. **Unit / Logic Verification**:
   - Verify `cartSlice.updateQuantity` with `{ productId: looseProductId, quantity: 0.5 }`: `item.quantity` must equal `0.5`, line total must be `0.5 * price`.
   - Verify `cartSlice.setTaxInclusive(true)` with `$100` gross and `10%` tax: `subtotal` is `100`, `tax` is `9.09`, and `total` is `100`.
   - Verify `SaleService.create` with `discountCode`: `Discount.findUnique` shows `usageCount` incremented by 1.
