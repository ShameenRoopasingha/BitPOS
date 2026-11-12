// Products Slice with real-time updates
import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit'
import type { Product } from '../../../shared/types'

interface ProductsState {
    items: Product[]
    isLoading: boolean
    error: string | null
    lastUpdated: number | null
}

const initialState: ProductsState = {
    items: [],
    isLoading: false,
    error: null,
    lastUpdated: null,
}

export const fetchProducts = createAsyncThunk(
    'products/fetchAll',
    async (_, { rejectWithValue }) => {
        try {
            const response = await window.electronAPI.products.getAll()
            if (!response.success) {
                return rejectWithValue(response.error || 'Failed to fetch products')
            }
            return response.data!
        } catch (error) {
            return rejectWithValue('Failed to fetch products')
        }
    }
)

export const searchProducts = createAsyncThunk(
    'products/search',
    async (query: string, { rejectWithValue }) => {
        try {
            const response = await window.electronAPI.products.search(query)
            if (!response.success) {
                return rejectWithValue(response.error || 'Search failed')
            }
            return response.data!
        } catch (error) {
            return rejectWithValue('Search failed')
        }
    }
)

const productsSlice = createSlice({
    name: 'products',
    initialState,
    reducers: {
        // Real-time update handlers
        productAdded: (state, action: PayloadAction<Product>) => {
            state.items.push(action.payload)
            state.lastUpdated = Date.now()
        },
        productUpdated: (state, action: PayloadAction<Product>) => {
            const index = state.items.findIndex((p) => p.id === action.payload.id)
            if (index !== -1) {
                state.items[index] = action.payload
            }
            state.lastUpdated = Date.now()
        },
        productRemoved: (state, action: PayloadAction<string>) => {
            state.items = state.items.filter((p) => p.id !== action.payload)
            state.lastUpdated = Date.now()
        },
        setProducts: (state, action: PayloadAction<Product[]>) => {
            state.items = action.payload
            state.lastUpdated = Date.now()
        },
    },
    extraReducers: (builder) => {
        builder
            .addCase(fetchProducts.pending, (state) => {
                state.isLoading = true
                state.error = null
            })
            .addCase(fetchProducts.fulfilled, (state, action) => {
                state.isLoading = false
                state.items = action.payload
                state.lastUpdated = Date.now()
            })
            .addCase(fetchProducts.rejected, (state, action) => {
                state.isLoading = false
                state.error = action.payload as string
            })
            .addCase(searchProducts.pending, (state) => {
                state.isLoading = true
            })
            .addCase(searchProducts.fulfilled, (state, action) => {
                state.isLoading = false
                state.items = action.payload
            })
            .addCase(searchProducts.rejected, (state, action) => {
                state.isLoading = false
                state.error = action.payload as string
            })
    },
})

export const { productAdded, productUpdated, productRemoved, setProducts } = productsSlice.actions
export default productsSlice.reducer
