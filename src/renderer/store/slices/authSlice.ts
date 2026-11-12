// Auth Slice
import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit'
import type { User, Role } from '../../../shared/types'

// ========================================
// DEMO MODE: Set to false to require login
// ========================================
const DEMO_MODE = false

const DEMO_USER: User = {
    id: 'demo-user',
    email: 'demo@pos.local',
    name: 'Demo User',
    role: 'SHOP_OWNER' as Role,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
}

interface AuthState {
    user: User | null
    token: string | null
    isAuthenticated: boolean
    isLoading: boolean
    error: string | null
}

const initialState: AuthState = DEMO_MODE ? {
    user: DEMO_USER,
    token: 'demo-token',
    isAuthenticated: true,
    isLoading: false,
    error: null,
} : {
    user: null,
    token: localStorage.getItem('token'),
    isAuthenticated: false,
    isLoading: true,
    error: null,
}

export const login = createAsyncThunk(
    'auth/login',
    async ({ email, password }: { email: string; password: string }, { rejectWithValue }) => {
        try {
            const response = await window.electronAPI.auth.login(email, password)
            if (!response.success) {
                return rejectWithValue(response.error || 'Login failed')
            }
            localStorage.setItem('token', response.token!)
            return { user: response.user!, token: response.token! }
        } catch (error) {
            return rejectWithValue('Login failed')
        }
    }
)

export const logout = createAsyncThunk('auth/logout', async () => {
    await window.electronAPI.auth.logout()
    localStorage.removeItem('token')
})

export const verifyToken = createAsyncThunk(
    'auth/verifyToken',
    async (_, { rejectWithValue }) => {
        const token = localStorage.getItem('token')
        if (!token) {
            return rejectWithValue('No token found')
        }
        try {
            const response = await window.electronAPI.auth.verify(token)
            if (!response.success) {
                localStorage.removeItem('token')
                return rejectWithValue(response.error || 'Token invalid')
            }
            return { user: response.user!, token }
        } catch (error) {
            localStorage.removeItem('token')
            return rejectWithValue('Token verification failed')
        }
    }
)

const authSlice = createSlice({
    name: 'auth',
    initialState,
    reducers: {
        clearError: (state) => {
            state.error = null
        },
    },
    extraReducers: (builder) => {
        builder
            // Login
            .addCase(login.pending, (state) => {
                state.isLoading = true
                state.error = null
            })
            .addCase(login.fulfilled, (state, action) => {
                state.isLoading = false
                state.isAuthenticated = true
                state.user = action.payload.user
                state.token = action.payload.token
            })
            .addCase(login.rejected, (state, action) => {
                state.isLoading = false
                state.error = action.payload as string
            })
            // Logout
            .addCase(logout.fulfilled, (state) => {
                state.user = null
                state.token = null
                state.isAuthenticated = false
            })
            // Verify Token
            .addCase(verifyToken.pending, (state) => {
                state.isLoading = true
            })
            .addCase(verifyToken.fulfilled, (state, action) => {
                state.isLoading = false
                state.isAuthenticated = true
                state.user = action.payload.user
                state.token = action.payload.token
            })
            .addCase(verifyToken.rejected, (state) => {
                state.isLoading = false
                state.isAuthenticated = false
                state.user = null
                state.token = null
            })
    },
})

export const { clearError } = authSlice.actions
export default authSlice.reducer
