// Items Page - Product Management with CRUD operations
import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { ColumnDef } from '@tanstack/react-table'
import { Plus, Pencil, Trash2, Package, Eye, EyeOff, AlertCircle, Upload, Download, Loader2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/renderer/components/ui/card'
import { Button } from '@/renderer/components/ui/button'
import { useCurrencyFormatter } from '@/renderer/hooks/useCurrencyFormatter'
import { Input } from '@/renderer/components/ui/input'
import { Label } from '@/renderer/components/ui/label'
import { Badge } from '@/renderer/components/ui/badge'
import { Separator } from '@/renderer/components/ui/separator'
import { ScrollArea } from '@/renderer/components/ui/scroll-area'
import { DataTable } from '@/renderer/components/ui/data-table'
import { useAppSelector, useAppDispatch } from '@/renderer/store/hooks'
import { fetchProducts } from '@/renderer/store/slices/productsSlice'
import { setPageHeader } from '@/renderer/store/slices/uiSlice'
import { toast } from 'react-toastify'
import type { Product, Category } from '@/shared/types'
import { SpotlightCard } from '@/renderer/components/ui/spotlight-card'
import { SpringModal } from '@/renderer/components/ui/spring-modal'
import Papa from 'papaparse'

// Form state for create/edit
interface ProductForm {
    name: string
    sku: string
    description: string
    price: string
    cost: string
    categoryId: string
    minStock: string
    sellType: 'PACKAGED' | 'LOOSE'
    unitOfMeasure: 'pcs' | 'kg' | 'g' | 'L' | 'mL'
    isActive: boolean
}

const initialFormState: ProductForm = {
    name: '',
    sku: '',
    description: '',
    price: '',
    cost: '',
    categoryId: '',
    minStock: '10',
    sellType: 'PACKAGED',
    unitOfMeasure: 'pcs',
    isActive: true,
}

export function ItemsPage({ hideHeaderDispatch = false }: { hideHeaderDispatch?: boolean }) {
    const dispatch = useAppDispatch()
    const products = useAppSelector((state) => state.products.items)
    const productsLoading = useAppSelector((state) => state.products.isLoading)
    const { currencySymbol } = useAppSelector((state) => state.settings)
    const [categories, setCategories] = useState<Category[]>([])
    const [showModal, setShowModal] = useState(false)
    const [showDeleteModal, setShowDeleteModal] = useState(false)
    const [editingProduct, setEditingProduct] = useState<Product | null>(null)
    const [deletingProduct, setDeletingProduct] = useState<Product | null>(null)
    const [formData, setFormData] = useState<ProductForm>(initialFormState)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [formErrors, setFormErrors] = useState<Partial<ProductForm>>({})
    const [isImporting, setIsImporting] = useState(false)
    const fileInputRef = React.useRef<HTMLInputElement>(null)

    useEffect(() => {
        dispatch(fetchProducts())
        loadCategories()
    }, [dispatch])



    useEffect(() => {
        if (hideHeaderDispatch) return

        dispatch(setPageHeader({
            title: 'Products',
            subtitle: `Manage your product catalog • ${products.length} items`,
            iconName: 'Package'
        }))
    }, [dispatch, products.length, hideHeaderDispatch])

    const loadCategories = async () => {
        try {
            const result = await window.electronAPI.categories.getAll()
            if (result.success) {
                setCategories(result.data || [])
            }
        } catch (error) {
            console.error('Failed to load categories:', error)
        }
    }

    // Format currency helper - uses selected currency from settings
    const formatCurrency = useCurrencyFormatter()

    // Generate SKU based on category
    const generateSKU = useCallback((categoryId: string) => {
        const category = categories.find(c => c.id === categoryId)
        if (!category) return ''

        // Create prefix from first 3 letters of category name (uppercase)
        const prefix = category.name.slice(0, 3).toUpperCase()

        // Count existing products in this category to get next number
        const categoryProducts = products.filter(p => p.categoryId === categoryId)
        const nextNumber = categoryProducts.length + 1

        // Generate timestamp suffix for uniqueness
        const timestamp = Date.now().toString().slice(-4)

        // Format: PREFIX-0001-XXXX (e.g., ELE-0001-1234)
        return `${prefix}-${String(nextNumber).padStart(4, '0')}-${timestamp}`
    }, [categories, products])

    // Handle category change and auto-generate SKU
    const handleCategoryChange = useCallback((categoryId: string) => {
        setFormData(prev => ({
            ...prev,
            categoryId,
            // Only auto-generate SKU for new products (not editing)
            sku: !editingProduct && categoryId ? generateSKU(categoryId) : prev.sku
        }))
    }, [editingProduct, generateSKU])

    // Open create modal
    const handleCreate = useCallback(() => {
        setEditingProduct(null)
        setFormData(initialFormState)
        setFormErrors({})
        setShowModal(true)
    }, [])



    // Open edit modal
    const handleEdit = (product: Product) => {
        setEditingProduct(product)
        setFormData({
            name: product.name,
            sku: product.sku,
            description: product.description || '',
            price: product.price.toString(),
            cost: product.cost?.toString() || '',
            categoryId: product.categoryId || '',
            minStock: product.inventory?.minStock?.toString() || '10',
            sellType: product.sellType || 'PACKAGED',
            unitOfMeasure: product.unitOfMeasure || 'pcs',
            isActive: product.isActive,
        })
        setFormErrors({})
        setShowModal(true)
    }

    // Open delete confirmation
    const handleDeleteClick = (product: Product) => {
        setDeletingProduct(product)
        setShowDeleteModal(true)
    }

    // Toggle active status
    const handleToggleActive = async (product: Product) => {
        try {
            const result = await window.electronAPI.products.update(product.id, {
                isActive: !product.isActive,
            })
            if (result.success) {
                toast.success(`Product ${product.isActive ? 'deactivated' : 'activated'}`)
                dispatch(fetchProducts())
            } else {
                toast.error(result.error || 'Failed to update product')
            }
        } catch (error) {
            toast.error('Failed to update product')
        }
    }

    // Validate form
    const validateForm = (): boolean => {
        const errors: Partial<ProductForm> = {}

        if (!formData.name.trim()) errors.name = 'Name is required'
        if (!formData.sku.trim()) errors.sku = 'SKU is required'
        if (!formData.price || parseFloat(formData.price) <= 0) errors.price = 'Valid price is required'
        if (!formData.categoryId) errors.categoryId = 'Category is required'

        setFormErrors(errors)
        return Object.keys(errors).length === 0
    }

    // Submit form (create or update)
    const handleSubmit = async () => {
        if (!validateForm()) return

        setIsSubmitting(true)
        try {
            const productData = {
                name: formData.name.trim(),
                sku: formData.sku.trim(),
                description: formData.description.trim() || undefined,
                price: parseFloat(formData.price),
                cost: formData.cost ? parseFloat(formData.cost) : 0,
                categoryId: formData.categoryId,
                minStock: parseInt(formData.minStock) || 10,
                sellType: formData.sellType,
                unitOfMeasure: formData.unitOfMeasure,
                isActive: formData.isActive,
            }

            let result
            if (editingProduct) {
                result = await window.electronAPI.products.update(editingProduct.id, productData)
            } else {
                result = await window.electronAPI.products.create(productData)
            }

            if (result.success) {
                toast.success(editingProduct ? 'Product updated!' : 'Product created!')
                setShowModal(false)
                dispatch(fetchProducts())
            } else {
                toast.error(result.error || 'Failed to save product')
            }
        } catch (error) {
            toast.error('Failed to save product')
        } finally {
            setIsSubmitting(false)
        }
    }

    // Delete product
    const handleDelete = async () => {
        if (!deletingProduct) return

        setIsSubmitting(true)
        try {
            const result = await window.electronAPI.products.delete(deletingProduct.id)
            if (result.success) {
                toast.error('Product deleted!')
                setShowDeleteModal(false)
                setDeletingProduct(null)
                dispatch(fetchProducts())
            } else {
                toast.error(result.error || 'Failed to delete product')
            }
        } catch (error) {
            toast.error('Failed to delete product')
        } finally {
            setIsSubmitting(false)
        }
    }

    // Table columns
    const columns: ColumnDef<Product>[] = useMemo(() => [
        {
            accessorKey: 'sku',
            header: 'SKU',
            cell: ({ row }) => (
                <span className="font-mono text-xs">{row.getValue('sku')}</span>
            ),
        },
        {
            accessorKey: 'name',
            header: 'Product Name',
            cell: ({ row }) => (
                <div className="flex items-center gap-2">
                    <span className="font-medium">{row.getValue('name')}</span>
                    {!row.original.isActive && (
                        <Badge variant="secondary" className="text-xs">Inactive</Badge>
                    )}
                </div>
            ),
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
            accessorKey: 'cost',
            header: 'Cost',
            cell: ({ row }) => (
                <span className="text-muted-foreground">
                    {row.original.cost ? formatCurrency(row.original.cost) : '-'}
                </span>
            ),
        },
        {
            id: 'stock',
            header: 'Stock',
            accessorFn: (row) => row.inventory?.quantity ?? 0,
            cell: ({ row }) => {
                const stock = row.original.inventory?.quantity ?? 0
                const minStock = row.original.inventory?.minStock ?? 10
                const isLow = stock > 0 && stock <= minStock
                const isOut = stock <= 0
                return (
                    <Badge variant={isOut ? 'destructive' : isLow ? 'warning' : 'secondary'}>
                        {stock} units
                    </Badge>
                )
            },
        },
        {
            id: 'actions',
            header: 'Actions',
            cell: ({ row }) => (
                <div className="flex items-center gap-1">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={(e: React.MouseEvent) => {
                            e.stopPropagation()
                            handleEdit(row.original)
                        }}
                        title="Edit"
                    >
                        <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={(e: React.MouseEvent) => {
                            e.stopPropagation()
                            handleToggleActive(row.original)
                        }}
                        title={row.original.isActive ? 'Deactivate' : 'Activate'}
                    >
                        {row.original.isActive ? (
                            <EyeOff className="h-4 w-4" />
                        ) : (
                            <Eye className="h-4 w-4" />
                        )}
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={(e: React.MouseEvent) => {
                            e.stopPropagation()
                            handleDeleteClick(row.original)
                        }}
                        title="Delete"
                    >
                        <Trash2 className="h-4 w-4" />
                    </Button>
                </div>
            ),
        },
    ], [formatCurrency])

    const downloadTemplate = () => {
        const csvContent = "SKU,Name,Description,Price,Cost,Category,MinStock,SellType,UnitOfMeasure\nPROD-001,Example Product,This is an example,19.99,10.00,Electronics,10,PACKAGED,pcs"
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
        const link = document.createElement("a")
        const url = URL.createObjectURL(blob)
        link.setAttribute("href", url)
        link.setAttribute("download", "products_template.csv")
        link.style.visibility = 'hidden'
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
    }

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        setIsImporting(true)
        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: async (results) => {
                const rows = results.data as any[]
                let successCount = 0
                let skipCount = 0
                let importErrors: string[] = []

                const currentCategories = [...categories]
                let categoriesAdded = false

                // Import sequentially to respect SQLite constraints
                for (const row of rows) {
                    const categoryName = row['Category']?.toString().trim()
                    let categoryId = ''
                    
                    if (categoryName) {
                        const matchedCat = currentCategories.find(c => c.name.toLowerCase() === categoryName.toLowerCase())
                        if (matchedCat) {
                            categoryId = matchedCat.id
                        } else {
                            try {
                                const newCatRes = await window.electronAPI.categories.create({ name: categoryName })
                                if (newCatRes.success && newCatRes.data) {
                                    categoryId = newCatRes.data.id
                                    currentCategories.push(newCatRes.data)
                                    categoriesAdded = true
                                } else {
                                    skipCount++
                                    importErrors.push(`Category '${categoryName}' error: ${newCatRes.error}`)
                                    continue
                                }
                            } catch (e: any) {
                                skipCount++
                                importErrors.push(`Category '${categoryName}' exception: ${e?.message || String(e)}`)
                                continue
                            }
                        }
                    } else {
                        skipCount++
                        importErrors.push(`Missing category for row`)
                        continue
                    }

                    const productData = {
                        name: row['Name']?.toString().trim(),
                        sku: row['SKU']?.toString().trim(),
                        description: row['Description']?.toString().trim() || undefined,
                        price: parseFloat(row['Price']) || 0,
                        cost: parseFloat(row['Cost']) || 0,
                        categoryId: categoryId,
                        minStock: parseInt(row['MinStock']) || 10,
                        sellType: (row['SellType']?.toString().trim().toUpperCase() === 'LOOSE') ? 'LOOSE' as const : 'PACKAGED' as const,
                        unitOfMeasure: (row['UnitOfMeasure']?.toString().trim() || 'pcs') as 'pcs' | 'kg' | 'g' | 'L' | 'mL',
                        isActive: true
                    }

                    if (!productData.name || !productData.sku || productData.price <= 0) {
                        skipCount++
                        importErrors.push(`Missing required fields or invalid price for SKU: ${productData.sku}`)
                        continue
                    }

                    try {
                        const res = await window.electronAPI.products.create(productData)
                        if (res.success) {
                            successCount++
                        } else {
                            skipCount++
                            importErrors.push(`Product '${productData.name}' error: ${res.error}`)
                        }
                    } catch (e: any) {
                        skipCount++
                        importErrors.push(`Product '${productData.name}' exception: ${e?.message || String(e)}`)
                    }
                }

                setIsImporting(false)
                if (fileInputRef.current) fileInputRef.current.value = ''
                
                if (categoriesAdded) {
                    loadCategories()
                }

                if (successCount > 0) {
                    toast.success(`Import complete! Added: ${successCount}. Skipped: ${skipCount}.`)
                    setShowModal(false)
                    dispatch(fetchProducts())
                } else if (skipCount > 0) {
                    const firstFewErrors = importErrors.slice(0, 3).join(' | ')
                    toast.error(`Import failed. All ${skipCount} products skipped. Errors: ${firstFewErrors}`)
                } else {
                    toast.info('No products found in the CSV.')
                }
            },
            error: (err) => {
                setIsImporting(false)
                toast.error(`Error parsing CSV: ${err.message}`)
                if (fileInputRef.current) fileInputRef.current.value = ''
            }
        })
    }

    return (
        <div className="flex flex-col h-full px-2 sm:px-0 min-w-0 overflow-hidden">
            <input 
                type="file" 
                accept=".csv" 
                ref={fileInputRef} 
                style={{ display: 'none' }} 
                onChange={handleFileUpload} 
            />

            {/* Products Table */}
            <SpotlightCard className="flex-1 mb-2 min-w-0 overflow-hidden">
                <CardContent className="h-full p-2 sm:p-4 flex flex-col min-w-0 overflow-hidden">
                    <DataTable
                        columns={columns}
                        data={products}
                        searchKey="name"
                        searchPlaceholder="Search products by name, SKU..."
                        pageSize={15}
                        actionSlot={
                            <Button 
                                onClick={handleCreate} 
                                disabled={productsLoading || isImporting} 
                                size="sm" 
                                className="w-full sm:w-auto"
                            >
                                <Plus className="h-4 w-4 mr-2" />
                                Add Product
                            </Button>
                        }
                    />
                </CardContent>
            </SpotlightCard>

            {/* Create/Edit Modal */}
            <SpringModal isOpen={showModal} setIsOpen={setShowModal} className="w-[95vw] sm:w-[500px] max-w-full">
                <CardHeader>
                    <CardTitle>
                        {editingProduct ? 'Edit Product' : 'Add New Product'}
                    </CardTitle>
                </CardHeader>
                        <CardContent>
                            <ScrollArea className="h-[65vh] pr-4">
                                <div className="space-y-4 pb-4">
                                    {/* Name */}
                                    <div className="space-y-2">
                                        <Label htmlFor="name">Product Name *</Label>
                                        <Input
                                            id="name"
                                            value={formData.name}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, name: e.target.value })}
                                            placeholder="Enter product name"
                                            className={formErrors.name ? 'border-destructive' : ''}
                                        />
                                        {formErrors.name && (
                                            <p className="text-xs text-destructive">{formErrors.name}</p>
                                        )}
                                    </div>

                                    {/* SKU */}
                                    <div className="space-y-2">
                                        <Label htmlFor="sku">SKU *</Label>
                                        <Input
                                            id="sku"
                                            value={formData.sku}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, sku: e.target.value.toUpperCase() })}
                                            placeholder="e.g., PROD-001"
                                            className={formErrors.sku ? 'border-destructive' : ''}
                                        />
                                        {formErrors.sku && (
                                            <p className="text-xs text-destructive">{formErrors.sku}</p>
                                        )}
                                    </div>

                                    {/* Category */}
                                    <div className="space-y-2">
                                        <Label htmlFor="category">Category *</Label>
                                        <select
                                            id="category"
                                            value={formData.categoryId}
                                            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => handleCategoryChange(e.target.value)}
                                            className={`w-full h-10 px-3 rounded-md border bg-background text-sm ${formErrors.categoryId ? 'border-destructive' : 'border-input'
                                                }`}
                                        >
                                            <option value="">Select category</option>
                                            {categories.map((cat) => (
                                                <option key={cat.id} value={cat.id}>
                                                    {cat.name}
                                                </option>
                                            ))}
                                        </select>
                                        {formErrors.categoryId && (
                                            <p className="text-xs text-destructive">{formErrors.categoryId}</p>
                                        )}
                                    </div>

                                    {/* Price & Cost */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="price">Selling Price *</Label>
                                            <Input
                                                id="price"
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                value={formData.price}
                                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, price: e.target.value })}
                                                placeholder="0.00"
                                                className={formErrors.price ? 'border-destructive' : ''}
                                            />
                                            {formErrors.price && (
                                                <p className="text-xs text-destructive">{formErrors.price}</p>
                                            )}
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="cost">Cost Price</Label>
                                            <Input
                                                id="cost"
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                value={formData.cost}
                                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, cost: e.target.value })}
                                                placeholder="0.00"
                                            />
                                        </div>
                                    </div>

                                    {/* Min Stock Level */}
                                    <div className="space-y-2">
                                        <Label htmlFor="minStock">Min Stock Level</Label>
                                        <Input
                                            id="minStock"
                                            type="number"
                                            min="0"
                                            value={formData.minStock}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, minStock: e.target.value })}
                                            placeholder="10"
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            Alert when stock falls below this level
                                        </p>
                                    </div>

                                    {/* Sell Type & Unit of Measure */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="sellType">Sell Type</Label>
                                            <select
                                                id="sellType"
                                                value={formData.sellType}
                                                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setFormData({ ...formData, sellType: e.target.value as 'PACKAGED' | 'LOOSE' })}
                                                className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                                            >
                                                <option value="PACKAGED">Packaged (by count)</option>
                                                <option value="LOOSE">Loose (by weight)</option>
                                            </select>
                                            <p className="text-xs text-muted-foreground">
                                                Packaged: bottles, cans. Loose: bulk items.
                                            </p>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="unitOfMeasure">Unit of Measure</Label>
                                            <select
                                                id="unitOfMeasure"
                                                value={formData.unitOfMeasure}
                                                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setFormData({ ...formData, unitOfMeasure: e.target.value as 'pcs' | 'kg' | 'g' | 'L' | 'mL' })}
                                                className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                                            >
                                                <option value="pcs">Pieces (pcs)</option>
                                                <option value="kg">Kilograms (kg)</option>
                                                <option value="g">Grams (g)</option>
                                                <option value="L">Liters (L)</option>
                                                <option value="mL">Milliliters (mL)</option>
                                            </select>
                                            <p className="text-xs text-muted-foreground">
                                                {formData.sellType === 'LOOSE' ? 'Price will be per unit' : 'For display only'}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Description */}
                                    <div className="space-y-2">
                                        <Label htmlFor="description">Description</Label>
                                        <textarea
                                            id="description"
                                            value={formData.description}
                                            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setFormData({ ...formData, description: e.target.value })}
                                            placeholder="Product description..."
                                            className="w-full min-h-[80px] px-3 py-2 rounded-md border border-input bg-background text-sm resize-none"
                                        />
                                    </div>

                                    {/* Active Status */}
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="checkbox"
                                            id="isActive"
                                            checked={formData.isActive}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, isActive: e.target.checked })}
                                            className="h-4 w-4 rounded border-input"
                                        />
                                        <Label htmlFor="isActive" className="cursor-pointer">
                                            Active (visible in POS)
                                        </Label>
                                    </div>
                                </div>
                            </ScrollArea>

                            <Separator className="my-4" />

                            {/* Actions */}
                            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-4">
                                <div>
                                    {!editingProduct && (
                                        <div className="flex items-center gap-2">
                                            <Button 
                                                variant="secondary" 
                                                size="sm"
                                                onClick={() => fileInputRef.current?.click()} 
                                                disabled={productsLoading || isImporting} 
                                                type="button"
                                                className="bg-primary/10 text-primary hover:bg-primary/20"
                                            >
                                                {isImporting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                                                Import CSV
                                            </Button>
                                            <Button 
                                                variant="ghost" 
                                                size="sm"
                                                onClick={downloadTemplate} 
                                                disabled={productsLoading || isImporting}
                                                type="button" 
                                            >
                                                <Download className="h-4 w-4 mr-2" />
                                                Template
                                            </Button>
                                        </div>
                                    )}
                                </div>
                                <div className="flex justify-end gap-2 w-full sm:w-auto">
                                    <Button
                                        variant="outline"
                                        onClick={() => setShowModal(false)}
                                        disabled={isSubmitting}
                                        type="button"
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        onClick={handleSubmit}
                                        disabled={isSubmitting}
                                        type="button"
                                    >
                                        {isSubmitting ? 'Saving...' : editingProduct ? 'Update Product' : 'Create Product'}
                                    </Button>
                                </div>
                            </div>
                        </CardContent>
            </SpringModal>

            {/* Delete Confirmation Modal */}
            <SpringModal isOpen={showDeleteModal && deletingProduct !== null} setIsOpen={setShowDeleteModal} className="w-[95vw] sm:w-[400px] max-w-full">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-destructive">
                        <AlertCircle className="h-5 w-5" />
                        Delete Product
                    </CardTitle>
                </CardHeader>
                        <CardContent>
                            <p className="text-sm text-muted-foreground mb-4">
                                Are you sure you want to delete <strong>{deletingProduct?.name}</strong>?
                                This action cannot be undone.
                            </p>

                            {deletingProduct?.inventory && (deletingProduct.inventory.quantity ?? 0) > 0 && (
                                <div className="bg-destructive/10 text-destructive rounded-md p-3 mb-4 text-sm">
                                    Warning: This product has {deletingProduct.inventory.quantity} units in stock.
                                </div>
                            )}

                            <div className="flex justify-end gap-2">
                                <Button
                                    variant="outline"
                                    onClick={() => setShowDeleteModal(false)}
                                    disabled={isSubmitting}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    variant="destructive"
                                    onClick={handleDelete}
                                    disabled={isSubmitting}
                                >
                                    {isSubmitting ? 'Deleting...' : 'Delete Product'}
                                </Button>
                            </div>
                        </CardContent>
            </SpringModal>
        </div>
    )
}
