import React, { useState, useEffect, useCallback } from 'react'
import { History, Package, AlertTriangle, Truck } from 'lucide-react'
import { format } from 'date-fns'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/renderer/components/ui/card'
import { Badge } from '@/renderer/components/ui/badge'
import { Button } from '@/renderer/components/ui/button'
import { useCurrencyFormatter } from '@/renderer/hooks/useCurrencyFormatter'
import { toast } from 'react-toastify'
import type { SupplierReturn } from '@/shared/types'

export function SupplierReturnHistorySection() {
    const [returns, setReturns] = useState<SupplierReturn[]>([])
    const [loading, setLoading] = useState(false)
    const formatCurrency = useCurrencyFormatter()

    const fetchReturns = useCallback(async () => {
        setLoading(true)
        try {
            const result = await window.electronAPI.supplierReturns.getAll()
            if (result.success && result.data) {
                setReturns(result.data as SupplierReturn[])
            }
        } catch (error) {
            console.error('Error fetching supplier returns:', error)
            toast.error('Failed to load supplier return history')
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        fetchReturns()
    }, [fetchReturns])

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'COMPLETED': return <Badge className="bg-green-500 hover:bg-green-600">Completed</Badge>
            case 'PENDING': return <Badge variant="warning">Pending</Badge>
            case 'CREDITED': return <Badge className="bg-primary hover:bg-primary/90 text-primary-foreground font-mono">Credited</Badge>
            default: return <Badge variant="outline">{status}</Badge>
        }
    }

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                    <CardTitle className="flex items-center gap-2">
                        <History className="h-5 w-5" />
                        Return History
                    </CardTitle>
                    <CardDescription>
                        History of items returned to suppliers
                    </CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={fetchReturns} disabled={loading}>
                    Refresh
                </Button>
            </CardHeader>
            <CardContent>
                {loading ? (
                    <div className="flex justify-center p-8 text-muted-foreground">Loading history...</div>
                ) : returns.length === 0 ? (
                    <div className="flex flex-col items-center justify-center p-8 text-center text-muted-foreground bg-muted/20 rounded-lg border border-dashed">
                        <Truck className="h-8 w-8 mb-2 opacity-50" />
                        <p>No supplier returns found.</p>
                    </div>
                ) : (
                    <div className="rounded-md border overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-muted/50 text-muted-foreground text-xs uppercase font-medium">
                                <tr>
                                    <th className="px-4 py-3 font-medium">Date</th>
                                    <th className="px-4 py-3 font-medium">Return #</th>
                                    <th className="px-4 py-3 font-medium">Supplier</th>
                                    <th className="px-4 py-3 font-medium">Reason</th>
                                    <th className="px-4 py-3 font-medium text-right">Total</th>
                                    <th className="px-4 py-3 font-medium text-center">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {returns.map((ret) => (
                                    <tr key={ret.id} className="hover:bg-muted/30 transition-colors">
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            {format(new Date(ret.createdAt), 'MMM d, yyyy h:mm a')}
                                        </td>
                                        <td className="px-4 py-3 font-mono text-xs font-bold">
                                            {ret.returnNumber}
                                        </td>
                                        <td className="px-4 py-3">
                                            {ret.supplier?.name || 'Unknown Supplier'}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="text-sm capitalize">{ret.reason.replace('_', ' ').toLowerCase()}</span>
                                        </td>
                                        <td className="px-4 py-3 text-right font-bold">
                                            {formatCurrency(ret.total)}
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {getStatusBadge(ret.status)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
