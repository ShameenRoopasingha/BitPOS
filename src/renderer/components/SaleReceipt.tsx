// Sale Receipt Component - Formatted for 80mm thermal receipt printers
import { forwardRef } from 'react'
import { Separator } from '@/renderer/components/ui/separator'
import { useCurrencyFormatter } from '@/renderer/hooks/useCurrencyFormatter'
import type { Sale } from '@/shared/types'

interface SaleReceiptProps {
    sale: Sale
    currencySymbol: string
    shopName?: string
    shopAddress?: string
    shopPhone?: string
}

export const SaleReceipt = forwardRef<HTMLDivElement, SaleReceiptProps>(
    ({ sale, currencySymbol, shopName = 'POS & IMS', shopAddress, shopPhone }, ref) => {
        const formatCurrency = useCurrencyFormatter()
        const formatDate = (date: string) => new Date(date).toLocaleString()

        return (
            <div
                ref={ref}
                className="font-mono text-xs bg-white text-black p-4"
                style={{
                    width: '80mm',
                    maxWidth: '80mm',
                    fontSize: '12px',
                    lineHeight: '1.4'
                }}
            >
                {/* Header */}
                <div className="text-center mb-4">
                    <div className="text-lg font-bold">{shopName}</div>
                    {shopAddress && <div className="text-xs">{shopAddress}</div>}
                    {shopPhone && <div className="text-xs">Tel: {shopPhone}</div>}
                    <div className="border-b border-dashed border-black my-2" />
                </div>

                {/* Invoice Info */}
                <div className="mb-3">
                    <div className="flex justify-between">
                        <span>Invoice:</span>
                        <span className="font-bold">{sale.saleNumber}</span>
                    </div>
                    <div className="flex justify-between">
                        <span>Date:</span>
                        <span>{formatDate(sale.createdAt)}</span>
                    </div>
                    {sale.customer && (
                        <div className="flex justify-between">
                            <span>Customer:</span>
                            <span>{sale.customer.name}</span>
                        </div>
                    )}
                    <div className="flex justify-between">
                        <span>Cashier:</span>
                        <span>{sale.user?.name || 'Staff'}</span>
                    </div>
                </div>

                <div className="border-b border-dashed border-black my-2" />

                {/* Items Header */}
                <div className="flex justify-between font-bold mb-1">
                    <span className="flex-1">Item</span>
                    <span className="w-12 text-center">Qty</span>
                    <span className="w-16 text-right">Amount</span>
                </div>

                <div className="border-b border-black mb-1" />

                {/* Items */}
                {sale.items.map((item, index) => (
                    <div key={index} className="mb-1">
                        <div className="flex justify-between">
                            <span className="flex-1 truncate pr-2">
                                {(item as any).product?.name || `Product ${item.productId.slice(-4)}`}
                            </span>
                            <span className="w-12 text-center">{item.quantity}</span>
                            <span className="w-16 text-right">{formatCurrency(item.total)}</span>
                        </div>
                        <div className="text-xs text-gray-600 ml-2">
                            @ {formatCurrency(item.price)} each
                            {item.discount > 0 && ` (-${formatCurrency(item.discount)})`}
                        </div>
                    </div>
                ))}

                <div className="border-b border-dashed border-black my-2" />

                {/* Totals */}
                <div className="space-y-1">
                    <div className="flex justify-between">
                        <span>Subtotal:</span>
                        <span>{formatCurrency(sale.subtotal)}</span>
                    </div>
                    {sale.discount > 0 && (
                        <div className="flex justify-between text-green-700">
                            <span>Discount:</span>
                            <span>-{formatCurrency(sale.discount)}</span>
                        </div>
                    )}
                    <div className="flex justify-between">
                        <span>Tax:</span>
                        <span>{formatCurrency(sale.tax)}</span>
                    </div>
                    <div className="border-b border-black my-1" />
                    <div className="flex justify-between text-base font-bold">
                        <span>TOTAL:</span>
                        <span>{formatCurrency(sale.total)}</span>
                    </div>
                </div>

                <div className="border-b border-dashed border-black my-2" />

                {/* Payment Info */}
                <div className="flex justify-between mb-3">
                    <span>Payment Method:</span>
                    <span className="font-bold">{sale.paymentType}</span>
                </div>

                {/* Footer */}
                <div className="text-center mt-4 pt-2 border-t border-dashed border-black">
                    <div className="font-bold">Thank you for your purchase!</div>
                    <div className="text-xs mt-1">Please keep this receipt for your records</div>
                    <div className="text-xs mt-2 text-gray-500">
                        Powered by POS & IMS
                    </div>
                </div>
            </div>
        )
    }
)

SaleReceipt.displayName = 'SaleReceipt'
