// Redux Store Configuration
import { configureStore } from '@reduxjs/toolkit'
import authSlice from './slices/authSlice'
import cartSlice from './slices/cartSlice'
import productsSlice from './slices/productsSlice'
import customersSlice from './slices/customersSlice'
import uiSlice from './slices/uiSlice'
import notificationsSlice from './slices/notificationsSlice'
import settingsSlice from './slices/settingsSlice'
import licenseReducer from './slices/licenseSlice'

export const store = configureStore({
    reducer: {
        auth: authSlice,
        cart: cartSlice,
        products: productsSlice,
        customers: customersSlice,
        ui: uiSlice,
        notifications: notificationsSlice,
        settings: settingsSlice,
        license: licenseReducer,
    },
    middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({
            serializableCheck: false,
            immutableCheck: false,
        }),
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
