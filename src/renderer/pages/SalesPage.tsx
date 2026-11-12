// Sales Page (POS Interface) with Smart Search
import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { ColumnDef } from '@tanstack/react-table'
import {
    Plus, Minus, Trash2, ShoppingCart, CreditCard, DollarSign,
    Smartphone, UserPlus, Percent, Receipt, Pause, Play, X, Package, RefreshCw, RotateCcw
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/renderer/components/ui/card'
import { Button } from '@/renderer/components/ui/button'
import { Input } from '@/renderer/components/ui/input'
import { ScrollArea } from '@/renderer/components/ui/scroll-area'
import { Separator } from '@/renderer/components/ui/separator'
import { Badge } from '@/renderer/components/ui/badge'
import { DataTable } from '@/renderer/components/ui/data-table'
import { SmartSearch } from '@/renderer/components/sales/SmartSearch'
import { SaleReceipt } from '@/renderer/components/SaleReceipt'
import { ReturnsSection } from '@/renderer/components/sales/ReturnsSection'
import { useCurrencyFormatter } from '@/renderer/hooks/useCurrencyFormatter'
import { BarcodeScanner } from '@/renderer/components/ui/barcode-scanner'
import { MobileNumpad } from '@/renderer/components/ui/mobile-numpad'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/renderer/components/ui/dialog'
import { useAppSelector, useAppDispatch } from '@/renderer/store/hooks'
import { fetchProducts } from '@/renderer/store/slices/productsSlice'
import { fetchCustomers } from '@/renderer/store/slices/customersSlice'
import {
    addItem, removeItem, updateQuantity, clearCart,
    setCustomer, setDiscount, setTaxRate, CartItem
} from '@/renderer/store/slices/cartSlice'
import { setPageHeader } from '@/renderer/store/slices/uiSlice'
import { toast } from 'react-toastify'
import type { Product, PaymentType, Customer, Sale } from '@/shared/types'
import { SpotlightCard } from '@/renderer/components/ui/spotlight-card'
import { TierGate } from '@/renderer/components/TierGate'
import { cn } from '@/renderer/lib/utils'
import { motion } from 'framer-motion'

// Held orders interface
interface HeldOrder {
    id: string
    customer: { id: string; name: string } | null
    items: CartItem[]
    subtotal: number
    discount: number
    timestamp: Date
}

export function SalesPage() {
    const dispatch = useAppDispatch()
    const { items: products, isLoading: productsLoading } = useAppSelector((state) => state.products)
    const customers = useAppSelector((state) => state.customers.items)
    const cart = useAppSelector((state) => state.cart)
    const { currency, currencySymbol, autoPrintReceipt, taxRate, businessName, businessAddress, businessPhone } = useAppSelector((state) => state.settings)
    const [discountInput, setDiscountInput] = useState('')
    const [heldOrders, setHeldOrders] = useState<HeldOrder[]>([])
    const [showHeldOrders, setShowHeldOrders] = useState(false)
    const [showReturns, setShowReturns] = useState(false)
    const [isProcessing, setIsProcessing] = useState(false)
    const [lastSale, setLastSale] = useState<Sale | null>(null)
    const [promoCode, setPromoCode] = useState('')
    const [promoApplied, setPromoApplied] = useState<string | null>(null) // Applied promo code
    const [promoLoading, setPromoLoading] = useState(false)
    const [showMobileCart, setShowMobileCart] = useState(false)
    const [isScannerOpen, setIsScannerOpen] = useState(false)
    
    // Numpad state
    const [numpadOpen, setNumpadOpen] = useState(false)
    const [editingProduct, setEditingProduct] = useState<{ id: string, name: string, qty: number } | null>(null)

    const receiptRef = useRef<HTMLDivElement>(null)

    // Print receipt function (silent print via Electron)
    const printReceipt = useCallback(async (sale: Sale) => {
        // Build receipt HTML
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
                    .right { text-align: right; }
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
                <div class="item"><span>Date:</span><span>${new Date(sale.createdAt).toLocaleString()}</span></div>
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
                    <p style="font-size:10px;margin-top:8px;">Powered by ${businessName || 'POS & IMS'}</p>
                </div>
            </body>
            </html>
        `

        // Use Electron silent print API
        try {
            await window.electronAPI.print.receipt(receiptHtml)
        } catch (error) {
            console.error('Print failed:', error)
            toast.error('Failed to print receipt')
        }
    }, [currencySymbol, businessName, businessAddress, businessPhone])

    useEffect(() => {
        dispatch(fetchProducts())
        dispatch(fetchCustomers())
    }, [dispatch])

    // Sync tax rate from settings to cart slice
    useEffect(() => {
        dispatch(setTaxRate(taxRate / 100))
    }, [taxRate, dispatch])

    const [searchQuery, setSearchQuery] = useState('')

    // Active products
    const activeProducts = useMemo(() =>
        products.filter((p) => p.isActive),
        [products]
    )

    // Filtered products for table
    const filteredProducts = useMemo(() => {
        if (!searchQuery.trim()) return activeProducts

        const term = searchQuery.toLowerCase()
        return activeProducts.filter(product =>
            product.name.toLowerCase().includes(term) ||
            product.sku.toLowerCase().includes(term) ||
            product.category?.name.toLowerCase().includes(term)
        )
    }, [activeProducts, searchQuery])

    useEffect(() => {
        dispatch(setPageHeader({
            title: 'Sales',
            subtitle: `POS Interface • ${activeProducts.length} active products`,
            iconName: 'ShoppingCart'
        }))
    }, [dispatch, activeProducts.length])

    // Format currency helper - uses selected currency from settings
    const formatCurrency = useCurrencyFormatter()

    // Handle add to cart
    const handleAddToCart = useCallback((product: Product) => {
        const stock = product.inventory?.quantity ?? 0
        const cartItem = cart.items.find((i) => i.product.id === product.id)
        const currentQty = cartItem?.quantity ?? 0

        if (stock <= 0) {
            toast.error(`${product.name} is out of stock`)
            return
        }

        if (currentQty >= stock) {
            toast.warning(`Only ${stock} units available`)
            return
        }

        dispatch(addItem({ product }))
        toast.success(`Added: ${product.name}`, { autoClose: 1000 })
    }, [cart.items, dispatch])

    // Handle customer selection
    const handleSelectCustomer = useCallback((customer: Customer) => {
        dispatch(setCustomer({ id: customer.id, name: customer.name }))
        toast.success(`Customer: ${customer.name}`, { autoClose: 1500 })
    }, [dispatch])

    // TanStack Table columns for products
    const productColumns: ColumnDef<Product>[] = useMemo(() => [
        {
            accessorKey: 'sku',
            header: 'SKU',
            cell: ({ row }) => (
                <span className="font-mono text-xs text-muted-foreground">
                    {row.getValue('sku')}
                </span>
            ),
        },
        {
            accessorKey: 'name',
            header: 'Product Name',
            cell: ({ row }) => {
                const inCart = cart.items.find((i) => i.product.id === row.original.id)
                return (
                    <div className="flex items-center gap-2">
                        <span className="font-medium">{row.getValue('name')}</span>
                        {inCart && (
                            <Badge variant="default" className="h-5 px-1.5">
                                {inCart.quantity}
                            </Badge>
                        )}
                    </div>
                )
            },
        },
        {
            accessorKey: 'category.name',
            header: 'Category',
            cell: ({ row }) => (
                <Badge variant="outline">
                    {row.original.category?.name || 'Uncategorized'}
                </Badge>
            ),
        },
        {
            accessorKey: 'price',
            header: 'Price',
            cell: ({ row }) => (
                <span className="font-bold text-primary">
                    {formatCurrency(row.getValue('price'))}
                </span>
            ),
        },
        {
            id: 'stock',
            header: 'Stock',
            accessorFn: (row) => row.inventory?.quantity ?? 0,
            cell: ({ row }) => {
                const stock = row.original.inventory?.quantity ?? 0
                const isLow = stock > 0 && stock <= 10
                const isOut = stock <= 0
                return (
                    <Badge variant={isOut ? 'destructive' : isLow ? 'warning' : 'secondary'}>
                        {isOut ? 'Out of Stock' : `${stock} units`}
                    </Badge>
                )
            },
        },
        {
            id: 'actions',
            header: 'Action',
            cell: ({ row }) => {
                const stock = row.original.inventory?.quantity ?? 0
                const isOut = stock <= 0
                return (
                    <Button
                        size="sm"
                        disabled={isOut}
                        onClick={(e) => {
                            e.stopPropagation()
                            handleAddToCart(row.original)
                        }}
                    >
                        <Plus className="h-4 w-4 mr-1" />
                        Add
                    </Button>
                )
            },
        },
    ], [cart.items, formatCurrency, handleAddToCart])

    const handleApplyDiscount = () => {
        const discountValue = parseFloat(discountInput)
        if (!isNaN(discountValue) && discountValue >= 0) {
            dispatch(setDiscount(discountValue))
            setDiscountInput('')
            setPromoApplied(null) // Clear any promo code when manual discount applied
            toast.success(`Discount applied: ${formatCurrency(discountValue)}`)
        }
    }

    const handleApplyPromoCode = async () => {
        if (!promoCode.trim()) return

        setPromoLoading(true)
        try {
            const result = await window.electronAPI.discounts.validate(promoCode.trim(), cart.subtotal)
            if (result.valid && result.discountAmount) {
                dispatch(setDiscount(result.discountAmount))
                setPromoApplied(promoCode.toUpperCase())
                setPromoCode('')
                toast.success(`Promo "${result.discount?.name}" applied: ${formatCurrency(result.discountAmount)} off!`)
            } else {
                toast.error(result.error || 'Invalid promo code')
            }
        } catch (error) {
            toast.error('Failed to validate promo code')
        } finally {
            setPromoLoading(false)
        }
    }

    const handleHoldOrder = () => {
        if (cart.items.length === 0) {
            toast.error('Cart is empty')
            return
        }

        const heldOrder: HeldOrder = {
            id: `HOLD-${Date.now()}`,
            customer: cart.customerId ? { id: cart.customerId, name: cart.customerName || 'Customer' } : null,
            items: [...cart.items],
            subtotal: cart.subtotal,
            discount: cart.discount,
            timestamp: new Date(),
        }

        setHeldOrders((prev) => [...prev, heldOrder])
        dispatch(clearCart())
        toast.info('Order held')
    }

    const handleRecallOrder = (order: HeldOrder) => {
        dispatch(clearCart())
        if (order.customer) {
            dispatch(setCustomer({ id: order.customer.id, name: order.customer.name }))
        }
        order.items.forEach((item) => {
            dispatch(addItem({ product: item.product, quantity: item.quantity }))
        })
        if (order.discount > 0) {
            dispatch(setDiscount(order.discount))
        }
        setHeldOrders((prev) => prev.filter((o) => o.id !== order.id))
        setShowHeldOrders(false)
        toast.success('Order recalled')
    }

    const handleDeleteHeldOrder = (orderId: string) => {
        setHeldOrders((prev) => prev.filter((o) => o.id !== orderId))
        toast.error('Held order deleted')
    }

    const handleCheckout = async (paymentType: PaymentType) => {
        if (cart.items.length === 0) {
            toast.error('Cart is empty')
            return
        }

        setIsProcessing(true)
        try {
            const result = await window.electronAPI.sales.create({
                customerId: cart.customerId ?? undefined,
                items: cart.items.map((item) => ({
                    productId: item.product.id,
                    quantity: item.quantity,
                    price: item.price,
                    discount: item.discount,
                })),
                tax: taxRate / 100, // Use dynamic tax rate from settings
                discount: cart.discount,
                paymentType,
            })

            if (result.success) {
                toast.success(
                    <div>
                        <strong>Sale Complete!</strong>
                        <div className="text-sm">Invoice: {result.data!.saleNumber}</div>
                        <div className="text-sm">Total: {formatCurrency(result.data!.total)}</div>
                    </div>
                )

                // Auto-print receipt if enabled
                if (autoPrintReceipt && result.data) {
                    printReceipt(result.data)
                }

                dispatch(clearCart())
                dispatch(fetchProducts())
            } else {
                toast.error(result.error || 'Failed to process sale')
            }
        } catch (error) {
            toast.error('Failed to process sale')
        } finally {
            setIsProcessing(false)
        }
    }

    const handleScan = (decodedText: string) => {
        // Try to find product by SKU
        const product = activeProducts.find(p => p.sku.toLowerCase() === decodedText.toLowerCase())
        if (product) {
            handleAddToCart(product)
            toast.success(`Added ${product.name}`)
        } else {
            toast.error(`No product found with SKU: ${decodedText}`)
        }
    }

    return (
        <div className="flex flex-col lg:flex-row h-full lg:h-[calc(100vh-8.5rem)] gap-4 pb-2 min-w-0 w-full">
            {/* Products Table Section */}
            <SpotlightCard className="flex-1 overflow-hidden min-w-0">
                <CardContent className="h-full flex flex-col p-4 overflow-hidden min-w-0">
                    {/* Smart Search and Actions */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between mb-4 gap-4">
                    <SmartSearch
                        products={activeProducts}
                        customers={customers}
                        onSelectProduct={handleAddToCart}
                        onSelectCustomer={handleSelectCustomer}
                        onQueryChange={setSearchQuery}
                        value={searchQuery}
                        currencySymbol={currencySymbol}
                        placeholder="Search items or customers... (type to search both)"
                        onScanRequest={() => setIsScannerOpen(true)}
                    />
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => dispatch(fetchProducts())}
                            disabled={productsLoading}
                            className="flex-1 sm:flex-none"
                        >
                            {productsLoading ? (
                                <>
                                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                                    Loading...
                                </>
                            ) : (
                                <>
                                    <RefreshCw className="h-4 w-4 mr-2" />
                                    Refresh
                                </>
                            )}
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setShowReturns(true)}
                            className="flex-1 sm:flex-none"
                        >
                            <RotateCcw className="h-4 w-4 mr-2" />
                            Returns
                        </Button>
                    </div>
                </div>

                {/* Products Table */}
                <div className="flex-1 overflow-auto">
                    <DataTable
                        columns={productColumns}
                        data={filteredProducts}
                        onRowClick={(product) => {
                            const stock = product.inventory?.quantity ?? 0
                            if (stock > 0) {
                                handleAddToCart(product)
                            }
                        }}
                        pageSize={12}
                    />
                </div>
                </CardContent>
            </SpotlightCard>

            {/* Mobile Cart FAB */}
            <Button
                size="lg"
                className={cn(
                    "fixed bottom-6 right-6 h-16 w-16 rounded-full shadow-2xl lg:hidden z-40 transition-all duration-300 p-0 flex items-center justify-center",
                    showMobileCart && "translate-y-32 opacity-0 pointer-events-none"
                )}
                onClick={() => setShowMobileCart(true)}
            >
                <ShoppingCart className="h-6 w-6" />
                {cart.items.length > 0 && (
                    <Badge variant="destructive" className="absolute -top-1 -right-1 h-6 w-6 rounded-full flex items-center justify-center text-xs p-0 border-2 border-background">
                        {cart.items.reduce((sum, i) => sum + i.quantity, 0)}
                    </Badge>
                )}
            </Button>

            {/* Mobile Cart Backdrop */}
            <div 
                className={cn(
                    "fixed inset-0 z-40 bg-background/80 backdrop-blur-sm transition-opacity lg:hidden",
                    showMobileCart ? "opacity-100" : "opacity-0 pointer-events-none"
                )} 
                onClick={() => setShowMobileCart(false)} 
            />

            {/* Cart Section */}
            <SpotlightCard className={cn(
                "flex-shrink-0 flex flex-col transition-transform duration-300 z-50",
                "lg:relative lg:w-[360px] lg:h-full lg:translate-y-0",
                "fixed bottom-0 left-0 right-0 h-[85vh] rounded-t-2xl lg:rounded-2xl rounded-b-none lg:rounded-b-2xl shadow-2xl",
                showMobileCart ? "translate-y-0" : "translate-y-full lg:translate-y-0"
            )}>
                <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <ShoppingCart className="h-5 w-5 hidden lg:block" />
                            {/* Mobile close button */}
                            <Button 
                                variant="ghost" 
                                size="icon" 
                                className="h-8 w-8 lg:hidden -ml-2 text-muted-foreground"
                                onClick={() => setShowMobileCart(false)}
                            >
                                <X className="h-4 w-4" />
                            </Button>
                            Cart
                            {cart.items.length > 0 && (
                                <Badge variant="secondary">
                                    {cart.items.reduce((sum, i) => sum + i.quantity, 0)}
                                </Badge>
                            )}
                        </CardTitle>
                        <div className="flex gap-1">
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={handleHoldOrder}
                                disabled={cart.items.length === 0}
                                title="Hold Order"
                            >
                                <Pause className="h-4 w-4" />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 relative"
                                onClick={() => setShowHeldOrders(!showHeldOrders)}
                                title="Recall Order"
                            >
                                <Play className="h-4 w-4" />
                                {heldOrders.length > 0 && (
                                    <Badge className="absolute -top-1 -right-1 h-4 w-4 p-0 text-xs flex items-center justify-center">
                                        {heldOrders.length}
                                    </Badge>
                                )}
                            </Button>
                        </div>
                    </div>

                    {/* Customer Display */}
                    {cart.customerId ? (
                        <div className="flex items-center justify-between bg-green-500/10 text-green-600 rounded-md px-3 py-2 mt-2">
                            <div className="flex items-center gap-2">
                                <UserPlus className="h-4 w-4" />
                                <span className="text-sm font-medium">{cart.customerName}</span>
                            </div>
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-green-600 hover:text-green-700"
                                onClick={() => dispatch(setCustomer(null))}
                            >
                                <X className="h-3 w-3" />
                            </Button>
                        </div>
                    ) : (
                        <p className="text-xs text-muted-foreground mt-2">
                            💡 Type a customer name in search to assign
                        </p>
                    )}
                </CardHeader>

                <CardContent className="flex-1 flex flex-col p-3 pt-0 overflow-hidden">
                    {/* Held Orders Panel */}
                    {showHeldOrders && heldOrders.length > 0 && (
                        <div className="mb-3 p-2 bg-muted rounded-md">
                            <p className="text-xs font-medium mb-2">Held Orders ({heldOrders.length})</p>
                            <div className="space-y-1 max-h-24 overflow-auto">
                                {heldOrders.map((order) => (
                                    <div
                                        key={order.id}
                                        className="flex items-center justify-between bg-background rounded px-2 py-1"
                                    >
                                        <div className="text-xs truncate flex-1">
                                            <span className="font-medium">
                                                {order.customer?.name || 'Walk-in'}
                                            </span>
                                            <span className="text-muted-foreground ml-2">
                                                {formatCurrency(order.subtotal)}
                                            </span>
                                        </div>
                                        <div className="flex gap-1">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-6 w-6"
                                                onClick={() => handleRecallOrder(order)}
                                            >
                                                <Play className="h-3 w-3" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-6 w-6 text-destructive"
                                                onClick={() => handleDeleteHeldOrder(order.id)}
                                            >
                                                <X className="h-3 w-3" />
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Cart Items */}
                    <ScrollArea className="flex-1 mb-2">
                        {cart.items.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-28 text-muted-foreground">
                                <Receipt className="h-8 w-8 mb-2 opacity-50" />
                                <p className="text-sm">Cart is empty</p>
                            </div>
                        ) : (
                            <div className="space-y-2 pr-2">
                                {cart.items.map((item) => (
                                    <div key={item.product.id} className="flex items-center gap-2 p-2 rounded-lg bg-muted/50">
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-medium truncate">{item.product.name}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {formatCurrency(item.price)} × {item.quantity} = {formatCurrency(item.total)}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <Button
                                                variant="outline"
                                                size="icon"
                                                className="h-6 w-6"
                                                onClick={() => {
                                                    if (item.quantity <= 1) {
                                                        dispatch(removeItem(item.product.id))
                                                    } else {
                                                        dispatch(updateQuantity({ productId: item.product.id, quantity: item.quantity - 1 }))
                                                    }
                                                }}
                                            >
                                                <Minus className="h-3 w-3" />
                                            </Button>
                                            <span 
                                                className="w-10 text-center text-sm font-medium cursor-pointer hover:bg-muted py-1 rounded-md transition-colors"
                                                onClick={() => {
                                                    setEditingProduct({ id: item.product.id, name: item.product.name, qty: item.quantity })
                                                    setNumpadOpen(true)
                                                }}
                                            >
                                                {item.quantity}
                                            </span>
                                            <Button
                                                variant="outline"
                                                size="icon"
                                                className="h-6 w-6"
                                                onClick={() => dispatch(updateQuantity({ productId: item.product.id, quantity: item.quantity + 1 }))}
                                            >
                                                <Plus className="h-3 w-3" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-6 w-6 text-destructive"
                                                onClick={() => dispatch(removeItem(item.product.id))}
                                            >
                                                <Trash2 className="h-3 w-3" />
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </ScrollArea>

                    <Separator className="my-2" />

                    {/* Discount / Promo Code Input */}
                    <div className="space-y-2 mb-3">
                        {/* Manual Discount */}
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <DollarSign className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                    type="number"
                                    placeholder="Manual discount"
                                    value={discountInput}
                                    onChange={(e) => setDiscountInput(e.target.value)}
                                    className="pl-8 h-9 text-sm bg-background border-border"
                                    min="0"
                                    step="0.01"
                                />
                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleApplyDiscount}
                                disabled={!discountInput}
                                className="h-9 px-3 border-border hover:border-primary hover:text-primary font-medium"
                            >
                                <Percent className="h-4 w-4" />
                            </Button>
                        </div>
                        {/* Promo Code */}
                        <TierGate 
                            requiredTier={['PRO', 'ENTERPRISE']} 
                            featureName="Promo Codes"
                            fallback={
                                <div className="flex gap-2">
                                    <Input
                                        type="text"
                                        placeholder="PROMO CODE (PRO)"
                                        disabled
                                        className="h-9 text-xs font-mono uppercase bg-muted/40 border-border/80 text-muted-foreground placeholder:text-muted-foreground/60 cursor-not-allowed"
                                    />
                                    <Button disabled variant="outline" size="sm" className="h-9 px-3 border-border/80 text-muted-foreground text-xs font-medium cursor-not-allowed">
                                        Apply
                                    </Button>
                                </div>
                            }
                        >
                            <div className="flex gap-2">
                                <Input
                                    type="text"
                                    placeholder="Promo code"
                                    value={promoCode}
                                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                                onKeyDown={(e) => e.key === 'Enter' && handleApplyPromoCode()}
                                className="h-9 text-sm font-mono uppercase bg-background border-border"
                            />
                            <Button
                                variant="secondary"
                                size="sm"
                                onClick={handleApplyPromoCode}
                                disabled={!promoCode.trim() || promoLoading}
                                className="h-9 px-3 font-medium"
                            >
                                {promoLoading ? '...' : 'Apply'}
                                </Button>
                            </div>
                        </TierGate>
                    </div>

                    {/* Totals */}
                    <div className="surface-recessed space-y-1.5 p-3 mb-3">
                        <div className="flex justify-between text-xs">
                            <span className="text-muted-foreground">Subtotal</span>
                            <span className="font-mono font-medium tabular-nums">{formatCurrency(cart.subtotal)}</span>
                        </div>
                        <div className="flex justify-between text-xs">
                            <span className="text-muted-foreground">Tax ({taxRate}%)</span>
                            <span className="font-mono font-medium tabular-nums">{formatCurrency(cart.tax)}</span>
                        </div>
                        {cart.discount > 0 && (
                            <div className="flex justify-between text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                                <span className="flex items-center gap-1">
                                    Discount
                                    <button onClick={() => dispatch(setDiscount(0))}>
                                        <X className="h-3 w-3" />
                                    </button>
                                </span>
                                <span className="font-mono tabular-nums">-{formatCurrency(cart.discount)}</span>
                            </div>
                        )}
                        <Separator />
                        <div className="flex justify-between items-baseline pt-1">
                            <span className="font-subheading text-sm font-semibold tracking-tight">Total</span>
                            <span className="font-heading text-xl font-bold text-primary tracking-wide tabular-nums">{formatCurrency(cart.total)}</span>
                        </div>
                    </div>

                    {/* Payment Buttons */}
                    <div className="grid grid-cols-3 gap-2 mt-3">
                        <Button
                            className={`flex-col h-12 gap-1 font-subheading transition-all ${
                                cart.items.length > 0 
                                    ? 'btn-tactile-primary' 
                                    : 'border border-primary/40 bg-primary/10 text-primary dark:bg-primary/15 dark:border-primary/40 dark:text-primary cursor-not-allowed shadow-none'
                            }`}
                            onClick={() => handleCheckout('CASH')}
                            disabled={cart.items.length === 0 || isProcessing}
                        >
                            <DollarSign className="h-4 w-4" />
                            <span className="text-xs font-semibold">Cash</span>
                        </Button>
                        <Button
                            className={`flex-col h-12 gap-1 font-subheading transition-all ${
                                cart.items.length > 0 
                                    ? 'btn-tactile-secondary' 
                                    : 'border border-border bg-secondary/50 text-muted-foreground dark:border-border/60 dark:bg-secondary/30 cursor-not-allowed shadow-none'
                            }`}
                            variant="secondary"
                            onClick={() => handleCheckout('CARD')}
                            disabled={cart.items.length === 0 || isProcessing}
                        >
                            <CreditCard className="h-4 w-4" />
                            <span className="text-xs font-semibold">Card</span>
                        </Button>
                        <Button
                            className={`flex-col h-12 gap-1 font-subheading transition-all ${
                                cart.items.length > 0 
                                    ? 'btn-tactile-secondary' 
                                    : 'border border-border bg-secondary/50 text-muted-foreground dark:border-border/60 dark:bg-secondary/30 cursor-not-allowed shadow-none'
                            }`}
                            variant="secondary"
                            onClick={() => handleCheckout('MOBILE')}
                            disabled={cart.items.length === 0 || isProcessing}
                        >
                            <Smartphone className="h-4 w-4" />
                            <span className="text-xs font-semibold">Mobile</span>
                        </Button>
                    </div>

                    <Button
                        variant="ghost"
                        size="sm"
                        className={`mt-2 h-8 font-medium transition-colors ${
                            cart.items.length > 0
                                ? 'text-destructive hover:bg-destructive/10'
                                : 'text-muted-foreground/60 cursor-not-allowed'
                        }`}
                        onClick={() => {
                            dispatch(clearCart())
                            toast.info('Cart cleared')
                        }}
                        disabled={cart.items.length === 0}
                    >
                        <X className="h-4 w-4 mr-1.5" />
                        Clear Cart
                    </Button>
                </CardContent>
            </SpotlightCard>

            {/* Returns Dialog */}
            <Dialog open={showReturns} onOpenChange={setShowReturns}>
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <RotateCcw className="h-5 w-5" />
                            Process Returns
                        </DialogTitle>
                    </DialogHeader>
                    <ReturnsSection />
                </DialogContent>
            </Dialog>

            <BarcodeScanner 
                isOpen={isScannerOpen} 
                onClose={() => setIsScannerOpen(false)} 
                onScan={handleScan} 
            />

            <MobileNumpad
                isOpen={numpadOpen}
                onClose={() => setNumpadOpen(false)}
                title={`Quantity for ${editingProduct?.name}`}
                initialValue={editingProduct?.qty}
                onSubmit={(val) => {
                    if (editingProduct) {
                        if (val <= 0) {
                            dispatch(removeItem(editingProduct.id))
                        } else {
                            dispatch(updateQuantity({ productId: editingProduct.id, quantity: val }))
                        }
                    }
                }}
            />
        </div>
    )
}
