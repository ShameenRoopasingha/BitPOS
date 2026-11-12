// Pending Reviews Section - Review customer returns for defects/expiry
import React, { useState, useEffect, useCallback } from 'react'
import { AlertTriangle, CheckCircle, XCircle, Package, RefreshCw } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/renderer/components/ui/card'
import { Button } from '@/renderer/components/ui/button'
import { Badge } from '@/renderer/components/ui/badge'
import { useCurrencyFormatter } from '@/renderer/hooks/useCurrencyFormatter'
import { Input } from '@/renderer/components/ui/input'
import { Label } from '@/renderer/components/ui/label'
import { toast } from 'react-toastify'
import { useAppSelector, useAppDispatch } from '@/renderer/store/hooks'
import { fetchProducts } from '@/renderer/store/slices/productsSlice'
import type { ReturnItem } from '@/shared/types'

// Extended type with return info
interface ReviewItem extends ReturnItem {
    return?: {
        returnNumber: string
        reason: string
        saleNumber?: string
    }
}

export function PendingReviewsSection() {
    const dispatch = useAppDispatch()
    const [pendingItems, setPendingItems] = useState<ReviewItem[]>([])
    const [loading, setLoading] = useState(false)
    const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({})
    const formatCurrency = useCurrencyFormatter()

    // Fetch pending reviews
    const fetchPendingReviews = useCallback(async () => {
        setLoading(true)
        try {
            const result = await window.electronAPI.returns.getPendingReviews()
            if (result.success && result.data) {
                setPendingItems(result.data as ReviewItem[])
            }
        } catch (error) {
            console.error('Error fetching pending reviews:', error)
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        fetchPendingReviews()
    }, [fetchPendingReviews])

    // Approve item as defective/expired
    const handleApprove = async (itemId: string) => {
        try {
            const notes = reviewNotes[itemId] || ''
            const result = await window.electronAPI.returns.approveItem(itemId, notes)
            if (result.success) {
                toast.success('Item approved as defective - ready for supplier return')
                fetchPendingReviews()
            } else {
                toast.error(result.error || 'Failed to approve item')
            }
        } catch (error) {
            toast.error('Error approving item')
        }
    }

    // Reject item - restore to inventory
    const handleReject = async (itemId: string) => {
        try {
            const notes = reviewNotes[itemId] || ''
            const result = await window.electronAPI.returns.rejectItem(itemId, notes)
            if (result.success) {
                toast.success('Item rejected - restored to inventory')
                fetchPendingReviews()
                dispatch(fetchProducts())
            } else {
                toast.error(result.error || 'Failed to reject item')
            }
        } catch (error) {
            toast.error('Error rejecting item')
        }
    }

    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <div>
                        <CardTitle className="flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5 text-orange-500" />
                            Pending Reviews
                            {pendingItems.length > 0 && (
                                <Badge variant="destructive">{pendingItems.length}</Badge>
                            )}
                        </CardTitle>
                        <CardDescription>
                            Review customer-returned items claimed as defective or expired
                        </CardDescription>
                    </div>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={fetchPendingReviews}
                        disabled={loading}
                    >
                        <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
                        Refresh
                    </Button>
                </div>
            </CardHeader>
            <CardContent>
                {pendingItems.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                        <Package className="h-10 w-10 mx-auto mb-2 opacity-50" />
                        <p>No items pending review</p>
                        <p className="text-sm">All customer returns have been reviewed</p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {pendingItems.map((item) => (
                            <div
                                key={item.id}
                                className="border rounded-lg p-4 space-y-3 bg-orange-50/50"
                            >
                                {/* Item Info */}
                                <div className="flex items-start justify-between">
                                    <div>
                                        <h4 className="font-semibold">
                                            {item.product?.name || 'Unknown Product'}
                                        </h4>
                                        <p className="text-sm text-muted-foreground">
                                            SKU: {item.product?.sku || 'N/A'} • Qty: {item.quantity} • {formatCurrency(item.total)}
                                        </p>
                                    </div>
                                    <Badge variant="outline" className="bg-orange-100 text-orange-700">
                                        Pending Review
                                    </Badge>
                                </div>

                                {/* Return Info */}
                                {item.return && (
                                    <div className="text-sm bg-white rounded p-2 border">
                                        <div className="flex gap-4">
                                            <span>Return: <strong>{item.return.returnNumber}</strong></span>
                                            {item.return.saleNumber && (
                                                <span>Sale: <strong>{item.return.saleNumber}</strong></span>
                                            )}
                                        </div>
                                        <div className="text-muted-foreground">
                                            Customer reason: <span className="text-red-600 font-medium">{item.return.reason}</span>
                                        </div>
                                    </div>
                                )}

                                {/* Review Notes */}
                                <div>
                                    <Label className="text-sm">Review Notes (optional)</Label>
                                    <Input
                                        placeholder="Add notes about your inspection..."
                                        value={reviewNotes[item.id] || ''}
                                        onChange={(e) => setReviewNotes(prev => ({
                                            ...prev,
                                            [item.id]: e.target.value
                                        }))}
                                        className="mt-1"
                                    />
                                </div>

                                {/* Action Buttons */}
                                <div className="flex gap-2 pt-2">
                                    <Button
                                        variant="default"
                                        className="flex-1 bg-green-600 hover:bg-green-700"
                                        onClick={() => handleApprove(item.id)}
                                    >
                                        <CheckCircle className="h-4 w-4 mr-2" />
                                        Approve (Defective)
                                    </Button>
                                    <Button
                                        variant="outline"
                                        className="flex-1 text-red-600 hover:text-red-700 hover:bg-red-50"
                                        onClick={() => handleReject(item.id)}
                                    >
                                        <XCircle className="h-4 w-4 mr-2" />
                                        Reject (Return to Stock)
                                    </Button>
                                </div>

                                <p className="text-xs text-muted-foreground text-center">
                                    Approve = Ready for supplier return • Reject = Item restored to inventory
                                </p>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
