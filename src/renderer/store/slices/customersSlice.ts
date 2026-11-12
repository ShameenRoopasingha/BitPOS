// Customers Slice with real-time updates
import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit'
import type { Customer } from '../../../shared/types'

interface CustomersState {
    items: Customer[]
    isLoading: boolean
    error: string | null
    lastUpdated: number | null
}

const initialState: CustomersState = {
    items: [],
    isLoading: false,
    error: null,
    lastUpdated: null,
}

export const fetchCustomers = createAsyncThunk(
    'customers/fetchAll',
    async (_, { rejectWithValue }) => {
        try {
            const response = await window.electronAPI.customers.getAll()
            if (!response.success) {
                return rejectWithValue(response.error || 'Failed to fetch customers')
            }
            return response.data!
        } catch (error) {
            return rejectWithValue('Failed to fetch customers')
        }
    }
)

export const searchCustomers = createAsyncThunk(
    'customers/search',
    async (query: string, { rejectWithValue }) => {
        try {
            const response = await window.electronAPI.customers.search(query)
            if (!response.success) {
                return rejectWithValue(response.error || 'Search failed')
            }
            return response.data!
        } catch (error) {
            return rejectWithValue('Search failed')
        }
    }
)

const customersSlice = createSlice({
    name: 'customers',
    initialState,
    reducers: {
        // Real-time update handlers
        customerAdded: (state, action: PayloadAction<Customer>) => {
            state.items.push(action.payload)
            state.lastUpdated = Date.now()
        },
        customerUpdated: (state, action: PayloadAction<Customer>) => {
            const index = state.items.findIndex((c) => c.id === action.payload.id)
            if (index !== -1) {
                state.items[index] = action.payload
            }
            state.lastUpdated = Date.now()
        },
        customerRemoved: (state, action: PayloadAction<string>) => {
            state.items = state.items.filter((c) => c.id !== action.payload)
            state.lastUpdated = Date.now()
        },
        setCustomers: (state, action: PayloadAction<Customer[]>) => {
            state.items = action.payload
            state.lastUpdated = Date.now()
        },
    },
    extraReducers: (builder) => {
        builder
            .addCase(fetchCustomers.pending, (state) => {
                state.isLoading = true
                state.error = null
            })
            .addCase(fetchCustomers.fulfilled, (state, action) => {
                state.isLoading = false
                state.items = action.payload
                state.lastUpdated = Date.now()
            })
            .addCase(fetchCustomers.rejected, (state, action) => {
                state.isLoading = false
                state.error = action.payload as string
            })
            .addCase(searchCustomers.pending, (state) => {
                state.isLoading = true
            })
            .addCase(searchCustomers.fulfilled, (state, action) => {
                state.isLoading = false
                state.items = action.payload
            })
            .addCase(searchCustomers.rejected, (state, action) => {
                state.isLoading = false
                state.error = action.payload as string
            })
    },
})

export const { customerAdded, customerUpdated, customerRemoved, setCustomers } = customersSlice.actions
export default customersSlice.reducer