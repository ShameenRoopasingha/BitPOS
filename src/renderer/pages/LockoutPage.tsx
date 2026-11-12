import React from 'react'
import { useAppSelector } from '@/renderer/store/hooks'
import { Button } from '@/renderer/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/renderer/components/ui/card'
import { ShieldAlert, RefreshCw } from 'lucide-react'

export function LockoutPage() {
    const { status } = useAppSelector(state => state.license)

    const handleRefresh = async () => {
        // Attempt to trigger a sync to pull latest license from cloud
        await window.electronAPI.sync.triggerSync()
        window.location.reload()
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-background p-4">
            <Card className="max-w-md w-full border-destructive border-2 shadow-lg">
                <CardHeader className="text-center pb-2">
                    <div className="mx-auto w-16 h-16 bg-destructive/10 rounded-full flex items-center justify-center mb-4">
                        <ShieldAlert className="w-8 h-8 text-destructive" />
                    </div>
                    <CardTitle className="text-2xl text-destructive">System Locked</CardTitle>
                    <CardDescription className="text-base mt-2 text-foreground font-medium">
                        Your subscription is invalid or has expired.
                    </CardDescription>
                </CardHeader>
                <CardContent className="text-center space-y-6">
                    <p className="text-sm text-muted-foreground">
                        To protect your data and ensure continuous service, access to the POS system has been suspended.
                        Please renew your subscription or contact support to restore access.
                    </p>
                    
                    <div className="bg-muted p-4 rounded-lg text-left">
                        <h4 className="font-semibold text-sm mb-2">Current Status:</h4>
                        <div className="flex justify-between text-sm">
                            <span className="text-muted-foreground">Plan:</span>
                            <span className="font-medium">{status?.tier || 'UNKNOWN'}</span>
                        </div>
                        <div className="flex justify-between text-sm mt-1">
                            <span className="text-muted-foreground">Status:</span>
                            <span className="font-medium text-destructive">{status?.isActive ? 'Active (Invalid)' : 'Expired'}</span>
                        </div>
                    </div>

                    <div className="flex flex-col gap-3">
                        <Button className="w-full" onClick={() => window.open('https://your-website.com/renew', '_blank')}>
                            Renew Subscription Online
                        </Button>
                        <Button variant="outline" className="w-full" onClick={handleRefresh}>
                            <RefreshCw className="mr-2 h-4 w-4" />
                            Check for Updates
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
