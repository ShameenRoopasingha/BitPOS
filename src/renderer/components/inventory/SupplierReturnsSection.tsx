// Supplier Returns Component - Return items to supplier
import React, { useState, useCallback, useEffect } from 'react'
import { Truck, RotateCcw, Package, AlertTriangle, Search } from 'lucide-react'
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
import type { Supplier, Product, CreateSupplierReturnInput } from '@/shared/types'
import { PendingReviewsSection } from './PendingReviewsSection'
import { SupplierReturnHistorySection } from './SupplierReturnHistorySection'

interface ReturnItem {
    product: Product
    quantity: number
    cost: number
    batchNo: string
    selected: boolean
}

const RETURN_REASONS = [
    { value: 'DEFECTIVE', label: 'Defective Product' },
    { value: 'EXPIRED', label: 'Expired Product' },
    { value: 'RECALL', label: 'Product Recall' },
    { value: 'WRONG_SHIPMENT', label: 'Wrong Shipment' },
    { value: 'QUALITY_ISSUE', label: 'Quality Issue' },
    { value: 'DAMAGED', label: 'Damaged on Arrival' },
    { value: 'OTHER', label: 'Other' },
]

export function SupplierReturnsSection() {
    const dispatch = useAppDispatch()
    const [suppliers, setSuppliers] = useState<Supplier[]>([])
    const [selectedSupplier, setSelectedSupplier] = useState<string>('')
    const [supplierProducts, setSupplierProducts] = useState<Product[]>([])
    const [returnItems, setReturnItems] = useState<ReturnItem[]>([])
    const [reason, setReason] = useState<string>('')
    const [creditNoteNo, setCreditNoteNo] = useState('')
    const [isProcessing, setIsProcessing] = useState(false)
    const [searchQuery, setSearchQuery] = useState('')

    const { currencySymbol } = useAppSelector((state) => state.settings)
    const { items: allProducts } = useAppSelector((state) => state.products)
    const formatCurrency = useCurrencyFormatter()

    // Load suppliers
    useEffect(() => {
        window.electronAPI.suppliers.getAll().then((result: { success: boolean, data?: Supplier[] }) => {
            if (result.success && result.data) {
                setSuppliers(result.data.filter((s: Supplier) => s.isActive))
            }
        })
        dispatch(fetchProducts())
    }, [dispatch])

    // Filter products by selected supplier
    useEffect(() => {
        if (selectedSupplier) {
            const products = allProducts.filter(
                (p: Product) => p.supplierId === selectedSupplier && p.isActive
            )
            setSupplierProducts(products)
            setReturnItems([])
        } else {
            setSupplierProducts([])
            setReturnItems([])
        }
    }, [selectedSupplier, allProducts])

    // Add product to return list
    const addProduct = (product: Product) => {
        const existing = returnItems.find(item => item.product.id === product.id)
        if (existing) {
            toast.warning('Product already added')
            return
        }
        setReturnItems(prev => [...prev, {
            product,
            quantity: 1,
            cost: product.cost,
            batchNo: '',
            selected: true,
        }])
    }

    // Update return quantity
    const updateQuantity = (productId: string, qty: number) => {
        setReturnItems(prev => prev.map(item =>
            item.product.id === productId
                ? { ...item, quantity: Math.max(1, qty) }
                : item
        ))
    }

    // Update batch number
    const updateBatchNo = (productId: string, batchNo: string) => {
        setReturnItems(prev => prev.map(item =>
            item.product.id === productId
                ? { ...item, batchNo }
                : item
        ))
    }

    // Remove item
    const removeItem = (productId: string) => {
        setReturnItems(prev => prev.filter(item => item.product.id !== productId))
    }

    // Calculate totals
    const selectedItems = returnItems.filter(item => item.selected)
    const returnTotal = selectedItems.reduce((sum, item) => sum + (item.cost * item.quantity), 0)

    // Process supplier return
    const handleProcessReturn = useCallback(async () => {
        if (!selectedSupplier) {
            toast.error('Please select a supplier')
            return
        }
        if (selectedItems.length === 0) {
            toast.error('Please add items to return')
            return
        }
        if (!reason) {
            toast.error('Please select a reason for return')
            return
        }

        setIsProcessing(true)
        try {
            const returnData: CreateSupplierReturnInput = {
                supplierId: selectedSupplier,
                reason,
                creditNoteNo: creditNoteNo || undefined,
                items: selectedItems.map(item => ({
                    productId: item.product.id,
                    quantity: item.quantity,
                    cost: item.cost,
                    batchNo: item.batchNo || undefined,
                })),
            }

            const result = await window.electronAPI.supplierReturns.create(returnData)

            if (result.success && result.data) {
                toast.success(
                    <div>
                        <strong>Supplier Return Processed!</strong>
                        <div className="text-sm">Return #: {result.data.returnNumber}</div>
                        <div className="text-sm">Total: {formatCurrency(result.data.total)}</div>
                    </div>
                )

                // Refresh products to show updated inventory
                dispatch(fetchProducts())

                // Reset form
                setSelectedSupplier('')
                setReturnItems([])
                setReason('')
                setCreditNoteNo('')
            } else {
                toast.error(result.error || 'Failed to process supplier return')
            }
        } catch (error) {
            toast.error('Error processing supplier return')
            console.error(error)
        } finally {
            setIsProcessing(false)
        }
    }, [selectedSupplier, selectedItems, reason, creditNoteNo, formatCurrency, dispatch])

    // Filter products by search
    const filteredProducts = supplierProducts.filter(p =>
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.sku.toLowerCase().includes(searchQuery.toLowerCase())
    )

    return (
        <div className="space-y-6">
            {/* Pending Reviews Section */}
            <PendingReviewsSection />

            {/* Return History Section */}
            <SupplierReturnHistorySection />

            {/* Supplier Selection */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Truck className="h-5 w-5" />
                        Return to Supplier
                    </CardTitle>
                    <CardDescription>
                        Return defective, expired, or recalled items back to the supplier
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>Select Supplier</Label>
                            <Select value={selectedSupplier} onValueChange={setSelectedSupplier}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Choose a supplier..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {suppliers.map(supplier => (
                                        <SelectItem key={supplier.id} value={supplier.id}>
                                            {supplier.name} {supplier.company && `(${supplier.company})`}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>Reason for Return</Label>
                            <Select value={reason} onValueChange={setReason}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select reason..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {RETURN_REASONS.map(r => (
                                        <SelectItem key={r.value} value={r.value}>
                                            {r.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label>Credit Note Number (optional)</Label>
                        <Input
                            placeholder="Enter credit note number if available"
                            value={creditNoteNo}
                            onChange={(e) => setCreditNoteNo(e.target.value)}
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Product Selection */}
            {selectedSupplier && (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Package className="h-5 w-5" />
                            Select Products to Return
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {/* Search */}
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search products..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-10"
                            />
                        </div>

                        {/* Available Products */}
                        <div className="max-h-48 overflow-y-auto border rounded-lg divide-y">
                            {filteredProducts.length === 0 ? (
                                <p className="p-4 text-center text-muted-foreground">
                                    No products available for this supplier
                                </p>
                            ) : (
                                filteredProducts.map(product => {
                                    const isAdded = returnItems.some(item => item.product.id === product.id)
                                    return (
                                        <div
                                            key={product.id}
                                            className={`flex items-center justify-between p-3 hover:bg-muted/50 ${isAdded ? 'bg-green-50' : ''}`}
                                        >
                                            <div>
                                                <p className="font-medium">{product.name}</p>
                                                <p className="text-sm text-muted-foreground">
                                                    SKU: {product.sku} • Cost: {formatCurrency(product.cost)}
                                                </p>
                                            </div>
                                            <Button
                                                size="sm"
                                                variant={isAdded ? "secondary" : "outline"}
                                                onClick={() => !isAdded && addProduct(product)}
                                                disabled={isAdded}
                                            >
                                                {isAdded ? 'Added' : 'Add'}
                                            </Button>
                                        </div>
                                    )
                                })
                            )}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Return Items List */}
            {returnItems.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5 text-orange-500" />
                            Items to Return
                            <Badge variant="destructive">{returnItems.length}</Badge>
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {returnItems.map(item => (
                            <div
                                key={item.product.id}
                                className="flex items-center gap-4 p-3 border rounded-lg"
                            >
                                <div className="flex-1">
                                    <p className="font-medium">{item.product.name}</p>
                                    <p className="text-sm text-muted-foreground">
                                        SKU: {item.product.sku} • {formatCurrency(item.cost)} each
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Label className="text-sm">Qty:</Label>
                                    <Input
                                        type="number"
                                        min={1}
                                        value={item.quantity}
                                        onChange={(e) => updateQuantity(item.product.id, parseInt(e.target.value) || 1)}
                                        className="w-20"
                                    />
                                </div>
                                <div className="flex items-center gap-2">
                                    <Label className="text-sm">Batch:</Label>
                                    <Input
                                        placeholder="Optional"
                                        value={item.batchNo}
                                        onChange={(e) => updateBatchNo(item.product.id, e.target.value)}
                                        className="w-28"
                                    />
                                </div>
                                <div className="text-right min-w-[80px]">
                                    <p className="font-semibold text-red-600">
                                        {formatCurrency(item.cost * item.quantity)}
                                    </p>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-red-500 hover:text-red-700"
                                    onClick={() => removeItem(item.product.id)}
                                >
                                    ×
                                </Button>
                            </div>
                        ))}

                        <Separator />

                        {/* Summary */}
                        <div className="bg-orange-50 rounded-lg p-4 space-y-2">
                            <div className="flex justify-between text-sm">
                                <span>Items selected:</span>
                                <span>{selectedItems.length}</span>
                            </div>
                            <div className="flex justify-between font-bold text-lg">
                                <span>Total to Return:</span>
                                <span className="text-red-600">{formatCurrency(returnTotal)}</span>
                            </div>
                        </div>

                        {/* Process Button */}
                        <Button
                            className="w-full"
                            size="lg"
                            variant="destructive"
                            onClick={handleProcessReturn}
                            disabled={isProcessing || selectedItems.length === 0 || !reason}
                        >
                            <RotateCcw className="h-4 w-4 mr-2" />
                            {isProcessing ? 'Processing...' : `Return to Supplier (${formatCurrency(returnTotal)})`}
                        </Button>

                        <p className="text-xs text-muted-foreground text-center">
                            ⚠️ This will reduce inventory for the selected items
                        </p>
                    </CardContent>
                </Card>
            )}

            {/* Empty State */}
            {!selectedSupplier && (
                <Card className="border-dashed">
                    <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                        <Truck className="h-12 w-12 text-muted-foreground mb-4" />
                        <h3 className="text-lg font-semibold mb-2">Return Items to Supplier</h3>
                        <p className="text-muted-foreground max-w-md">
                            Select a supplier to start returning defective, expired, or recalled items.
                            Inventory will be reduced for returned products.
                        </p>
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
