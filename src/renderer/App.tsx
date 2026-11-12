// Main App Component
import React, { useEffect } from 'react'
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Provider } from 'react-redux'
import { ToastContainer, toast } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'

import { store } from '@/renderer/store'
import { useAppSelector, useAppDispatch } from '@/renderer/store/hooks'
import { verifyToken } from '@/renderer/store/slices/authSlice'
import { Notification } from '@/shared/types'
import { notificationReceived } from '@/renderer/store/slices/notificationsSlice'

import { AppLayout } from '@/renderer/components/layout/AppLayout'
import { LoginPage } from '@/renderer/pages/LoginPage'
import { DashboardPage } from '@/renderer/pages/DashboardPage'
import { SalesPage } from '@/renderer/pages/SalesPage'
import { fetchLicenseStatus } from '@/renderer/store/slices/licenseSlice'
import { ItemsPage, CustomersPage, InventoryPage, SuppliersPage, UsersPage, ReportsPage, SettingsPage, SetupPage, LockoutPage } from '@/renderer/pages'
import { ErrorBoundary } from '@/renderer/components/ErrorBoundary'
import { SoundController } from '@/renderer/components/utils/SoundController'

// Protected Route Wrapper
function ProtectedRoute({ children }: { children: React.ReactNode }) {
    const { isAuthenticated, isLoading } = useAppSelector((state) => state.auth)
    const { status, isLoading: isLicenseLoading } = useAppSelector((state) => state.license)

    if (isLoading || isLicenseLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="text-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto" />
                    <p className="mt-2 text-muted-foreground">Loading...</p>
                </div>
            </div>
        )
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />
    }

    // Lockout logic: block access if expired or tier is NONE
    const isLockedOut = status && (!status.isActive || status.tier === 'NONE')
    if (isLockedOut) {
        return <LockoutPage />
    }

    return <>{children}</>
}

// Auth & Subscription Initializer
function AppInitializers({ children }: { children: React.ReactNode }) {
    const dispatch = useAppDispatch()

    useEffect(() => {
        dispatch(verifyToken())
        dispatch(fetchLicenseStatus())
    }, [dispatch])

    return <>{children}</>
}

// App Routes
function AppRoutes() {
    return (
        <AppInitializers>
            <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/setup" element={<SetupPage />} />

                <Route
                    path="/"
                    element={
                        <ProtectedRoute>
                            <ErrorBoundary>
                                <AppLayout />
                            </ErrorBoundary>
                        </ProtectedRoute>
                    }
                >
                    <Route index element={<DashboardPage />} />
                    <Route path="sales" element={<SalesPage />} />
                    <Route path="customers" element={<CustomersPage />} />
                    <Route path="items" element={<ItemsPage />} />
                    <Route path="inventory" element={<InventoryPage />} />
                    <Route path="suppliers" element={<SuppliersPage />} />
                    <Route path="users" element={<UsersPage />} />
                    <Route path="reports" element={<ReportsPage />} />
                    <Route path="settings" element={<SettingsPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </AppInitializers>
    )
}

// App Content with Theme Awareness
function AppContent() {
    const theme = useAppSelector((state) => state.ui.theme)
    const [systemTheme, setSystemTheme] = React.useState<'light' | 'dark'>(
        window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    )

    // Listen for system theme changes
    React.useEffect(() => {
        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
        const handleChange = (e: MediaQueryListEvent) => {
            setSystemTheme(e.matches ? 'dark' : 'light')
        }

        mediaQuery.addEventListener('change', handleChange)
        return () => mediaQuery.removeEventListener('change', handleChange)
    }, [])

    // Resolve effective theme
    const effectiveTheme = theme === 'system' ? systemTheme : theme

    // Apply theme to document
    React.useEffect(() => {
        if (effectiveTheme === 'dark') {
            document.documentElement.classList.add('dark')
            document.documentElement.style.colorScheme = 'dark'
        } else {
            document.documentElement.classList.remove('dark')
            document.documentElement.style.colorScheme = 'light'
        }
    }, [effectiveTheme])

    const dispatch = useAppDispatch()

    // Listen for real-time notifications
    React.useEffect(() => {
        // Check if electronAPI and notifications are available
        if (!window.electronAPI?.notifications?.onReceived) {
            console.warn('Electron notifications API not available')
            return
        }

        const unsubscribe = window.electronAPI.notifications.onReceived((notification: Notification) => {
            dispatch(notificationReceived(notification))
            // Optional: Show a small toast for the notification
            // toast.info(notification.title)
        })

        return () => unsubscribe()
    }, [dispatch])

    // Listen for Auto-Updater events
    React.useEffect(() => {
        if (!window.electronAPI?.updater) return;

        const unsubscribeAvailable = window.electronAPI.updater.onUpdateAvailable((info: any) => {
            toast.info(`Update v${info.version} is available. Downloading in background...`, { autoClose: false, toastId: 'update-available' });
        });

        const unsubscribeDownloaded = window.electronAPI.updater.onUpdateDownloaded((info: any) => {
            toast.dismiss('update-available');
            toast.success(
                <div>
                    <p>Update v{info.version} is ready!</p>
                    <button 
                        className="mt-2 bg-primary text-primary-foreground px-3 py-1 rounded text-sm w-full"
                        onClick={() => window.electronAPI.updater.installUpdate()}
                    >
                        Restart & Install
                    </button>
                </div>, 
                { autoClose: false, closeOnClick: false, toastId: 'update-downloaded' }
            );
        });

        const unsubscribeError = window.electronAPI.updater.onError((err: string) => {
            toast.dismiss('update-available');
            console.error('Updater error:', err);
        });

        return () => {
            unsubscribeAvailable();
            unsubscribeDownloaded();
            unsubscribeError();
        };
    }, []);

    const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768)
    React.useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 768)
        window.addEventListener('resize', handleResize)
        return () => window.removeEventListener('resize', handleResize)
    }, [])

    return (
        <>
            <SoundController />
            <AppRoutes />
            <ToastContainer
                position={isMobile ? "top-center" : "top-right"}
                autoClose={3000}
                hideProgressBar={false}
                newestOnTop
                closeOnClick
                rtl={false}
                pauseOnFocusLoss
                draggable
                pauseOnHover
                theme={effectiveTheme === 'dark' ? 'dark' : 'light'}
            />
        </>
    )
}

// Main App
export default function App() {
    return (
        <Provider store={store}>
            <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <AppContent />
            </HashRouter>
        </Provider>
    )
}
