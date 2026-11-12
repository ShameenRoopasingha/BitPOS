import { useEffect, useState } from 'react'
import { AlertCircle, ArrowRight } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/renderer/components/ui/alert'
import { Button } from '@/renderer/components/ui/button'
import { useAppSelector } from '@/renderer/store/hooks'
import { useNavigate } from 'react-router-dom'

export function LicenseExpiryBanner() {
    const navigate = useNavigate()
    const { status: license } = useAppSelector((state) => state.license)
    const [daysLeft, setDaysLeft] = useState<number | null>(null)

    useEffect(() => {
        if (license?.expiresAt && license.isActive) {
            const expiry = new Date(license.expiresAt)
            const now = new Date()
            const diffTime = expiry.getTime() - now.getTime()
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
            
            if (diffDays <= 7 && diffDays > 0) {
                setDaysLeft(diffDays)
            } else {
                setDaysLeft(null)
            }
        } else {
            setDaysLeft(null)
        }
    }, [license])

    if (!daysLeft) return null

    return (
        <Alert variant="destructive" className="rounded-none border-t-0 border-x-0 border-b-2 flex items-center justify-between py-2">
            <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle className="mb-0 text-sm font-semibold">Subscription Expiring Soon</AlertTitle>
                <AlertDescription className="text-sm">
                    Your {license?.tier} plan will expire in {daysLeft} day{daysLeft > 1 ? 's' : ''}.
                </AlertDescription>
            </div>
            <Button size="sm" variant="outline" onClick={() => navigate('/settings')} className="ml-4 h-7 text-xs">
                Renew Now <ArrowRight className="ml-1 h-3 w-3" />
            </Button>
        </Alert>
    )
}
