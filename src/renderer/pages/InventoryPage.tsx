// Inventory & Products Management Page
import React from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/renderer/components/ui/tabs'
import { ItemsPage } from './ItemsPage'
import { setPageHeader } from '@/renderer/store/slices/uiSlice'
import { fetchProducts } from '@/renderer/store/slices/productsSlice'
import { useAppDispatch, useAppSelector } from '@/renderer/store/hooks'
import { ColumnDef } from '@tanstack/react-table'
import { Plus, Pencil, Trash2, Package, Warehouse, History, AlertTriangle, Calendar, CheckCircle2, ChevronRight, Printer, Truck } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/renderer/components/ui/card'
import { Button } from '@/renderer/components/ui/button'
import { Badge } from '@/renderer/components/ui/badge'
import { Input } from '@/renderer/components/ui/input'
import { Label } from '@/renderer/components/ui/label'
import { Separator } from '@/renderer/components/ui/separator'
import { ScrollArea } from '@/renderer/components/ui/scroll-area'
import { DataTable } from '@/renderer/components/ui/data-table'
import { LabelPrintSheet } from '@/renderer/components/labels/BarcodeLabel'
import { toast } from 'react-toastify'
import type { Inventory, InventoryBatch, BatchStatus } from '@/shared/types'
import { format } from 'date-fns'
import { SupplierReturnsSection } from '@/renderer/components/inventory/SupplierReturnsSection'
import { SpotlightCard } from '@/renderer/components/ui/spotlight-card'
import { SpringModal } from '@/renderer/components/ui/spring-modal'
import { TierGate } from '@/renderer/components/TierGate'

interface BatchForm {
    batchNo: string
    quantity: string
    expiryDate: string
    status: BatchStatus
}

const initialBatchForm: BatchForm = {
    batchNo: '',
    quantity: '',
    expiryDate: '',
    status: 'GOOD',
}

