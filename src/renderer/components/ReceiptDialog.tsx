// Receipt Dialog - Shows receipt for a sale with print option
import { forwardRef, useCallback, useState, useEffect } from 'react'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from '@/renderer/components/ui/dialog'
import { SaleReceipt } from '@/renderer/components/SaleReceipt'
import { useCurrencyFormatter } from '@/renderer/hooks/useCurrencyFormatter'
import { Button } from '@/renderer/components/ui/button'
import { Printer, X, RotateCcw } from 'lucide-react'
import { useAppSelector } from '@/renderer/store/hooks'
import { toast } from 'react-toastify'
import type { Sale, Return } from '@/shared/types'

interface ReceiptDialogProps {
    sale: Sale | null
    open: boolean
    onOpenChange: (open: boolean) => void
}

export function ReceiptDialog({ sale, open, onOpenChange }: ReceiptDialogProps) {
    const { currencySymbol, businessName, businessAddress, businessPhone } = useAppSelector((state) => state.settings)
    const formatCurrency = useCurrencyFormatter()
    const formatDate = (date: string) => new Date(date).toLocaleString()
    const [returns, setReturns] = useState<Return[]>([])

    // Fetch returns for this sale when opened
    useEffect(() => {
        if (open && sale) {
            window.electronAPI.returns.getBySale(sale.id).then((result: any) => {
                if (result.success && result.data) {
                    setReturns(result.data)
                }
            })
        }
    }, [open, sale])

    // Print this receipt
    const handlePrint = useCallback(async () => {
        if (!sale) return

        const receiptHtml = `
            <!DOCTYPE html>
            <html>
            <head>
                <title>Receipt - ${sale.saleNumber}</title>
                <style>
                    * { margin: 0; padding: 0; box-sizing: border-box; }
                    body { 
                        font-family: 'Courier New', monospace; 
                        font-size: 12px; 
                        width: 80mm; 
                        padding: 10px;
                        line-height: 1.4;
                    }
                    .center { text-align: center; }
                    .bold { font-weight: bold; }
                    .divider { border-top: 1px dashed #000; margin: 8px 0; }
                    .item { display: flex; justify-content: space-between; margin: 4px 0; }
                    .total { font-size: 14px; font-weight: bold; }
                    h1 { font-size: 16px; margin-bottom: 4px; }
                </style>
            </head>
            <body>
                <div class="center">
                    <h1>${businessName || 'POS & IMS'}</h1>
                    ${businessAddress ? `<div style="font-size: 10px; margin-bottom: 2px;">${businessAddress}</div>` : ''}
                    ${businessPhone ? `<div style="font-size: 10px; margin-bottom: 2px;">Tel: ${businessPhone}</div>` : ''}
                    <div class="divider"></div>
                </div>
                <div class="item"><span>Invoice:</span><span class="bold">${sale.saleNumber}</span></div>
                <div class="item"><span>Date:</span><span>${formatDate(sale.createdAt)}</span></div>
                ${sale.customer ? `<div class="item"><span>Customer:</span><span>${sale.customer.name}</span></div>` : ''}
                <div class="divider"></div>
                ${sale.items.map(item => `
                    <div class="item">
                        <span>${item.product?.name || 'Product'} x${item.quantity}</span>
                        <span>${currencySymbol}${item.total.toFixed(2)}</span>
                    </div>
                `).join('')}
                <div class="divider"></div>
                <div class="item"><span>Subtotal:</span><span>${currencySymbol}${sale.subtotal.toFixed(2)}</span></div>
                ${sale.discount > 0 ? `<div class="item"><span>Discount:</span><span>-${currencySymbol}${sale.discount.toFixed(2)}</span></div>` : ''}
                <div class="item"><span>Tax:</span><span>${currencySymbol}${sale.tax.toFixed(2)}</span></div>
                <div class="divider"></div>
                <div class="item total"><span>TOTAL:</span><span>${currencySymbol}${sale.total.toFixed(2)}</span></div>
                <div class="divider"></div>
                <div class="item"><span>Payment:</span><span class="bold">${sale.paymentType}</span></div>
                <div class="divider"></div>
                <div class="center">
                    <p class="bold">Thank you for your purchase!</p>
                </div>
            </body>
            </html>
        `

        try {
            await window.electronAPI.print.receipt(receiptHtml)
            toast.success('Receipt sent to printer')
        } catch (error) {
            console.error('Print failed:', error)
            toast.error('Failed to print receipt')
        }
    }, [sale, currencySymbol, businessName, businessAddress, businessPhone])

    if (!sale) return null

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-md max-h-[80vh] overflow-hidden flex flex-col">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        Receipt - {sale.saleNumber}
                    </DialogTitle>
                </DialogHeader>

                {/* Receipt Preview */}
                <div className="flex-1 overflow-auto bg-white text-black rounded-lg p-4 font-mono text-sm">
                    {/* Header */}
                    <div className="text-center mb-4">
                        <h2 className="text-lg font-bold">{businessName || 'POS & IMS'}</h2>
                        {businessAddress && <div className="text-xs text-gray-600 mt-1">{businessAddress}</div>}
                        {businessPhone && <div className="text-xs text-gray-600">Tel: {businessPhone}</div>}
                        <div className="border-b border-dashed border-gray-400 my-2" />
                    </div>

                    {/* Invoice Info */}
                    <div className="space-y-1 mb-3">
                        <div className="flex justify-between">
                            <span className="text-gray-600">Invoice:</span>
                            <span className="font-bold">{sale.saleNumber}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-gray-600">Date:</span>
                            <span>{formatDate(sale.createdAt)}</span>
                        </div>
                        {sale.customer && (
                            <div className="flex justify-between">
                                <span className="text-gray-600">Customer:</span>
                                <span>{sale.customer.name}</span>
                            </div>
                        )}
                        {sale.user && (
                            <div className="flex justify-between">
                                <span className="text-gray-600">Cashier:</span>
                                <span>{sale.user.name}</span>
                            </div>
                        )}
                    </div>

                    <div className="border-b border-dashed border-gray-400 my-2" />

                    {/* Items */}
                    <div className="space-y-2 mb-3">
                        {sale.items.map((item, index) => (
                            <div key={index} className="flex justify-between">
                                <span className="flex-1 truncate">
                                    {item.product?.name || 'Product'} x{item.quantity}
                                </span>
                                <span className="ml-2">{formatCurrency(item.total)}</span>
                            </div>
                        ))}
                    </div>

                    <div className="border-b border-dashed border-gray-400 my-2" />

                    {/* Returns Section */}
                    {returns.length > 0 && (
                        <>
                            <div className="bg-red-50 rounded p-2 mb-3">
                                <div className="flex items-center gap-1 text-red-600 font-semibold mb-2">
                                    <RotateCcw className="h-3 w-3" />
                                    <span className="text-xs">RETURNED ITEMS</span>
                                </div>
                                {returns.map((ret) => (
                                    <div key={ret.id} className="mb-2">
                                        <div className="text-xs text-gray-500">
                                            {ret.returnNumber} - {ret.reason || 'No reason'}
                                        </div>
                                        {ret.items.map((item, idx) => (
                                            <div key={idx} className="flex justify-between text-red-600 text-sm">
                                                <span>{item.product?.name || 'Product'} x{item.quantity}</span>
                                                <span>-{formatCurrency(item.total)}</span>
                                            </div>
                                        ))}
                                        <div className="flex justify-between text-red-700 font-semibold text-sm">
                                            <span>Refunded:</span>
                                            <span>-{formatCurrency(ret.total)}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="border-b border-dashed border-gray-400 my-2" />
                        </>
                    )}

                    {/* Totals */}
                    <div className="space-y-1">
                        <div className="flex justify-between">
                            <span className="text-gray-600">Subtotal:</span>
                            <span>{formatCurrency(sale.subtotal)}</span>
                        </div>
                        {sale.discount > 0 && (
                            <div className="flex justify-between text-green-600">
                                <span>Discount:</span>
                                <span>-{formatCurrency(sale.discount)}</span>
                            </div>
                        )}
                        <div className="flex justify-between">
                            <span className="text-gray-600">Tax:</span>
                            <span>{formatCurrency(sale.tax)}</span>
                        </div>
                        <div className="border-b border-gray-400 my-1" />
                        <div className="flex justify-between text-base font-bold">
                            <span>TOTAL:</span>
                            <span>{formatCurrency(sale.total)}</span>
                        </div>
                    </div>

                    <div className="border-b border-dashed border-gray-400 my-2" />

                    {/* Payment */}
                    <div className="flex justify-between mb-3">
                        <span className="text-gray-600">Payment:</span>
                        <span className="font-bold">{sale.paymentType}</span>
                    </div>

                    {/* Status */}
                    <div className="text-center">
                        <span className={`px-2 py-1 rounded text-xs font-medium ${sale.status === 'COMPLETED' ? 'bg-green-100 text-green-800' :
                            sale.status === 'VOIDED' ? 'bg-red-100 text-red-800' :
                                'bg-yellow-100 text-yellow-800'
                            }`}>
                            {sale.status}
                        </span>
                    </div>
                </div>

                <DialogFooter className="flex gap-2 pt-4">
                    <Button variant="outline" onClick={() => onOpenChange(false)}>
                        <X className="h-4 w-4 mr-2" />
                        Close
                    </Button>
                    <Button onClick={handlePrint}>
                        <Printer className="h-4 w-4 mr-2" />
                        Print Receipt
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
