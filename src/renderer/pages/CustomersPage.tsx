// Customers Page - Customer Management with CRUD operations
import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { ColumnDef } from '@tanstack/react-table'
import { Plus, Pencil, Trash2, User, Eye, EyeOff, AlertCircle } from 'lucide-react'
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
import { fetchCustomers } from '@/renderer/store/slices/customersSlice'
import { toast } from 'react-toastify'
import type { Customer } from '@/shared/types'
import { SpotlightCard } from '@/renderer/components/ui/spotlight-card'
import { SpringModal } from '@/renderer/components/ui/spring-modal'
import { TierGate } from '@/renderer/components/TierGate'

// Form state for create/edit
interface CustomerForm {
    name: string
    email: string
    phone: string
    address: string
    notes: string
    nid: string
    isActive: boolean
}

const initialFormState: CustomerForm = {
    name: '',
    email: '',
    phone: '',
    address: '',
    notes: '',
    nid: '',
    isActive: true,
}

export function CustomersPage() {
    const dispatch = useAppDispatch()
    const customers = useAppSelector((state) => state.customers.items)
    const isLoading = useAppSelector((state) => state.customers.isLoading)
    const [showModal, setShowModal] = useState(false)
    const [showDeleteModal, setShowDeleteModal] = useState(false)
    const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null)
    const [deletingCustomer, setDeletingCustomer] = useState<Customer | null>(null)
    const [formData, setFormData] = useState<CustomerForm>(initialFormState)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [formErrors, setFormErrors] = useState<Partial<CustomerForm>>({})

    useEffect(() => {
        dispatch(fetchCustomers())
    }, [dispatch])

    useEffect(() => {
        dispatch(setPageHeader({
            title: 'Customers',
            subtitle: `Manage your customer database • ${customers.length} customers`,
            iconName: 'Users'
        }))
    }, [dispatch, customers.length])

    const loadCustomers = () => {
        dispatch(fetchCustomers())
    }

    // Open create modal
    const handleCreate = () => {
        setEditingCustomer(null)
        setFormData(initialFormState)
        setFormErrors({})
        setShowModal(true)
    }

    // Open edit modal
    const handleEdit = (customer: Customer) => {
        setEditingCustomer(customer)
        setFormData({
            name: customer.name,
            email: customer.email || '',
            phone: customer.phone || '',
            address: customer.address || '',
            notes: customer.notes || '',
            nid: customer.nid || '',
            isActive: customer.isActive,
        })
        setFormErrors({})
        setShowModal(true)
    }

    // Open delete confirmation
    const handleDeleteClick = (customer: Customer) => {
        setDeletingCustomer(customer)
        setShowDeleteModal(true)
    }

    // Toggle active status
    const handleToggleActive = async (customer: Customer) => {
        try {
            const result = await window.electronAPI.customers.update(customer.id, {
                isActive: !customer.isActive,
            })
            if (result.success) {
                toast.success(`Customer ${customer.isActive ? 'deactivated' : 'activated'}`)
                loadCustomers()
            } else {
                toast.error(result.error || 'Failed to update customer')
            }
        } catch (error) {
            toast.error('Failed to update customer')
        }
    }

    // Validate form
    const validateForm = (): boolean => {
        const errors: Partial<CustomerForm> = {}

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
            const customerData = {
                name: formData.name.trim(),
                email: formData.email.trim() || undefined,
                phone: formData.phone.trim() || undefined,
                address: formData.address.trim() || undefined,
                notes: formData.notes.trim() || undefined,
                nid: formData.nid.trim() || undefined,
                isActive: formData.isActive,
            }

            let result
            if (editingCustomer) {
                result = await window.electronAPI.customers.update(editingCustomer.id, customerData)
            } else {
                result = await window.electronAPI.customers.create(customerData)
            }

            if (result.success) {
                toast.success(editingCustomer ? 'Customer updated!' : 'Customer created!')
                setShowModal(false)
                loadCustomers()
            } else {
                toast.error(result.error || 'Failed to save customer')
            }
        } catch (error) {
            toast.error('Failed to save customer')
        } finally {
            setIsSubmitting(false)
        }
    }

    // Delete customer
    const handleDelete = async () => {
        if (!deletingCustomer) return

        setIsSubmitting(true)
        try {
            const result = await window.electronAPI.customers.delete(deletingCustomer.id)
            if (result.success) {
                toast.error('Customer deleted!')
                setShowDeleteModal(false)
                setDeletingCustomer(null)
                loadCustomers()
            } else {
                toast.error(result.error || 'Failed to delete customer')
            }
        } catch (error) {
            toast.error('Failed to delete customer')
        } finally {
            setIsSubmitting(false)
        }
    }

    // Table columns
    const columns: ColumnDef<Customer>[] = useMemo(() => [
        {
            accessorKey: 'name',
            header: 'Customer Name',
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
        <TierGate requiredTier={['STARTER', 'PRO', 'ENTERPRISE']} featureName="Customer Management">
            <div className="flex flex-col h-[calc(100vh-7rem)] px-2 sm:px-0">
                {/* Customers Table */}
                <SpotlightCard className="flex-1 mb-2">
                    <CardContent className="h-full flex flex-col p-2 sm:p-4 overflow-hidden">
                        <DataTable
                            columns={columns}
                            data={customers}
                            searchKey="name"
                            searchPlaceholder="Search customers by name, email..."
                            pageSize={15}
                            actionSlot={
                                <Button onClick={handleCreate} disabled={isLoading} size="sm" className="w-full sm:w-auto">
                                    <Plus className="h-4 w-4 mr-2" />
                                    Add Customer
                                </Button>
                            }
                        />
                    </CardContent>
                </SpotlightCard>

                {/* Create/Edit Modal */}
                <SpringModal isOpen={showModal} setIsOpen={setShowModal} className="w-[95vw] sm:w-[500px] max-w-full">
                    <CardHeader>
                        <CardTitle>
                            {editingCustomer ? 'Edit Customer' : 'Add New Customer'}
                        </CardTitle>
                    </CardHeader>
                            <CardContent>
                                <ScrollArea className="max-h-[60vh] pr-4">
                                    <div className="space-y-4">
                                        {/* Name */}
                                        <div className="space-y-2">
                                            <Label htmlFor="name">Customer Name *</Label>
                                            <Input
                                                id="name"
                                                value={formData.name}
                                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, name: e.target.value })}
                                                placeholder="Enter customer name"
                                                className={formErrors.name ? 'border-destructive' : ''}
                                            />
                                            {formErrors.name && (
                                                <p className="text-xs text-destructive">{formErrors.name}</p>
                                            )}
                                        </div>

                                        {/* Email */}
                                        <div className="space-y-2">
                                            <Label htmlFor="email">Email</Label>
                                            <Input
                                                id="email"
                                                type="email"
                                                value={formData.email}
                                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, email: e.target.value })}
                                                placeholder="customer@example.com"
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
                                                placeholder="Customer address..."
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

                                        {/* NID */}
                                        <div className="space-y-2">
                                            <Label htmlFor="nid">National ID</Label>
                                            <Input
                                                id="nid"
                                                value={formData.nid}
                                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, nid: e.target.value })}
                                                placeholder="National ID number"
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
                                        {isSubmitting ? 'Saving...' : editingCustomer ? 'Update Customer' : 'Create Customer'}
                                    </Button>
                                </div>
                            </CardContent>
                </SpringModal>

                {/* Delete Confirmation Modal */}
                <SpringModal isOpen={showDeleteModal && deletingCustomer !== null} setIsOpen={setShowDeleteModal} className="w-[95vw] sm:w-[400px] max-w-full">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-destructive">
                            <AlertCircle className="h-5 w-5" />
                            Delete Customer
                        </CardTitle>
                    </CardHeader>
                            <CardContent>
                                <p className="text-sm text-muted-foreground mb-4">
                                    Are you sure you want to delete <strong>{deletingCustomer?.name}</strong>?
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
                                        {isSubmitting ? 'Deleting...' : 'Delete Customer'}
                                    </Button>
                                </div>
                            </CardContent>
                </SpringModal>
            </div>
        </TierGate>
    )
}