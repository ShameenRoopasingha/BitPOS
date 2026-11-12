// Notifications Slice with real-time updates
import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit'
import type { Notification } from '../../../shared/types'

interface NotificationsState {
    items: Notification[]
    unreadCount: number
    isLoading: boolean
    error: string | null
}

const initialState: NotificationsState = {
    items: [],
    unreadCount: 0,
    isLoading: false,
    error: null,
}

export const fetchNotifications = createAsyncThunk(
    'notifications/fetchAll',
    async (_, { rejectWithValue }) => {
        try {
            if (!window.electronAPI?.notifications?.getAll) {
                return [] // Return empty array if API not available
            }
            const response = await window.electronAPI.notifications.getAll()
            if (!response.success) {
                return rejectWithValue(response.error || 'Failed to fetch notifications')
            }
            return response.data!
        } catch (error) {
            return rejectWithValue('Failed to fetch notifications')
        }
    }
)

export const fetchUnreadCount = createAsyncThunk(
    'notifications/fetchUnreadCount',
    async (_, { rejectWithValue }) => {
        try {
            if (!window.electronAPI?.notifications?.getUnreadCount) {
                return 0 // Return 0 if API not available
            }
            const response = await window.electronAPI.notifications.getUnreadCount()
            if (!response.success) {
                return rejectWithValue(response.error || 'Failed to fetch count')
            }
            return response.data!
        } catch (error) {
            return rejectWithValue('Failed to fetch count')
        }
    }
)

export const markAsRead = createAsyncThunk(
    'notifications/markAsRead',
    async (id: string, { rejectWithValue }) => {
        try {
            if (!window.electronAPI?.notifications?.markAsRead) {
                return id // Just return the id if API not available
            }
            const response = await window.electronAPI.notifications.markAsRead(id)
            if (!response.success) {
                return rejectWithValue(response.error || 'Failed to mark as read')
            }
            return id
        } catch (error) {
            return rejectWithValue('Failed to mark as read')
        }
    }
)

export const markAllAsRead = createAsyncThunk(
    'notifications/markAllAsRead',
    async (_, { rejectWithValue }) => {
        try {
            if (!window.electronAPI?.notifications?.markAllAsRead) {
                return true // Just return true if API not available
            }
            const response = await window.electronAPI.notifications.markAllAsRead()
            if (!response.success) {
                return rejectWithValue(response.error || 'Failed to mark all as read')
            }
            return true
        } catch (error) {
            return rejectWithValue('Failed to mark all as read')
        }
    }
)

const notificationsSlice = createSlice({
    name: 'notifications',
    initialState,
    reducers: {
        // Real-time notification received
        notificationReceived: (state, action: PayloadAction<Notification>) => {
            state.items.unshift(action.payload)
            state.unreadCount += 1
        },
        updateUnreadCount: (state, action: PayloadAction<number>) => {
            state.unreadCount = action.payload
        },
    },
    extraReducers: (builder) => {
        builder
            .addCase(fetchNotifications.pending, (state) => {
                state.isLoading = true
            })
            .addCase(fetchNotifications.fulfilled, (state, action) => {
                state.isLoading = false
                state.items = action.payload
                state.unreadCount = action.payload.filter((n: Notification) => !n.isRead).length
            })
            .addCase(fetchNotifications.rejected, (state, action) => {
                state.isLoading = false
                state.error = action.payload as string
            })
            .addCase(fetchUnreadCount.fulfilled, (state, action) => {
                state.unreadCount = action.payload
            })
            .addCase(markAsRead.fulfilled, (state, action) => {
                const notification = state.items.find((n) => n.id === action.payload)
                if (notification && !notification.isRead) {
                    notification.isRead = true
                    state.unreadCount = Math.max(0, state.unreadCount - 1)
                }
            })
            .addCase(markAllAsRead.fulfilled, (state) => {
                state.items.forEach((n) => (n.isRead = true))
                state.unreadCount = 0
            })
    },
})

export const { notificationReceived, updateUnreadCount } = notificationsSlice.actions
export default notificationsSlice.reducer
