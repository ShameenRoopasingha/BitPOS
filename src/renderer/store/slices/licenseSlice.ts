import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit'
import type { LicenseStatus } from '@/shared/types/api'

export const fetchLicenseStatus = createAsyncThunk(
    'license/fetchStatus',
    async (_, { rejectWithValue }) => {
        try {
            const status = await window.electronAPI.license.getStatus()
            return status
        } catch (error: any) {
            return rejectWithValue(error.message || 'Failed to fetch license status')
        }
    }
)

interface LicenseState {
    status: LicenseStatus | null
    isLoading: boolean
    error: string | null
}

const initialState: LicenseState = {
    status: null,
    isLoading: true,
    error: null,
}

const licenseSlice = createSlice({
    name: 'license',
    initialState,
    reducers: {
        setStatus: (state, action: PayloadAction<LicenseStatus>) => {
            state.status = action.payload
        },
        clearLicense: (state) => {
            state.status = { isActive: false, tier: 'NONE', cycle: null, expiresAt: null }
        },
    },
    extraReducers: (builder) => {
        builder
            .addCase(fetchLicenseStatus.pending, (state) => {
                state.isLoading = true
                state.error = null
            })
            .addCase(fetchLicenseStatus.fulfilled, (state, action) => {
                state.isLoading = false
                state.status = action.payload
            })
            .addCase(fetchLicenseStatus.rejected, (state, action) => {
                state.isLoading = false
                state.error = action.payload as string
            })
    },
})

export const { setStatus, clearLicense } = licenseSlice.actions
export default licenseSlice.reducer
