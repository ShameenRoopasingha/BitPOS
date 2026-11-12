// UI Slice
import { createSlice, PayloadAction } from '@reduxjs/toolkit'

interface UIState {
    sidebarOpen: boolean
    sidebarCollapsed: boolean
    theme: 'light' | 'dark' | 'system'
    pageHeader: {
        title: string
        subtitle?: string
        iconName?: string
    }
}

const initialState: UIState = {
    sidebarOpen: true,
    sidebarCollapsed: false,
    theme: 'system',
    pageHeader: {
        title: 'Dashboard',
    },
}

const uiSlice = createSlice({
    name: 'ui',
    initialState,
    reducers: {
        toggleSidebar: (state) => {
            state.sidebarOpen = !state.sidebarOpen
        },
        setSidebarOpen: (state, action: PayloadAction<boolean>) => {
            state.sidebarOpen = action.payload
        },
        toggleSidebarCollapsed: (state) => {
            state.sidebarCollapsed = !state.sidebarCollapsed
        },
        setSidebarCollapsed: (state, action: PayloadAction<boolean>) => {
            state.sidebarCollapsed = action.payload
        },
        setTheme: (state, action: PayloadAction<'light' | 'dark' | 'system'>) => {
            state.theme = action.payload
        },
        setPageHeader: (state, action: PayloadAction<UIState['pageHeader']>) => {
            state.pageHeader = action.payload
        },
    },
})

export const {
    toggleSidebar,
    setSidebarOpen,
    toggleSidebarCollapsed,
    setSidebarCollapsed,
    setTheme,
    setPageHeader,
} = uiSlice.actions

export default uiSlice.reducer
