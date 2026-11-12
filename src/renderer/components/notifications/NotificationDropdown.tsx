// Notification Dropdown
import React, { useEffect, useRef } from 'react'
import { Bell, CheckCheck, AlertTriangle, Package, Clock } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/renderer/components/ui/card'
import { Button } from '@/renderer/components/ui/button'
import { ScrollArea } from '@/renderer/components/ui/scroll-area'
import { Badge } from '@/renderer/components/ui/badge'
import { useAppSelector, useAppDispatch } from '@/renderer/store/hooks'
import { fetchNotifications, markAsRead, markAllAsRead } from '@/renderer/store/slices/notificationsSlice'
import type { NotificationType } from '@/shared/types'
import { toast } from 'react-toastify'
import { useNavigate } from 'react-router-dom'

interface NotificationDropdownProps {
    onClose: () => void
}

const iconMap: Record<NotificationType, React.ReactNode> = {
    LOW_STOCK: <Package className="h-4 w-4 text-yellow-500" />,
    OUT_OF_STOCK: <AlertTriangle className="h-4 w-4 text-red-500" />,
    EXPIRING_SOON: <Clock className="h-4 w-4 text-orange-500" />,
    EXPIRED: <AlertTriangle className="h-4 w-4 text-red-500" />,
    DEFECTIVE: <AlertTriangle className="h-4 w-4 text-red-500" />,
    SUBSCRIPTION_EXPIRY: <AlertTriangle className="h-4 w-4 text-orange-500" />,
}

const AUTO_CLOSE_DELAY = 3000 // 3 seconds

export function NotificationDropdown({ onClose }: NotificationDropdownProps) {
    const dispatch = useAppDispatch()
    const navigate = useNavigate()
    const { items, isLoading } = useAppSelector((state) => state.notifications)
    const closeTimeoutRef = useRef<NodeJS.Timeout | null>(null)

    useEffect(() => {
        dispatch(fetchNotifications())

        // Start auto-close timer when dropdown opens
        startCloseTimer()

        return () => {
            // Clean up timer on unmount
            if (closeTimeoutRef.current) {
                clearTimeout(closeTimeoutRef.current)
            }
        }
    }, [dispatch])

    const startCloseTimer = () => {
        if (closeTimeoutRef.current) {
            clearTimeout(closeTimeoutRef.current)
        }
        closeTimeoutRef.current = setTimeout(() => {
            onClose()
        }, AUTO_CLOSE_DELAY)
    }

    const cancelCloseTimer = () => {
        if (closeTimeoutRef.current) {
            clearTimeout(closeTimeoutRef.current)
            closeTimeoutRef.current = null
        }
    }

    const handleMouseEnter = () => {
        cancelCloseTimer()
    }

    const handleMouseLeave = () => {
        startCloseTimer()
    }

    const handleMarkAsRead = async (id: string) => {
        await dispatch(markAsRead(id))
        toast.info('Notification marked as read', { autoClose: 1000 })
    }

    const handleMarkAllAsRead = async () => {
        await dispatch(markAllAsRead())
        toast.info('All notifications marked as read', { autoClose: 2000 })
    }

    const handleNotificationClick = async (notification: typeof items[0]) => {
        // Mark as read if not already
        if (!notification.isRead) {
            await dispatch(markAsRead(notification.id))
        }

        // Parse data to get productId
        try {
            const data = notification.data ? JSON.parse(notification.data) : null
            if (data?.productId) {
                // Navigate to inventory page - the inventory page will handle showing the product
                navigate('/inventory')
                onClose()
            }
        } catch (e) {
            console.error('Failed to parse notification data:', e)
        }
    }

    const formatTime = (dateString: string) => {
        const date = new Date(dateString)
        const now = new Date()
        const diff = now.getTime() - date.getTime()
        const minutes = Math.floor(diff / 60000)
        const hours = Math.floor(diff / 3600000)
        const days = Math.floor(diff / 86400000)

        if (minutes < 1) return 'Just now'
        if (minutes < 60) return `${minutes}m ago`
        if (hours < 24) return `${hours}h ago`
        return `${days}d ago`
    }

    return (
        <>
            {/* Overlay to close dropdown */}
            <div className="fixed inset-0 z-40" onClick={onClose} />

            <Card
                className="absolute right-0 top-10 z-50 w-80 shadow-lg"
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
            >
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-sm font-medium">Notifications</CardTitle>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleMarkAllAsRead}
                        className="h-8 text-xs"
                    >
                        <CheckCheck className="mr-1 h-3 w-3" />
                        Mark all read
                    </Button>
                </CardHeader>
                <CardContent className="p-0">
                    <ScrollArea className="h-80">
                        {isLoading ? (
                            <div className="flex h-20 items-center justify-center">
                                <span className="text-sm text-muted-foreground">Loading...</span>
                            </div>
                        ) : items.length === 0 ? (
                            <div className="flex h-20 flex-col items-center justify-center gap-2">
                                <Bell className="h-8 w-8 text-muted-foreground/50" />
                                <span className="text-sm text-muted-foreground">No notifications</span>
                            </div>
                        ) : (
                            <div className="divide-y">
                                {items.slice(0, 20).map((notification) => (
                                    <div
                                        key={notification.id}
                                        className={`flex gap-3 p-3 hover:bg-muted/50 cursor-pointer transition-colors ${!notification.isRead ? 'bg-muted/30' : ''
                                            }`}
                                        onClick={() => handleNotificationClick(notification)}
                                    >
                                        <div className="flex-shrink-0 mt-0.5">
                                            {iconMap[notification.type]}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-start justify-between gap-2">
                                                <p className="text-sm font-medium truncate">{notification.title}</p>
                                                {!notification.isRead && (
                                                    <Badge variant="default" className="h-2 w-2 rounded-full p-0" />
                                                )}
                                            </div>
                                            <p className="text-xs text-muted-foreground line-clamp-2">
                                                {notification.message}
                                            </p>
                                            <p className="text-xs text-muted-foreground mt-1">
                                                {formatTime(notification.createdAt)}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </ScrollArea>
                </CardContent>
            </Card>
        </>
    )
}