function StockManagement({ isActive }: { isActive?: boolean }) {
    const dispatch = useAppDispatch()
    const [inventory, setInventory] = React.useState<Inventory[]>([])
    const [isLoading, setIsLoading] = React.useState(true)
    const [selectedInventory, setSelectedInventory] = React.useState<Inventory | null>(null)
    const [showBatchModal, setShowBatchModal] = React.useState(false)
    const [showDeleteBatchModal, setShowDeleteBatchModal] = React.useState(false)
    const [editingBatch, setEditingBatch] = React.useState<InventoryBatch | null>(null)
    const [deletingBatch, setDeletingBatch] = React.useState<InventoryBatch | null>(null)
    const [processBatch, setProcessBatch] = React.useState<InventoryBatch | null>(null)
    const [processAction, setProcessAction] = React.useState<'DUMP' | 'RETURN'>('DUMP')
    const [processQuantity, setProcessQuantity] = React.useState<number>(0)
    const [processReason, setProcessReason] = React.useState<string>('DEFECTIVE')
    const [formData, setFormData] = React.useState<BatchForm>(initialBatchForm)
    const [isSubmitting, setIsSubmitting] = React.useState(false)

    // Label printing state
    const { autoPrintLabels, currencySymbol } = useAppSelector((state) => state.settings)
    const [printData, setPrintData] = React.useState<{
        sku: string
        productName: string
        quantity: number
        price?: number
    } | null>(null)
    const labelPrintRef = React.useRef<HTMLDivElement>(null)

    // Custom print function using popup window (works in Electron)
    // Uses pre-rendered barcodes from hidden LabelPrintSheet component
    const triggerPrint = React.useCallback(() => {
        if (!printData || !labelPrintRef.current) {
            console.error('No print data or ref')
            return
        }

        // Get pre-rendered content with barcodes already generated
        const printContent = labelPrintRef.current.innerHTML
        console.log('Print content length:', printContent.length)

        const labelWidth = 50 // mm
        const labelHeight = 30 // mm

        const printWindow = window.open('', '_blank', 'width=600,height=800')
        if (!printWindow) {
            toast.error('Could not open print window. Check popup blocker.')
            return
        }

        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Labels - ${printData.sku}</title>
                <style>
                    @page {
                        size: ${labelWidth}mm ${labelHeight}mm;
                        margin: 0;
                    }
                    * {
                        margin: 0;
                        padding: 0;
                        box-sizing: border-box;
                    }
                    body {
                        font-family: Arial, sans-serif;
                        margin: 0;
                        padding: 0;
                        background: white;
                    }
                    .print-container {
                        display: flex;
                        flex-direction: column;
                    }
                    .print-container > div {
                        width: ${labelWidth}mm;
                        height: ${labelHeight}mm;
                        padding: 1.5mm;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: center;
                        page-break-after: always;
                        border-bottom: 1px dashed #ccc;
                    }
                    .print-container > div:last-child {
                        page-break-after: auto;
                    }
                    @media print {
                        .print-container > div {
                            border-bottom: none;
                        }
                    }
                </style>
            </head>
            <body>
                <div class="print-container">
                    ${printContent}
                </div>
                <script>
                    setTimeout(function() {
                        window.print();
                        window.close();
                    }, 300);
                </script>
            </body>
            </html>
        `)
        printWindow.document.close()

        // Clear print data after initiating print
        setTimeout(() => {
            setPrintData(null)
            toast.success('Labels sent to printer!')
        }, 1500)
    }, [printData])

    // Track selected ID in ref to avoid dependency cycle in loadInventory
    const selectedIdRef = React.useRef<string | null>(null)
    React.useEffect(() => {
        if (selectedInventory) selectedIdRef.current = selectedInventory.id
        else selectedIdRef.current = null
    }, [selectedInventory])

    const loadInventory = React.useCallback(async () => {
        setIsLoading(true)
        try {
            const result = await window.electronAPI.inventory.getAllWithDetails()
            if (result.success) {
                setInventory(result.data || [])
                // Use ref to check selection without adding dependency
                if (selectedIdRef.current) {
                    const updated = result.data?.find((i: Inventory) => i.id === selectedIdRef.current)
                    if (updated) setSelectedInventory(updated)
                }
            }
        } catch (error) {
            toast.error('Failed to load inventory')
        } finally {
            setIsLoading(false)
        }
    }, [])

    React.useEffect(() => {
        loadInventory()
    }, [loadInventory])

    // Refresh when tab becomes active (to pick up new products)
    React.useEffect(() => {
        if (isActive) {
            loadInventory()
        }
    }, [isActive])

    // Trigger print when printData is set (only once)
    const hasPrintedRef = React.useRef(false)
    React.useEffect(() => {
        if (printData && !hasPrintedRef.current) {
            hasPrintedRef.current = true
            console.log('Print data set:', printData)
            console.log('Label ref:', labelPrintRef.current)
            // Delay to ensure the component is rendered
            const timer = setTimeout(() => {
                console.log('Calling triggerPrint...')
                triggerPrint()
                // Reset after print completes
                setTimeout(() => {
                    hasPrintedRef.current = false
                }, 2000)
            }, 500)
            return () => clearTimeout(timer)
        }
    }, [printData, triggerPrint])

    const handleAddBatch = (inv: Inventory) => {
        setSelectedInventory(inv)
        setEditingBatch(null)
        setFormData({
            ...initialBatchForm,
            batchNo: `BN-${format(new Date(), 'yyyyMMdd')}-${Math.floor(Math.random() * 1000)}`
        })
        setShowBatchModal(true)
    }

    const handleEditBatch = (batch: InventoryBatch, inv: Inventory) => {
        setSelectedInventory(inv)
        setEditingBatch(batch)
        setFormData({
            batchNo: batch.batchNo,
            quantity: batch.quantity.toString(),
            expiryDate: batch.expiryDate ? batch.expiryDate.split('T')[0] : '',
            status: batch.status,
        })
        setShowBatchModal(true)
    }

    const handleDeleteBatchClick = (batch: InventoryBatch, inv: Inventory) => {
        setSelectedInventory(inv)
        setDeletingBatch(batch)
        setShowDeleteBatchModal(true)
    }

    const handleSubmitBatch = async () => {
        if (!selectedInventory) return
        if (!formData.batchNo || !formData.quantity) {
            toast.error('Please fill required fields')
            return
        }

        setIsSubmitting(true)
        try {
            if (editingBatch) {
                const result = await window.electronAPI.inventory.updateBatch(editingBatch.id, {
                    batchNo: formData.batchNo,
                    quantity: parseInt(formData.quantity),
                    expiryDate: formData.expiryDate || undefined,
                    status: formData.status,
                } as any)

                if (result.success) {
                    toast.success('Batch updated')
                    setShowBatchModal(false)
                    loadInventory()
                    dispatch(fetchProducts())
                } else {
                    toast.error(result.error || 'Failed to update batch')
                }
            } else {
                const result = await window.electronAPI.inventory.updateStock(
                    selectedInventory.productId,
                    parseInt(formData.quantity),
                    {
                        batchNo: formData.batchNo,
                        expiryDate: formData.expiryDate || undefined,
                        status: formData.status,
                        quantity: parseInt(formData.quantity)
                    }
                )

                if (result.success) {
                    toast.success('Stock added successfully')
                    setShowBatchModal(false)
                    loadInventory()
                    dispatch(fetchProducts())

                    // Trigger label printing if enabled
                    if (autoPrintLabels && selectedInventory.product) {
                        setPrintData({
                            sku: selectedInventory.product.sku,
                            productName: selectedInventory.product.name,
                            quantity: parseInt(formData.quantity),
                            price: selectedInventory.product.price,
                        })
                    }
                } else {
                    toast.error(result.error || 'Failed to add stock')
                }
            }
        } catch (error) {
            toast.error('Operation failed')
        } finally {
            setIsSubmitting(false)
        }
    }

    const handleProcessSubmit = async () => {
        if (!processBatch) return
        if (processQuantity <= 0 || processQuantity > processBatch.quantity) {
            toast.error('Invalid quantity')
            return
        }

        setIsSubmitting(true)
        try {
            const result = await window.electronAPI.inventory.processBatchDefect(
                processBatch.id,
                processAction,
                processQuantity,
                processReason
            )
            if (result.success) {
                toast.success(`Batch processed successfully`)
                setProcessBatch(null)
                await loadInventory()
                // Refresh data
                const response = await window.electronAPI.inventory.getStock(selectedInventory!.productId)
                if (response.success && response.data) {
                    setSelectedInventory(response.data)
                }
                dispatch(fetchProducts())
            } else {
                toast.error(result.error || 'Failed to process batch')
            }
        } catch (error) {
            toast.error('Error processing batch')
        } finally {
            setIsSubmitting(false)
        }
    }

    const handleDeleteBatch = async () => {
        if (!deletingBatch) return

        setIsSubmitting(true)
        try {
            const result = await window.electronAPI.inventory.deleteBatch(deletingBatch.id)
            if (result.success) {
                toast.success('Batch deleted')
                setShowDeleteBatchModal(false)
                setDeletingBatch(null)
                loadInventory()
                dispatch(fetchProducts())
            } else {
                toast.error(result.error || 'Failed to delete batch')
            }
        } catch (error) {
            toast.error('Failed to delete batch')
        } finally {
            setIsSubmitting(false)
        }
    }

    const getStatusBadge = (status: BatchStatus) => {
        switch (status) {
            case 'GOOD': return <Badge className="bg-green-500 hover:bg-green-600">Good</Badge>
            case 'EXPIRING_SOON': return <Badge variant="warning">Expiring Soon</Badge>
            case 'EXPIRED': return <Badge variant="destructive">Expired</Badge>
            case 'DEFECTIVE': return <Badge variant="destructive">Defective</Badge>
            case 'OUT_OF_STOCK': return <Badge variant="secondary">Out of Stock</Badge>
            default: return <Badge variant="outline">{status}</Badge>
        }
    }

    const columns: ColumnDef<Inventory>[] = [
        {
            accessorKey: 'product.sku',
            header: 'SKU',
            cell: ({ row }) => <span className="font-mono text-xs">{row.original.product?.sku}</span>,
        },
        {
            accessorKey: 'product.name',
            header: 'Product',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-medium">{row.original.product?.name}</span>
                    <span className="text-xs text-muted-foreground">{row.original.product?.category?.name}</span>
                </div>
            ),
        },
        {
            accessorKey: 'quantity',
            header: 'Total Stock',
            cell: ({ row }) => {
                const qty = row.original.quantity
                const min = row.original.minStock
                const isLow = qty <= min && qty > 0
                const isOut = qty <= 0
                return (
                    <div className="flex items-center bg-muted/50 p-1 rounded-lg overflow-x-auto w-full md:w-auto shrink-0">
                        <span className={`font-bold ${isOut ? 'text-destructive' : isLow ? 'text-orange-500' : 'text-green-600'}`}>
                            {qty}
                        </span>
                        {isOut && <AlertTriangle className="h-4 w-4 text-destructive" />}
                        {isLow && <AlertTriangle className="h-4 w-4 text-orange-500" />}
                    </div>
                )
            },
        },
        {
            id: 'batches',
            header: 'Batches',
            cell: ({ row }) => (
                <div className="flex items-center gap-1 overflow-x-auto max-w-[200px] no-scrollbar">
                    {row.original.batches?.slice(0, 3).map((b) => (
                        <div key={b.id} title={`${b.batchNo}: ${b.quantity} (Exp: ${b.expiryDate ? format(new Date(b.expiryDate), 'MMM d, yyyy') : 'No Expiry'})`}>
                            {getStatusBadge(b.status)}
                        </div>
                    ))}
                    {(row.original.batches?.length ?? 0) > 3 && (
                        <span className="text-xs text-muted-foreground">+{row.original.batches!.length - 3} more</span>
                    )}
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            cell: ({ row }) => (
                <div className="flex items-center gap-2">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedInventory(row.original)}
                        className="h-8 gap-1"
                    >
                        <History className="h-4 w-4" />
                        Details
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleAddBatch(row.original)}
                        className="h-8 gap-1"
                    >
                        <Plus className="h-4 w-4" />
                        Restock
                    </Button>
                </div>
            ),
        },
    ]

    if (isLoading && inventory.length === 0) {
        return <div className="flex-1 flex items-center justify-center">Loading stock data...</div>
    }

    return (
        <>
            {/* Hidden print sheet for labels */}
            <div style={{ display: 'none' }}>
                {printData && (
                    <LabelPrintSheet
                        ref={labelPrintRef}
                        sku={printData.sku}
                        productName={printData.productName}
                        quantity={printData.quantity}
                        showPrice={true}
                        price={printData.price}
                        currencySymbol={currencySymbol}
                    />
                )}
            </div>

            {/* Main Content Area */}
            <div className="flex-1 overflow-hidden px-2 sm:px-0">
                <div className="h-full grid grid-cols-1 lg:grid-cols-3 gap-2 sm:gap-4 lg:gap-6">
                    {/* Main Inventory Table */}
                    <SpotlightCard className={`${selectedInventory ? 'lg:col-span-2' : 'lg:col-span-3'} transition-all overflow-hidden flex flex-col`}>
                        <CardContent className="h-full flex flex-col p-2 sm:p-4 overflow-hidden">
                            <DataTable
                                columns={columns}
                                data={inventory}
                                searchKey="name"
                                searchPlaceholder="Filter products..."
                                pageSize={12}
                            />
                        </CardContent>
                    </SpotlightCard>

                    {/* Batch Details Sidebar */}
                    {selectedInventory && (
                        <Card className="flex flex-col h-full border-l bg-muted/30">
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <div className="space-y-1">
                                    <CardTitle className="text-lg font-bold truncate max-w-[200px]">
                                        {selectedInventory.product?.name}
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        SKU: {selectedInventory.product?.sku}
                                    </CardDescription>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 rounded-full"
                                    onClick={() => setSelectedInventory(null)}
                                >
                                    <ChevronRight className="h-4 w-4" />
                                </Button>
                            </CardHeader>
                            <CardContent className="flex-1 flex flex-col p-4 gap-4 overflow-hidden">
                                <div className="grid grid-cols-2 gap-2">
                                    <div className="p-3 rounded-lg bg-background border flex flex-col gap-1 shadow-sm">
                                        <span className="text-[10px] uppercase font-bold text-muted-foreground">Total Stock</span>
                                        <span className="text-2xl font-bold tracking-tight">{selectedInventory.quantity}</span>
                                    </div>
                                    <div className="p-3 rounded-lg bg-background border flex flex-col gap-1 shadow-sm">
                                        <span className="text-[10px] uppercase font-bold text-muted-foreground">Min Stock</span>
                                        <span className="text-2xl font-bold tracking-tight text-muted-foreground">{selectedInventory.minStock}</span>
                                    </div>
                                </div>

                                <Separator />

                                <div className="flex items-center justify-between">
                                    <h3 className="text-sm font-bold flex items-center gap-2">
                                        <History className="h-4 w-4 text-muted-foreground" />
                                        Active Batches
                                    </h3>
                                    <Button
                                        variant="link"
                                        size="sm"
                                        className="h-auto p-0 text-xs gap-1"
                                        onClick={() => handleAddBatch(selectedInventory)}
                                    >
                                        <Plus className="h-3 w-3" />
                                        New
                                    </Button>
                                </div>

                                <ScrollArea className="flex-1 -mx-4">
                                    <div className="px-4 space-y-3 pb-4">
                                        {selectedInventory.batches?.length === 0 ? (
                                            <div className="text-center py-8">
                                                <p className="text-sm text-muted-foreground">No batches added yet</p>
                                            </div>
                                        ) : (
                                            selectedInventory.batches?.map((batch) => (
                                                <div
                                                    key={batch.id}
                                                    className="p-3 rounded-lg border bg-background hover:border-primary/50 transition-colors group relative"
                                                >
                                                    <div className="flex items-center justify-between mb-1">
                                                        <span className="font-mono text-xs font-bold">{batch.batchNo}</span>
                                                        {getStatusBadge(batch.status)}
                                                    </div>
                                                    <div className="flex items-center justify-between">
                                                        <div className="flex flex-col">
                                                            <span className="text-lg font-bold leading-none">{batch.quantity}</span>
                                                            <span className="text-[10px] text-muted-foreground">Quantity</span>
                                                        </div>
                                                        {batch.expiryDate && (
                                                            <div className="flex flex-col items-end">
                                                                <span className="text-[10px] uppercase font-bold text-muted-foreground flex items-center gap-1">
                                                                    <Calendar className="h-3 w-3" />
                                                                    Expires
                                                                </span>
                                                                <span className="text-xs font-medium">
                                                                    {format(new Date(batch.expiryDate), 'MMM d, yyyy')}
                                                                </span>
                                                            </div>
                                                        )}
                                                    </div>

                                                    <div className="absolute inset-0 bg-background/80 backdrop-blur-[1px] opacity-0 group-hover:opacity-100 flex items-center justify-center gap-2 transition-opacity rounded-lg">
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            className="h-8 w-8 p-0"
                                                            onClick={() => handleEditBatch(batch, selectedInventory)}
                                                        >
                                                            <Pencil className="h-4 w-4" />
                                                        </Button>
                                                        {(batch.status === 'DEFECTIVE' || batch.status === 'EXPIRED') && (
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                className="h-8 w-8 p-0 text-orange-500 hover:text-orange-600 border-orange-500/50 hover:bg-orange-50"
                                                                onClick={() => {
                                                                    setProcessBatch(batch)
                                                                    setProcessQuantity(batch.quantity)
                                                                    setProcessReason(batch.status)
                                                                }}
                                                                title="Process Defect/Expiry"
                                                            >
                                                                <Truck className="h-4 w-4" />
                                                            </Button>
                                                        )}
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                                                            onClick={() => handleDeleteBatchClick(batch, selectedInventory)}
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </ScrollArea>

                                <SpringModal isOpen={processBatch !== null} setIsOpen={(open) => !open && setProcessBatch(null)} className="w-[95vw] sm:w-[450px] max-w-full">
                                    <CardHeader>
                                        <CardTitle className="flex items-center gap-2">
                                            <Truck className="h-5 w-5" />
                                            Process Bad Stock
                                        </CardTitle>
                                        <CardDescription>
                                            Dispose of or return items from batch {processBatch?.batchNo}
                                        </CardDescription>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <div className="space-y-2">
                                            <Label>Action</Label>
                                            <div className="flex gap-2">
                                                <Button
                                                    variant={processAction === 'DUMP' ? 'default' : 'outline'}
                                                    className="flex-1"
                                                    onClick={() => setProcessAction('DUMP')}
                                                >
                                                    <Trash2 className="h-4 w-4 mr-2" /> Dump (Dispose)
                                                </Button>
                                                <Button
                                                    variant={processAction === 'RETURN' ? 'default' : 'outline'}
                                                    className="flex-1"
                                                    onClick={() => setProcessAction('RETURN')}
                                                >
                                                    <Truck className="h-4 w-4 mr-2" /> Return to Supplier
                                                </Button>
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Quantity to Process (Max: {processBatch?.quantity})</Label>
                                            <Input
                                                type="number"
                                                value={processQuantity}
                                                onChange={(e) => setProcessQuantity(Number(e.target.value))}
                                                min={1}
                                                max={processBatch?.quantity}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Reason</Label>
                                            <select
                                                value={processReason}
                                                onChange={(e) => setProcessReason(e.target.value)}
                                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                                            >
                                                <option value="DEFECTIVE">Defective / Damaged</option>
                                                <option value="EXPIRED">Expired</option>
                                            </select>
                                        </div>
                                        <div className="flex justify-end gap-2 pt-4">
                                            <Button variant="outline" onClick={() => setProcessBatch(null)} disabled={isSubmitting}>
                                                Cancel
                                            </Button>
                                            <Button onClick={handleProcessSubmit} disabled={isSubmitting}>
                                                {isSubmitting ? 'Processing...' : 'Confirm'}
                                            </Button>
                                        </div>
                                    </CardContent>
                                </SpringModal>
                            </CardContent>
                        </Card>
                    )}
                </div>

                <SpringModal isOpen={showBatchModal} setIsOpen={setShowBatchModal} className="w-[95vw] sm:w-[450px] max-w-full overflow-hidden border-primary/20 shadow-2xl">
                    <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-primary/80 to-primary/40" />
                    <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    {editingBatch ? <Pencil className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
                                    {editingBatch ? 'Edit Stock Batch' : 'Add New Stock Batch'}
                                </CardTitle>
                                <CardDescription>
                                    {editingBatch ? `Updating batch ${editingBatch.batchNo}` : `Adding stock for ${selectedInventory?.product?.name}`}
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="batchNo">Batch Number *</Label>
                                        <Input
                                            id="batchNo"
                                            value={formData.batchNo}
                                            onChange={(e) => setFormData({ ...formData, batchNo: e.target.value })}
                                            className="font-mono text-sm"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="quantity">Quantity *</Label>
                                        <Input
                                            id="quantity"
                                            type="number"
                                            value={formData.quantity}
                                            onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                                            placeholder="0"
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="expiryDate">Expiry Date</Label>
                                        <Input
                                            id="expiryDate"
                                            type="date"
                                            value={formData.expiryDate}
                                            onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="status">Condition Status</Label>
                                        <select
                                            id="status"
                                            value={formData.status}
                                            onChange={(e) => setFormData({ ...formData, status: e.target.value as BatchStatus })}
                                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                                        >
                                            <option value="GOOD">Good / Sellable</option>
                                            <option value="EXPIRING_SOON">Expiring Soon</option>
                                            <option value="EXPIRED">Expired</option>
                                            <option value="DEFECTIVE">Defective</option>
                                            <option value="OUT_OF_STOCK">Out of Stock</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="pt-4 flex justify-end gap-2">
                                    <Button variant="outline" onClick={() => setShowBatchModal(false)} disabled={isSubmitting}>
                                        Cancel
                                    </Button>
                                    <Button onClick={handleSubmitBatch} disabled={isSubmitting} className="gap-2">
                                        {isSubmitting ? 'Saving...' : (editingBatch ? 'Update Batch' : 'Add Stock')}
                                    </Button>
                                </div>
                            </CardContent>
                </SpringModal>

                <SpringModal isOpen={showDeleteBatchModal && deletingBatch !== null} setIsOpen={setShowDeleteBatchModal} className="w-[95vw] sm:w-[400px] max-w-full border-destructive/20">
                    <CardHeader>
                                <CardTitle className="text-destructive flex items-center gap-2">
                                    <AlertTriangle className="h-5 w-5" />
                                    Delete Batch
                                </CardTitle>
                                <CardDescription>
                                    This will permanently remove batch <strong>{deletingBatch?.batchNo}</strong>.
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="p-3 bg-destructive/10 rounded-lg text-destructive text-sm mb-4">
                                    <p>Warning: This will reduce total stock by {deletingBatch?.quantity} units.</p>
                                </div>
                                <div className="flex justify-end gap-2">
                                    <Button variant="outline" onClick={() => setShowDeleteBatchModal(false)} disabled={isSubmitting}>
                                        Cancel
                                    </Button>
                                    <Button variant="destructive" onClick={handleDeleteBatch} disabled={isSubmitting}>
                                        {isSubmitting ? 'Deleting...' : 'Confirm Delete'}
                                    </Button>
                                </div>
                            </CardContent>
                </SpringModal>
            </div>
        </>
    )
}

export function InventoryPage() {
    const dispatch = useAppDispatch()
    const [activeTab, setActiveTab] = React.useState('products')

    React.useEffect(() => {
        dispatch(setPageHeader({
            title: 'Inventory',
            subtitle: activeTab === 'products'
                ? 'Product Catalog • Manage items and categories'
                : activeTab === 'stock'
                    ? 'Stock Management • Monitor and adjust stock levels'
                    : 'Supplier Returns • Return items to suppliers',
            iconName: 'Warehouse'
        }))
    }, [dispatch, activeTab])



    return (
        <div className="flex flex-col h-[calc(100vh-6rem)] min-w-0 overflow-hidden">
            <Tabs
                defaultValue="products"
                value={activeTab}
                onValueChange={setActiveTab}
                className="flex-1 flex flex-col min-w-0 overflow-hidden"
            >
                {/* Header Row: Section Title (left) + Tab Buttons (right) */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4 w-full max-w-full min-w-0">
                    <div className="hidden md:flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-primary/10">
                            {activeTab === 'products' ? (
                                <Package className="h-5 w-5 text-primary" />
                            ) : activeTab === 'stock' ? (
                                <Warehouse className="h-5 w-5 text-primary" />
                            ) : (
                                <Truck className="h-5 w-5 text-primary" />
                            )}
                        </div>
                        <div>
                            <h2 className="text-lg font-semibold">
                                {activeTab === 'products' ? 'Product Catalog' : activeTab === 'stock' ? 'Stock Management' : 'Supplier Returns'}
                            </h2>
                            <p className="text-sm text-muted-foreground">
                                {activeTab === 'products'
                                    ? 'Manage your products, categories, and pricing'
                                    : activeTab === 'stock'
                                        ? 'Monitor and adjust inventory levels across all products'
                                        : 'Return defective, expired, or recalled items to suppliers'}
                            </p>
                        </div>
                    </div>
                    <TabsList className="bg-muted/40 p-1 border flex overflow-x-auto w-full md:w-auto max-w-full shrink-0 touch-pan-x no-scrollbar">
                        <TabsTrigger value="products" className="flex items-center justify-center gap-1.5 sm:gap-2 flex-1 md:flex-none md:w-40 text-[11px] sm:text-sm data-[state=active]:bg-background">
                            <Package className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                            Products
                        </TabsTrigger>
                        <TabsTrigger value="stock" className="flex items-center justify-center gap-1.5 sm:gap-2 flex-1 md:flex-none md:w-40 text-[11px] sm:text-sm data-[state=active]:bg-background">
                            <Warehouse className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                            Stock
                        </TabsTrigger>
                        <TabsTrigger value="supplier-returns" className="flex items-center justify-center gap-1.5 sm:gap-2 flex-1 md:flex-none md:w-40 text-[11px] sm:text-sm data-[state=active]:bg-background">
                            <Truck className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                            Supplier Returns
                        </TabsTrigger>
                    </TabsList>
                </div>

                <TabsContent value="products" className="flex-1 data-[state=active]:flex data-[state=active]:flex-col mt-0 border-0 p-0 overflow-hidden">
                    <ItemsPage hideHeaderDispatch />
                </TabsContent>
                <TabsContent value="stock" className="flex-1 data-[state=active]:flex data-[state=active]:flex-col mt-0 border-0 p-0 overflow-hidden">
                    <StockManagement isActive={activeTab === 'stock'} />
                </TabsContent>
                <TabsContent value="supplier-returns" className="flex-1 data-[state=active]:flex data-[state=active]:flex-col mt-0 border-0 p-0 overflow-auto">
                    <SupplierReturnsSection />
                </TabsContent>
            </Tabs>
        </div>
    )
}
