// Returns Component - Process customer returns
import React, { useState, useCallback } from 'react'
import { Search, RotateCcw, Package, Printer } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/renderer/components/ui/card'
import { Button } from '@/renderer/components/ui/button'
import { Input } from '@/renderer/components/ui/input'
import { Label } from '@/renderer/components/ui/label'
import { Separator } from '@/renderer/components/ui/separator'
import { Badge } from '@/renderer/components/ui/badge'
import { useCurrencyFormatter } from '@/renderer/hooks/useCurrencyFormatter'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/renderer/components/ui/select'
import { toast } from 'react-toastify'
import { useAppSelector, useAppDispatch } from '@/renderer/store/hooks'
import { fetchProducts } from '@/renderer/store/slices/productsSlice'
import type { Sale, SaleItem, CreateReturnInput } from '@/shared/types'

interface ReturnItem extends SaleItem {
    returnQuantity: number
    selected: boolean
}

export function ReturnsSection() {
    const dispatch = useAppDispatch()
    const [invoiceNumber, setInvoiceNumber] = useState('')
    const [sale, setSale] = useState<Sale | null>(null)
    const [returnItems, setReturnItems] = useState<ReturnItem[]>([])
    const [reason, setReason] = useState('')
    const [isSearching, setIsSearching] = useState(false)
    const [isProcessing, setIsProcessing] = useState(false)

    const { taxRate: settingsTaxRate } = useAppSelector(state => state.settings)
    const taxRate = settingsTaxRate / 100
    const formatCurrency = useCurrencyFormatter()

    // Search for sale by invoice number
    const handleSearch = useCallback(async () => {
        if (!invoiceNumber.trim()) {
            toast.error('Please enter an invoice number')
            return
        }

        setIsSearching(true)
        try {
            const result = await window.electronAPI.sales.getAll()
            if (result.success && result.data) {
                const foundSale = result.data.find(
                    (s: Sale) => s.saleNumber.toLowerCase() === invoiceNumber.toLowerCase()
                )

                if (foundSale) {
                    setSale(foundSale)
                    setReturnItems(foundSale.items.map((item: SaleItem) => ({
                        ...item,
                        returnQuantity: 0,
                        selected: false,
                    })))
                    toast.success(`Found invoice: ${foundSale.saleNumber}`)
                } else {
                    toast.error('Invoice not found')
                    setSale(null)
                    setReturnItems([])
                }
            }
        } catch (error) {
            toast.error('Error searching for invoice')
            console.error(error)
        } finally {
            setIsSearching(false)
        }
    }, [invoiceNumber])

    // Toggle item selection
    const toggleItem = (index: number) => {
        setReturnItems(prev => prev.map((item, i) =>
            i === index ? {
                ...item,
                selected: !item.selected,
                returnQuantity: !item.selected ? item.quantity : 0
            } : item
        ))
    }

    // Update return quantity
    const updateReturnQuantity = (index: number, qty: number) => {
        setReturnItems(prev => prev.map((item, i) =>
            i === index ? {
                ...item,
                returnQuantity: Math.min(Math.max(0, qty), item.quantity),
                selected: qty > 0
            } : item
        ))
    }

    // Calculate return totals
    const selectedItems = returnItems.filter(item => item.selected && item.returnQuantity > 0)
    const returnSubtotal = selectedItems.reduce((sum, item) => sum + (item.price * item.returnQuantity), 0)
    const returnTax = returnSubtotal * taxRate
    const returnTotal = returnSubtotal + returnTax

    // Process the return
    const handleProcessReturn = useCallback(async () => {
        if (!sale || selectedItems.length === 0) {
            toast.error('Please select items to return')
            return
        }

        setIsProcessing(true)
        try {
            const returnData: CreateReturnInput = {
                saleId: sale.id,
                reason: reason || undefined,
                items: selectedItems.map(item => ({
                    productId: item.productId,
                    quantity: item.returnQuantity,
                    price: item.price,
                })),
                tax: taxRate,
            }

            const result = await window.electronAPI.returns.create(returnData)

            if (result.success && result.data) {
                toast.success(
                    <div>
                        <strong>Return Processed!</strong>
                        <div className="text-sm">Return #: {result.data.returnNumber}</div>
                        <div className="text-sm">Refund: {formatCurrency(result.data.total)}</div>
                    </div>
                )

                dispatch(fetchProducts())

                // Reset form
                setSale(null)
                setReturnItems([])
                setInvoiceNumber('')
                setReason('')
            } else {
                toast.error(result.error || 'Failed to process return')
            }
        } catch (error) {
            toast.error('Error processing return')
            console.error(error)
        } finally {
            setIsProcessing(false)
        }
    }, [sale, selectedItems, reason, formatCurrency, taxRate])

    return (
        <div className="space-y-6">
            {/* Search Section */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Search className="h-5 w-5" />
                        Find Invoice
                    </CardTitle>
                    <CardDescription>
                        Enter the invoice number to process a return
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex gap-4">
                        <Input
                            placeholder="Enter invoice number (e.g., INV-20260102-1234)"
                            value={invoiceNumber}
                            onChange={(e) => setInvoiceNumber(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                            className="flex-1"
                        />
                        <Button onClick={handleSearch} disabled={isSearching}>
                            <Search className="h-4 w-4 mr-2" />
                            {isSearching ? 'Searching...' : 'Search'}
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* Sale Details */}
            {sale && (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center justify-between">
                            <span className="flex items-center gap-2">
                                <Package className="h-5 w-5" />
                                {sale.saleNumber}
                            </span>
                            <Badge variant={sale.status === 'COMPLETED' ? 'default' : 'secondary'}>
                                {sale.status}
                            </Badge>
                        </CardTitle>
                        <CardDescription>
                            {new Date(sale.createdAt).toLocaleString()} •
                            {sale.customer?.name || 'Walk-in Customer'} •
                            Total: {formatCurrency(sale.total)}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {/* Items List */}
                        <div className="space-y-2">
                            <Label>Select items to return:</Label>
                            {returnItems.map((item, index) => (
                                <div
                                    key={item.id}
                                    className={`flex items-center justify-between p-3 rounded-lg border transition-colors ${item.selected ? 'border-primary bg-primary/5' : 'border-border'
                                        }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <input
                                            type="checkbox"
                                            checked={item.selected}
                                            onChange={() => toggleItem(index)}
                                            className="h-4 w-4"
                                        />
                                        <div>
                                            <p className="font-medium">
                                                {item.product?.name || 'Product'}
                                            </p>
                                            <p className="text-sm text-muted-foreground">
                                                {formatCurrency(item.price)} × {item.quantity} = {formatCurrency(item.total)}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Label className="text-sm">Return Qty:</Label>
                                        <Input
                                            type="number"
                                            min={0}
                                            max={item.quantity}
                                            value={item.returnQuantity}
                                            onChange={(e) => updateReturnQuantity(index, parseInt(e.target.value) || 0)}
                                            className="w-20"
                                            disabled={!item.selected}
                                        />
                                        <span className="text-sm text-muted-foreground">
                                            / {item.quantity}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <Separator />

                        {/* Reason */}
                        <div className="space-y-2">
                            <Label htmlFor="reason">Reason for return</Label>
                            <Select value={reason} onValueChange={setReason}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select a reason..." />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="defective">Defective Product</SelectItem>
                                    <SelectItem value="wrong_item">Wrong Item Delivered</SelectItem>
                                    <SelectItem value="not_as_described">Not as Described</SelectItem>
                                    <SelectItem value="changed_mind">Customer Changed Mind</SelectItem>
                                    <SelectItem value="damaged">Damaged in Transit</SelectItem>
                                    <SelectItem value="expired">Expired Product</SelectItem>
                                    <SelectItem value="quality">Quality Issue</SelectItem>
                                    <SelectItem value="other">Other</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <Separator />

                        {/* Return Summary */}
                        {selectedItems.length > 0 && (
                            <div className="bg-muted/50 rounded-lg p-4 space-y-2">
                                <h4 className="font-semibold">Return Summary</h4>
                                <div className="flex justify-between text-sm">
                                    <span>Items selected:</span>
                                    <span>{selectedItems.length}</span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span>Subtotal:</span>
                                    <span>{formatCurrency(returnSubtotal)}</span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span>Tax ({(taxRate * 100).toFixed(0)}%):</span>
                                    <span>{formatCurrency(returnTax)}</span>
                                </div>
                                <Separator />
                                <div className="flex justify-between font-bold text-lg">
                                    <span>Refund Total:</span>
                                    <span className="text-green-600">{formatCurrency(returnTotal)}</span>
                                </div>
                            </div>
                        )}

                        {/* Process Button */}
                        <Button
                            className="w-full"
                            size="lg"
                            onClick={handleProcessReturn}
                            disabled={isProcessing || selectedItems.length === 0}
                        >
                            <RotateCcw className="h-4 w-4 mr-2" />
                            {isProcessing ? 'Processing...' : `Process Return (${formatCurrency(returnTotal)})`}
                        </Button>
                    </CardContent>
                </Card>
            )}

            {/* Empty State */}
            {!sale && (
                <Card className="border-dashed">
                    <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                        <RotateCcw className="h-12 w-12 text-muted-foreground mb-4" />
                        <h3 className="text-lg font-semibold mb-2">No Invoice Selected</h3>
                        <p className="text-muted-foreground max-w-md">
                            Search for an invoice by its number to process a return.
                            The customer will receive a refund and items will be added back to inventory.
                        </p>
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
