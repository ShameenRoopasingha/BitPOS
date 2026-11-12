// Header with Search, Notifications, and User Menu
import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useLocation } from 'react-router-dom'
import { Bell, Moon, Sun, User, LogOut, Settings, Users, Package, ShoppingCart, Warehouse, Truck, LayoutDashboard, LucideIcon, Building, FileText, MoreVertical, X } from 'lucide-react'
import { Button } from '@/renderer/components/ui/button'
import { Badge } from '@/renderer/components/ui/badge'
import { SidebarTrigger } from '@/renderer/components/ui/sidebar'
import { Separator } from '@/renderer/components/ui/separator'
import { useAppSelector, useAppDispatch } from '@/renderer/store/hooks'
import type { RootState } from '@/renderer/store'
import { setTheme } from '@/renderer/store/slices/uiSlice'
import { fetchUnreadCount, fetchNotifications } from '@/renderer/store/slices/notificationsSlice'
import { logout } from '@/renderer/store/slices/authSlice'
import { NotificationDropdown } from '@/renderer/components/notifications/NotificationDropdown'
import { SyncStatusIndicator } from '@/renderer/components/SyncStatusIndicator'
import { toast } from 'react-toastify'

export function Header() {
    const dispatch = useAppDispatch()
    const navigate = useNavigate()
    const Theme = useAppSelector((state: RootState) => state.ui.theme)
    const unreadCount = useAppSelector((state: RootState) => state.notifications.unreadCount)
    const user = useAppSelector((state: RootState) => state.auth.user)
    const [showNotifications, setShowNotifications] = useState(false)
    const [showMobileMenu, setShowMobileMenu] = useState(false)
    const [previousPath, setPreviousPath] = useState<string | null>(null)
    const location = useLocation()

    const handleSettingsClick = () => {
        if (location.pathname === '/settings') {
            navigate(previousPath || '/')
        } else {
            setPreviousPath(location.pathname)
            navigate('/settings')
        }
    }

    useEffect(() => {
        // Fetch unread count on mount
        dispatch(fetchUnreadCount())
        dispatch(fetchNotifications())

        // Set up interval for real-time checking (polling every 30 seconds)
        const interval = setInterval(() => {
            dispatch(fetchUnreadCount())
        }, 30000)

        return () => clearInterval(interval)
    }, [dispatch])

    const toggleTheme = () => {
        const newTheme = Theme === 'dark' ? 'light' : 'dark'
        dispatch(setTheme(newTheme))
        toast.info(`Theme switched to ${newTheme} mode`)
    }

    const handleLogout = async () => {
        await dispatch(logout())
        navigate('/login')
    }

    const pageHeader = useAppSelector((state: RootState) => state.ui.pageHeader)

    // Icon mapping
    const IconMap: Record<string, LucideIcon> = {
        Users,
        Package,
        ShoppingCart,
        Warehouse,
        Truck,
        LayoutDashboard,
        Settings,
        Building,
        FileText,
    }

    const PageIcon = pageHeader.iconName ? IconMap[pageHeader.iconName] : null

    return (
        <header className="sticky top-0 z-50 flex h-14 items-center gap-4 border-b border-border/80 bg-background/85 px-4 backdrop-blur-xl">
            <div className="flex items-center gap-3">
                <SidebarTrigger />
                <Separator orientation="vertical" className="h-6 mx-1" />
                <div className="flex items-center gap-2">
                    {PageIcon && <PageIcon className="size-6 md:size-8 aspect-square text-primary bg-primary/10 border border-primary/20 p-1 md:p-2 rounded-md md:rounded-lg shrink-0" />}
                    <div className="flex flex-col overflow-hidden">
                        <h1 className="text-lg md:text-xl font-bold text-foreground leading-none truncate">
                            {pageHeader.title}
                        </h1>
                        {pageHeader.subtitle && (
                            <p className="hidden md:block text-[10px] text-muted-foreground leading-none mt-1 truncate">
                                {pageHeader.subtitle}
                            </p>
                        )}
                    </div>
                </div>
            </div>
            {/* <Separator orientation="vertical" className="h-6" /> */}

            <div className="flex flex-1" />

            {/* Desktop Actions */}
            <div className="hidden md:flex items-center gap-2">
                {/* Sync Status */}
                <SyncStatusIndicator />

                {/* Theme Toggle */}
                <Button variant="ghost" size="icon" onClick={toggleTheme}>
                    {Theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </Button>

                {/* Notifications */}
                <div className="relative">
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setShowNotifications(!showNotifications)}
                        className="relative"
                    >
                        <Bell className="h-4 w-4" />
                        {unreadCount > 0 && (
                            <Badge
                                variant="destructive"
                                className="absolute -right-1 -top-1 h-5 w-5 items-center justify-center p-0 text-xs"
                            >
                                {unreadCount > 9 ? '9+' : unreadCount}
                            </Badge>
                        )}
                    </Button>

                    {showNotifications && (
                        <NotificationDropdown onClose={() => setShowNotifications(false)} />
                    )}
                </div>

                {/* Settings */}
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleSettingsClick}
                    title={location.pathname === '/settings' ? 'Go Back' : 'Settings'}
                >
                    <Settings className={`h-4 w-4 ${location.pathname === '/settings' ? 'text-primary' : ''}`} />
                </Button>
            </div>

            {/* Mobile Actions - Quarter Circle Menu */}
            <div className="flex md:hidden relative">
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                        setShowMobileMenu(!showMobileMenu)
                        setShowNotifications(false)
                    }}
                    className="relative z-50 rounded-full"
                >
                    {showMobileMenu ? <X className="h-5 w-5" /> : <MoreVertical className="h-5 w-5" />}
                    {!showMobileMenu && unreadCount > 0 && (
                        <div className="absolute right-2 top-2 h-2 w-2 rounded-full bg-destructive" />
                    )}
                </Button>

                {showMobileMenu && (
                    <>
                        {createPortal(
                            <div 
                                className="fixed inset-0 z-[40] bg-background/40 backdrop-blur-sm transition-all duration-300" 
                                onClick={() => setShowMobileMenu(false)} 
                            />,
                            document.body
                        )}
                        
                        <div 
                            className="absolute -right-2 -top-2 w-[250px] h-[250px] bg-background/95 backdrop-blur-2xl border shadow-2xl z-40"
                            style={{ 
                                borderBottomLeftRadius: '100%',
                                borderTopRightRadius: '1rem',
                                borderTopLeftRadius: '0.5rem',
                                borderBottomRightRadius: '0.5rem',
                                transformOrigin: 'top right',
                                animation: 'menuReveal 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards'
                            }}
                        >
                            <style>{`
                                @keyframes menuReveal {
                                    from { transform: scale(0); opacity: 0; }
                                    to { transform: scale(1); opacity: 1; }
                                }
                            `}</style>
                            
                            {/* Sync Status - Top Left */}
                            <div className="absolute" style={{ top: '15px', right: '135px' }}>
                                <SyncStatusIndicator />
                            </div>

                            {/* Theme Toggle - Middle Left */}
                            <div className="absolute" style={{ top: '80px', right: '165px' }}>
                                <Button variant="secondary" size="icon" className="rounded-full shadow-md w-12 h-12 border bg-background" onClick={toggleTheme}>
                                    {Theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                                </Button>
                            </div>

                            {/* Notifications - Bottom Middle */}
                            <div className="absolute" style={{ top: '145px', right: '100px' }}>
                                <Button variant="secondary" size="icon" className="rounded-full shadow-md relative w-12 h-12 border bg-background" onClick={() => setShowNotifications(!showNotifications)}>
                                    <Bell className="h-5 w-5" />
                                    {unreadCount > 0 && (
                                        <Badge variant="destructive" className="absolute -right-1 -top-1 h-5 w-5 items-center justify-center p-0 text-[10px] shadow-sm">
                                            {unreadCount > 9 ? '9+' : unreadCount}
                                        </Badge>
                                    )}
                                </Button>
                            </div>

                            {/* Settings - Bottom Right */}
                            <div className="absolute" style={{ top: '185px', right: '25px' }}>
                                <Button variant="secondary" size="icon" className="rounded-full shadow-md w-12 h-12 border bg-background" onClick={handleSettingsClick}>
                                    <Settings className={`h-5 w-5 ${location.pathname === '/settings' ? 'text-primary' : ''}`} />
                                </Button>
                            </div>
                        </div>

                        {/* Mobile Notifications Dropdown - Needs to be rendered above the wedge overlay if opened */}
                        {showNotifications && (
                            <div className="fixed inset-x-4 top-16 z-50 shadow-2xl">
                                <NotificationDropdown onClose={() => setShowNotifications(false)} />
                            </div>
                        )}
                    </>
                )}
            </div>
        </header>
    )
}
