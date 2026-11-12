// Sync Status Indicator Component
// Shows the current sync status with Supabase

import { useEffect, useState } from 'react'
import { Cloud, CloudOff, RefreshCw, Check, AlertCircle } from 'lucide-react'
import { Button } from './ui/button'
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from './ui/tooltip'
import type { SyncStatusInfo, SyncResult } from '../../shared/types/api'

export function SyncStatusIndicator() {
    const [status, setStatus] = useState<SyncStatusInfo | null>(null)
    const [isSyncing, setIsSyncing] = useState(false)
    const [lastResult, setLastResult] = useState<SyncResult | null>(null)

    useEffect(() => {
        // Get initial status
        window.electronAPI.sync.getStatus().then(setStatus)

        // Subscribe to status changes
        const unsubscribe = window.electronAPI.sync.onStatusChange(setStatus)

        return () => {
            unsubscribe()
        }
    }, [])

    const handleManualSync = async () => {
        setIsSyncing(true)
        try {
            const result = await window.electronAPI.sync.triggerSync()
            setLastResult(result)
        } catch (error) {
            console.error('Manual sync failed:', error)
        } finally {
            setIsSyncing(false)
        }
    }

    const formatLastSync = (date: Date | null) => {
        if (!date) return 'Never'
        const d = new Date(date)
        return d.toLocaleTimeString(undefined, {
            hour: '2-digit',
            minute: '2-digit'
        })
    }

    const getStatusIcon = () => {
        if (isSyncing || status?.syncInProgress) {
            return <RefreshCw className="h-4 w-4 animate-spin text-primary" />
        }
        if (!status?.isOnline) {
            return <CloudOff className="h-4 w-4 text-red-500" />
        }
        if (status.pendingCount > 0) {
            return <AlertCircle className="h-4 w-4 text-yellow-500" />
        }
        return <Cloud className="h-4 w-4 text-green-500" />
    }

    const getStatusText = () => {
        if (isSyncing || status?.syncInProgress) {
            return 'Syncing...'
        }
        if (!status?.isOnline) {
            return 'Offline'
        }
        if (status.pendingCount > 0) {
            return `${status.pendingCount} pending`
        }
        return 'Synced'
    }

    const getStatusColor = () => {
        if (isSyncing || status?.syncInProgress) {
            return 'bg-primary/10 text-primary border-primary/30'
        }
        if (!status?.isOnline) {
            return 'bg-red-100 text-red-700 border-red-200'
        }
        if (status?.pendingCount && status.pendingCount > 0) {
            return 'bg-yellow-100 text-yellow-700 border-yellow-200'
        }
        return 'bg-green-100 text-green-700 border-green-200'
    }

    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleManualSync}
                        disabled={isSyncing || status?.syncInProgress}
                        className={`flex items-center gap-2 px-3 py-1 rounded-full border ${getStatusColor()}`}
                    >
                        {getStatusIcon()}
                        <span className="text-xs font-medium">{getStatusText()}</span>
                    </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-xs">
                    <div className="space-y-1 text-sm">
                        <div className="flex items-center gap-2">
                            {status?.isOnline ? (
                                <Check className="h-3 w-3 text-green-500" />
                            ) : (
                                <CloudOff className="h-3 w-3 text-red-500" />
                            )}
                            <span>{status?.isOnline ? 'Connected to Supabase' : 'Offline - changes queued'}</span>
                        </div>
                        <div className="text-muted-foreground">
                            Last sync: {formatLastSync(status?.lastSyncAt ?? null)}
                        </div>
                        {status?.pendingCount ? (
                            <div className="text-yellow-600">
                                {status.pendingCount} changes pending sync
                            </div>
                        ) : null}
                        {lastResult && (
                            <div className="text-xs text-muted-foreground border-t pt-1 mt-1">
                                Last sync: {lastResult.pushedCount} pushed, {lastResult.pulledCount} pulled
                                {lastResult.errors.length > 0 && (
                                    <span className="text-red-500"> ({lastResult.errors.length} errors)</span>
                                )}
                            </div>
                        )}
                        <div className="text-xs text-muted-foreground">
                            Click to sync now
                        </div>
                    </div>
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    )
}
