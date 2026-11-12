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
    const taxableAmount = Math.max(0, Number(rawSubtotal.toFixed(2)))
    state.subtotal = taxableAmount
    const discountAmount = state.discount

    if (state.taxInclusive) {
        state.tax = state.taxRate > 0
            ? Math.max(0, Number((taxableAmount * (state.taxRate / (1 + state.taxRate))).toFixed(2)))
            : 0
        state.total = Math.max(0, Number((taxableAmount - discountAmount).toFixed(2)))
    } else {
        state.tax = Math.max(0, Number((taxableAmount * state.taxRate).toFixed(2)))
        state.total = Math.max(0, Number((taxableAmount + state.tax - discountAmount).toFixed(2)))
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
                    ? Math.max(0.001, Number(combinedQty.toFixed(3)))
                    : Math.max(1, Math.round(combinedQty))
                const lineTotal = (existingItem.price * existingItem.quantity) - existingItem.discount
                existingItem.total = Math.max(0, Number(lineTotal.toFixed(2)))
            } else {
                const cleanQty = isLoose
                    ? Math.max(0.001, Number(quantity.toFixed(3)))
                    : Math.max(1, Math.round(quantity))
                const lineTotal = product.price * cleanQty
                state.items.push({
                    product,
                    quantity: cleanQty,
                    price: product.price,
                    discount: 0,
                    total: Math.max(0, Number(lineTotal.toFixed(2))),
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
                    ? Math.max(0.001, Number(action.payload.quantity.toFixed(3)))
                    : Math.max(1, Math.round(action.payload.quantity))
                const lineTotal = (item.price * item.quantity) - item.discount
                item.total = Math.max(0, Number(lineTotal.toFixed(2)))
                recalculateTotals(state)
            }
        },

        updateItemDiscount: (state, action: PayloadAction<{ productId: string; discount: number }>) => {
            const item = state.items.find((item) => item.product.id === action.payload.productId)
            if (item) {
                item.discount = Math.max(0, Number(action.payload.discount.toFixed(2)))
                const lineTotal = (item.price * item.quantity) - item.discount
                item.total = Math.max(0, Number(lineTotal.toFixed(2)))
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
            state.discount = Math.max(0, Number(action.payload.toFixed(2)))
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
