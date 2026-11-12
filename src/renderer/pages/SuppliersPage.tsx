// Suppliers Page - Supplier Management with CRUD operations
import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { ColumnDef } from '@tanstack/react-table'
import { Plus, Pencil, Trash2, Building, Eye, EyeOff, AlertCircle } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/renderer/components/ui/card'
import { Button } from '@/renderer/components/ui/button'
import { Input } from '@/renderer/components/ui/input'
import { Label } from '@/renderer/components/ui/label'
import { Badge } from '@/renderer/components/ui/badge'
import { Separator } from '@/renderer/components/ui/separator'
import { ScrollArea } from '@/renderer/components/ui/scroll-area'
import { DataTable } from '@/renderer/components/ui/data-table'
import { useAppSelector, useAppDispatch } from '@/renderer/store/hooks'
import { setPageHeader } from '@/renderer/store/slices/uiSlice'
import { toast } from 'react-toastify'
import type { Supplier } from '@/shared/types'
import { TierGate } from '@/renderer/components/TierGate'
import { SpotlightCard } from '@/renderer/components/ui/spotlight-card'
import { SpringModal } from '@/renderer/components/ui/spring-modal'

// Form state for create/edit
interface SupplierForm {
    name: string
    company: string
    contactName: string
    email: string
    phone: string
    address: string
    notes: string
    isActive: boolean
}

const initialFormState: SupplierForm = {
    name: '',
    company: '',
    contactName: '',
    email: '',
    phone: '',
    address: '',
    notes: '',
    isActive: true,
}

