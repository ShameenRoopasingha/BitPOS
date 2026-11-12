// App Layout - wraps all authenticated pages
import { useRef, useCallback, useState } from 'react'
import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { SidebarProvider, SidebarInset } from '@/renderer/components/ui/sidebar'
import { AppSidebar } from '@/renderer/components/layout/AppSidebar'
import { Header } from '@/renderer/components/layout/Header'
import { LicenseExpiryBanner } from '@/renderer/components/layout/LicenseExpiryBanner'
import { MobileNavbar } from '@/renderer/components/layout/MobileNavbar'
import { useIdleTimer } from '@/renderer/hooks/useIdleTimer'
import { useAppSelector } from '@/renderer/store/hooks'

export function AppLayout() {
    const navigate = useNavigate()
    const location = useLocation()
    const previousPathRef = useRef<string | null>(null)
    const [isScreenSaverActive, setIsScreenSaverActive] = useState(false)

    const { screenSaverEnabled, screenSaverTimeout } = useAppSelector(
        (state) => state.settings
    )

    const handleRefresh = async () => {
        try {
            await window.electronAPI.sync.triggerSync()
        } catch (error) {
            console.error('Manual sync failed:', error)
        }
    }

    const handleIdle = useCallback(() => {
        // Don't trigger if already on dashboard
        if (location.pathname === '/') return

        // Store current path to return later
        previousPathRef.current = location.pathname

        // Enable fullscreen screensaver mode
        setIsScreenSaverActive(true)

        // Navigate to dashboard
        navigate('/')
    }, [location.pathname, navigate])

    const handleActive = useCallback(() => {
        // Exit fullscreen screensaver mode
        setIsScreenSaverActive(false)

        // Return to previous page if we saved one
        if (previousPathRef.current && previousPathRef.current !== '/') {
            navigate(previousPathRef.current)
            previousPathRef.current = null
        }
    }, [navigate])

    // Use idle timer (timeout in ms = minutes * 60 * 1000)
    useIdleTimer({
        timeout: screenSaverTimeout * 60 * 1000,
        onIdle: handleIdle,
        onActive: handleActive,
        enabled: screenSaverEnabled,
    })

    // Fullscreen screensaver mode - no sidebar, no header
    if (isScreenSaverActive) {
        return (
            <div className="h-screen w-screen overflow-auto bg-background p-6">
                <Outlet />
            </div>
        )
    }

    // Normal layout with sidebar and header
    return (
        <SidebarProvider>
            <AppSidebar />
            <SidebarInset>
                <LicenseExpiryBanner />
                <Header />
                <main className="flex-1 p-2 sm:p-4 pb-20 md:pb-4 overflow-auto overflow-x-hidden min-w-0 w-full">
                    <Outlet />
                </main>
            </SidebarInset>
            <MobileNavbar />
        </SidebarProvider>
    )
}
