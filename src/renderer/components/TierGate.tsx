import React from 'react'
import { useAppSelector } from '@/renderer/store/hooks'
import { LicenseTier } from '@/shared/types/api'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/renderer/components/ui/card'
import { Lock } from 'lucide-react'

interface TierGateProps {
    children: React.ReactNode
    requiredTier: LicenseTier | LicenseTier[]
    fallback?: React.ReactNode
    featureName?: string
}

const TIER_HIERARCHY: Record<LicenseTier, number> = {
    'NONE': 0,
    'STARTER': 1,
    'PRO': 2,
    'ENTERPRISE': 3
}

export function TierGate({ children, requiredTier, fallback, featureName = 'This feature' }: TierGateProps) {
    const { status } = useAppSelector((state) => state.license)
    const activeTier = status?.tier || 'NONE'

    // Check if the current tier has access
    let hasAccess = false
    if (Array.isArray(requiredTier)) {
        hasAccess = requiredTier.includes(activeTier)
    } else {
        hasAccess = TIER_HIERARCHY[activeTier] >= TIER_HIERARCHY[requiredTier]
    }

    if (hasAccess) {
        return <>{children}</>
    }

    // Default fallback UI if no access
    if (fallback !== undefined) {
        return <>{fallback}</>
    }

    return (
        <div className="flex h-full items-center justify-center p-4">
            <Card className="max-w-md w-full border-dashed border-2">
                <CardHeader className="text-center pb-2">
                    <div className="mx-auto w-12 h-12 bg-muted rounded-full flex items-center justify-center mb-4">
                        <Lock className="w-6 h-6 text-muted-foreground" />
                    </div>
                    <CardTitle>Upgrade Required</CardTitle>
                    <CardDescription>
                        {featureName} is not available on your current plan.
                    </CardDescription>
                </CardHeader>
                <CardContent className="text-center">
                    <p className="text-sm text-muted-foreground mb-4">
                        You are currently on the <strong className="text-foreground">{activeTier}</strong> tier. 
                        Please upgrade your subscription on our website to unlock this feature.
                    </p>
                </CardContent>
            </Card>
        </div>
    )
}