export function SuppliersPage() {
    const dispatch = useAppDispatch()
    const [suppliers, setSuppliers] = useState<Supplier[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [showModal, setShowModal] = useState(false)
    const [showDeleteModal, setShowDeleteModal] = useState(false)
    const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null)
    const [deletingSupplier, setDeletingSupplier] = useState<Supplier | null>(null)
    const [formData, setFormData] = useState<SupplierForm>(initialFormState)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [formErrors, setFormErrors] = useState<Partial<SupplierForm>>({})

    useEffect(() => {
        loadSuppliers()
    }, [])

    useEffect(() => {
        dispatch(setPageHeader({
            title: 'Suppliers',
            subtitle: `Manage your supplier database • ${suppliers.length} suppliers`,
            iconName: 'Building'
        }))
    }, [dispatch, suppliers.length])

    const loadSuppliers = async () => {
        setIsLoading(true)
        try {
            const result = await window.electronAPI.suppliers.getAll()
            if (result.success) {
                setSuppliers(result.data || [])
            }
        } catch (error) {
            console.error('Failed to load suppliers:', error)
        } finally {
            setIsLoading(false)
        }
    }

    // Open create modal
    const handleCreate = () => {
        setEditingSupplier(null)
        setFormData(initialFormState)
        setFormErrors({})
        setShowModal(true)
    }

    // Open edit modal
    const handleEdit = (supplier: Supplier) => {
        setEditingSupplier(supplier)
        setFormData({
            name: supplier.name,
            company: supplier.company || '',
            contactName: supplier.contactName || '',
            email: supplier.email || '',
            phone: supplier.phone || '',
            address: supplier.address || '',
            notes: supplier.notes || '',
            isActive: supplier.isActive,
        })
        setFormErrors({})
        setShowModal(true)
    }

    // Open delete confirmation
    const handleDeleteClick = (supplier: Supplier) => {
        setDeletingSupplier(supplier)
        setShowDeleteModal(true)
    }

    // Toggle active status
    const handleToggleActive = async (supplier: Supplier) => {
        try {
            const result = await window.electronAPI.suppliers.update(supplier.id, {
                isActive: !supplier.isActive,
            })
            if (result.success) {
                toast.success(`Supplier ${supplier.isActive ? 'deactivated' : 'activated'}`)
                loadSuppliers()
            } else {
                toast.error(result.error || 'Failed to update supplier')
            }
        } catch (error) {
            toast.error('Failed to update supplier')
        }
    }

    // Validate form
    const validateForm = (): boolean => {
        const errors: Partial<SupplierForm> = {}

        if (!formData.name.trim()) errors.name = 'Name is required'
        if (formData.email && !/^[^@]+@[^@]+\.[^@]+$/.test(formData.email)) errors.email = 'Invalid email'

        setFormErrors(errors)
        return Object.keys(errors).length === 0
    }

    // Submit form (create or update)
    const handleSubmit = async () => {
        if (!validateForm()) return

        setIsSubmitting(true)
        try {
            const supplierData = {
                name: formData.name.trim(),
                company: formData.company.trim() || undefined,
                contactName: formData.contactName.trim() || undefined,
                email: formData.email.trim() || undefined,
                phone: formData.phone.trim() || undefined,
                address: formData.address.trim() || undefined,
                notes: formData.notes.trim() || undefined,
                isActive: formData.isActive,
            }

            let result
            if (editingSupplier) {
                result = await window.electronAPI.suppliers.update(editingSupplier.id, supplierData)
            } else {
                result = await window.electronAPI.suppliers.create(supplierData)
            }

            if (result.success) {
                toast.success(editingSupplier ? 'Supplier updated!' : 'Supplier created!')
                setShowModal(false)
                loadSuppliers()
            } else {
                toast.error(result.error || 'Failed to save supplier')
            }
        } catch (error) {
            toast.error('Failed to save supplier')
        } finally {
            setIsSubmitting(false)
        }
    }

    // Delete supplier
    const handleDelete = async () => {
        if (!deletingSupplier) return

        setIsSubmitting(true)
        try {
            const result = await window.electronAPI.suppliers.delete(deletingSupplier.id)
            if (result.success) {
                toast.error('Supplier deleted!')
                setShowDeleteModal(false)
                setDeletingSupplier(null)
                loadSuppliers()
            } else {
                toast.error(result.error || 'Failed to delete supplier')
            }
        } catch (error) {
            toast.error('Failed to delete supplier')
        } finally {
            setIsSubmitting(false)
        }
    }

    // Table columns
    const columns: ColumnDef<Supplier>[] = useMemo(() => [
        {
            accessorKey: 'name',
            header: 'Supplier Name',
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
            accessorKey: 'company',
            header: 'Company',
            cell: ({ row }) => (
                <span className="text-sm text-muted-foreground">
                    {row.getValue('company') || 'N/A'}
                </span>
            ),
        },
        {
            accessorKey: 'email',
            header: 'Email',
            cell: ({ row }) => (
                <span className="text-sm text-muted-foreground">
                    {row.getValue('email') || 'N/A'}
                </span>
            ),
        },
        {
            accessorKey: 'phone',
            header: 'Phone',
            cell: ({ row }) => (
                <span className="text-sm text-muted-foreground">
                    {row.getValue('phone') || 'N/A'}
                </span>
            ),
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
    ], [])

    return (
        <TierGate requiredTier={['PRO', 'ENTERPRISE']} featureName="Supplier Management">
            <div className="flex flex-col h-[calc(100vh-7rem)] px-2 sm:px-0">
            {/* Suppliers Table */}
            <SpotlightCard className="flex-1 mb-2">
                <CardContent className="h-full flex flex-col p-2 sm:p-4 overflow-hidden">
                    <DataTable
                        columns={columns}
                        data={suppliers}
                        searchKey="name"
                        searchPlaceholder="Search suppliers by name, company..."
                        pageSize={15}
                        actionSlot={
                            <Button onClick={handleCreate} disabled={isLoading} size="sm" className="w-full sm:w-auto">
                                <Plus className="h-4 w-4 mr-2" />
                                Add Supplier
                            </Button>
                        }
                    />
                </CardContent>
            </SpotlightCard>

            {/* Create/Edit Modal */}
            <SpringModal isOpen={showModal} setIsOpen={setShowModal} className="w-[95vw] sm:w-[500px] max-w-full">
                <CardHeader>
                    <CardTitle>
                        {editingSupplier ? 'Edit Supplier' : 'Add New Supplier'}
                    </CardTitle>
                </CardHeader>
                        <CardContent>
                            <ScrollArea className="max-h-[60vh] pr-4">
                                <div className="space-y-4">
                                    {/* Name */}
                                    <div className="space-y-2">
                                        <Label htmlFor="name">Supplier Name *</Label>
                                        <Input
                                            id="name"
                                            value={formData.name}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, name: e.target.value })}
                                            placeholder="Enter supplier name"
                                            className={formErrors.name ? 'border-destructive' : ''}
                                        />
                                        {formErrors.name && (
                                            <p className="text-xs text-destructive">{formErrors.name}</p>
                                        )}
                                    </div>

                                    {/* Company */}
                                    <div className="space-y-2">
                                        <Label htmlFor="company">Company</Label>
                                        <Input
                                            id="company"
                                            value={formData.company}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, company: e.target.value })}
                                            placeholder="Company name"
                                        />
                                    </div>

                                    {/* Contact Name */}
                                    <div className="space-y-2">
                                        <Label htmlFor="contactName">Contact Name</Label>
                                        <Input
                                            id="contactName"
                                            value={formData.contactName}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, contactName: e.target.value })}
                                            placeholder="Contact person name"
                                        />
                                    </div>

                                    {/* Email */}
                                    <div className="space-y-2">
                                        <Label htmlFor="email">Email</Label>
                                        <Input
                                            id="email"
                                            type="email"
                                            value={formData.email}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, email: e.target.value })}
                                            placeholder="contact@supplier.com"
                                            className={formErrors.email ? 'border-destructive' : ''}
                                        />
                                        {formErrors.email && (
                                            <p className="text-xs text-destructive">{formErrors.email}</p>
                                        )}
                                    </div>

                                    {/* Phone */}
                                    <div className="space-y-2">
                                        <Label htmlFor="phone">Phone</Label>
                                        <Input
                                            id="phone"
                                            value={formData.phone}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, phone: e.target.value })}
                                            placeholder="Phone number"
                                        />
                                    </div>

                                    {/* Address */}
                                    <div className="space-y-2">
                                        <Label htmlFor="address">Address</Label>
                                        <textarea
                                            id="address"
                                            value={formData.address}
                                            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setFormData({ ...formData, address: e.target.value })}
                                            placeholder="Supplier address..."
                                            className="w-full min-h-[60px] px-3 py-2 rounded-md border border-input bg-background text-sm resize-none"
                                        />
                                    </div>

                                    {/* Notes */}
                                    <div className="space-y-2">
                                        <Label htmlFor="notes">Notes</Label>
                                        <textarea
                                            id="notes"
                                            value={formData.notes}
                                            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setFormData({ ...formData, notes: e.target.value })}
                                            placeholder="Additional notes..."
                                            className="w-full min-h-[60px] px-3 py-2 rounded-md border border-input bg-background text-sm resize-none"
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
                                            Active
                                        </Label>
                                    </div>
                                </div>
                            </ScrollArea>

                            <Separator className="my-4" />

                            {/* Actions */}
                            <div className="flex justify-end gap-2">
                                <Button
                                    variant="outline"
                                    onClick={() => setShowModal(false)}
                                    disabled={isSubmitting}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    onClick={handleSubmit}
                                    disabled={isSubmitting}
                                >
                                    {isSubmitting ? 'Saving...' : editingSupplier ? 'Update Supplier' : 'Create Supplier'}
                                </Button>
                            </div>
                        </CardContent>
            </SpringModal>

            {/* Delete Confirmation Modal */}
            <SpringModal isOpen={showDeleteModal && deletingSupplier !== null} setIsOpen={setShowDeleteModal} className="w-[95vw] sm:w-[400px] max-w-full">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-destructive">
                        <AlertCircle className="h-5 w-5" />
                        Delete Supplier
                    </CardTitle>
                </CardHeader>
                        <CardContent>
                            <p className="text-sm text-muted-foreground mb-4">
                                Are you sure you want to delete <strong>{deletingSupplier?.name}</strong>?
                                This action cannot be undone.
                            </p>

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
                                    {isSubmitting ? 'Deleting...' : 'Delete Supplier'}
                                </Button>
                            </div>
                        </CardContent>
            </SpringModal>
            </div>
        </TierGate>
    )
}