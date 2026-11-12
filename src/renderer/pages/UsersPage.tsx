// Users Page - User Management with CRUD operations
import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { ColumnDef } from '@tanstack/react-table'
import { Plus, Pencil, Trash2, User as UserIcon, Eye, EyeOff, AlertCircle } from 'lucide-react'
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
import type { User as UserType } from '@/shared/types'
import { TierGate } from '@/renderer/components/TierGate'
import { Lock } from 'lucide-react'
import { SpotlightCard } from '@/renderer/components/ui/spotlight-card'
import { SpringModal } from '@/renderer/components/ui/spring-modal'

// Form state for create/edit
interface UserForm {
    name: string
    email: string
    password: string
    role: string
    isActive: boolean
}

const initialFormState: UserForm = {
    name: '',
    email: '',
    password: '',
    role: 'SELLER',
    isActive: true,
}

export function UsersPage() {
    const dispatch = useAppDispatch()
    const [users, setUsers] = useState<UserType[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [showModal, setShowModal] = useState(false)
    const [showDeleteModal, setShowDeleteModal] = useState(false)
    const [editingUser, setEditingUser] = useState<UserType | null>(null)
    const [deletingUser, setDeletingUser] = useState<UserType | null>(null)
    const [formData, setFormData] = useState<UserForm>(initialFormState)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [formErrors, setFormErrors] = useState<Partial<UserForm>>({})

    useEffect(() => {
        loadUsers()
    }, [])

    useEffect(() => {
        dispatch(setPageHeader({
            title: 'Users',
            subtitle: `Manage system users • ${users.length} users`,
            iconName: 'Users'
        }))
    }, [dispatch, users.length])

    const loadUsers = async () => {
        setIsLoading(true)
        try {
            const result = await window.electronAPI.users.getAll()
            if (result.success) {
                setUsers(result.data || [])
            }
        } catch (error) {
            console.error('Failed to load users:', error)
        } finally {
            setIsLoading(false)
        }
    }

    // Open create modal
    const handleCreate = () => {
        setEditingUser(null)
        setFormData(initialFormState)
        setFormErrors({})
        setShowModal(true)
    }

    // Open edit modal
    const handleEdit = (user: UserType) => {
        setEditingUser(user)
        setFormData({
            name: user.name,
            email: user.email,
            password: '',
            role: user.role,
            isActive: user.isActive,
        })
        setFormErrors({})
        setShowModal(true)
    }

    // Open delete confirmation
    const handleDeleteClick = (user: UserType) => {
        setDeletingUser(user)
        setShowDeleteModal(true)
    }

    // Toggle active status
    const handleToggleActive = async (user: UserType) => {
        try {
            const result = await window.electronAPI.users.update(user.id, {
                isActive: !user.isActive,
            })
            if (result.success) {
                toast.success(`User ${user.isActive ? 'deactivated' : 'activated'}`)
                loadUsers()
            } else {
                toast.error(result.error || 'Failed to update user')
            }
        } catch (error) {
            toast.error('Failed to update user')
        }
    }

    // Validate form
    const validateForm = (): boolean => {
        const errors: Partial<UserForm> = {}

        if (!formData.name.trim()) errors.name = 'Name is required'
        if (!formData.email.trim()) errors.email = 'Email is required'
        else if (!/^[^@]+@[^@]+\.[^@]+$/.test(formData.email)) errors.email = 'Invalid email'
        if (!formData.password && !editingUser) errors.password = 'Password is required'
        if (!formData.role) errors.role = 'Role is required'

        setFormErrors(errors)
        return Object.keys(errors).length === 0
    }

    // Submit form (create or update)
    const handleSubmit = async () => {
        if (!validateForm()) return

        setIsSubmitting(true)
        try {
            const userData = {
                name: formData.name.trim(),
                email: formData.email.trim(),
                password: formData.password || undefined,
                role: formData.role,
                isActive: formData.isActive,
            }

            let result
            if (editingUser) {
                result = await window.electronAPI.users.update(editingUser.id, userData)
            } else {
                result = await window.electronAPI.users.create(userData)
            }

            if (result.success) {
                toast.success(editingUser ? 'User updated!' : 'User created!')
                setShowModal(false)
                loadUsers()
            } else {
                toast.error(result.error || 'Failed to save user')
            }
        } catch (error) {
            toast.error('Failed to save user')
        } finally {
            setIsSubmitting(false)
        }
    }

    // Delete user
    const handleDelete = async () => {
        if (!deletingUser) return

        setIsSubmitting(true)
        try {
            const result = await window.electronAPI.users.delete(deletingUser.id)
            if (result.success) {
                toast.error('User deleted!')
                setShowDeleteModal(false)
                setDeletingUser(null)
                loadUsers()
            } else {
                toast.error(result.error || 'Failed to delete user')
            }
        } catch (error) {
            toast.error('Failed to delete user')
        } finally {
            setIsSubmitting(false)
        }
    }

    // Table columns
    const columns: ColumnDef<UserType>[] = useMemo(() => [
        {
            accessorKey: 'name',
            header: 'User Name',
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
                    {row.getValue('email')}
                </span>
            ),
        },
        {
            accessorKey: 'role',
            header: 'Role',
            cell: ({ row }) => (
                <Badge variant="outline">
                    {row.getValue('role')}
                </Badge>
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
                    {/* Hide delete button for SHOP_OWNER */}
                    {row.original.role !== 'SHOP_OWNER' && (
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
                    )}
                </div>
            ),
        },
    ], [])

    return (
        <div className="flex flex-col h-[calc(100vh-7rem)] px-2 sm:px-0">
            {/* Users Table */}
            <SpotlightCard className="flex-1 mb-2">
                <CardContent className="h-full flex flex-col p-2 sm:p-4 overflow-hidden">
                    <DataTable
                        columns={columns}
                        data={users}
                        searchKey="name"
                        searchPlaceholder="Search users by name, email..."
                        pageSize={15}
                        actionSlot={
                            <TierGate
                                requiredTier={['PRO', 'ENTERPRISE']}
                                fallback={
                                    <Button disabled size="sm" variant="secondary" title="Upgrade to PRO to add more users" className="w-full sm:w-auto">
                                        <Lock className="h-4 w-4 mr-2 text-muted-foreground" />
                                        Add User (Pro)
                                    </Button>
                                }
                            >
                                <Button onClick={handleCreate} disabled={isLoading} size="sm" className="w-full sm:w-auto">
                                    <Plus className="h-4 w-4 mr-2" />
                                    Add User
                                </Button>
                            </TierGate>
                        }
                    />
                </CardContent>
            </SpotlightCard>

            {/* Create/Edit Modal */}
            <SpringModal isOpen={showModal} setIsOpen={setShowModal} className="w-[95vw] sm:w-[500px] max-w-full">
                <CardHeader>
                    <CardTitle>
                        {editingUser ? 'Edit User' : 'Add New User'}
                    </CardTitle>
                </CardHeader>
                        <CardContent>
                            <ScrollArea className="max-h-[60vh] pr-4">
                                <div className="space-y-4">
                                    {/* Name */}
                                    <div className="space-y-2">
                                        <Label htmlFor="name">User Name *</Label>
                                        <Input
                                            id="name"
                                            value={formData.name}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, name: e.target.value })}
                                            placeholder="Enter user name"
                                            className={formErrors.name ? 'border-destructive' : ''}
                                        />
                                        {formErrors.name && (
                                            <p className="text-xs text-destructive">{formErrors.name}</p>
                                        )}
                                    </div>

                                    {/* Email */}
                                    <div className="space-y-2">
                                        <Label htmlFor="email">Email *</Label>
                                        <Input
                                            id="email"
                                            type="email"
                                            value={formData.email}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, email: e.target.value })}
                                            placeholder="user@example.com"
                                            className={formErrors.email ? 'border-destructive' : ''}
                                        />
                                        {formErrors.email && (
                                            <p className="text-xs text-destructive">{formErrors.email}</p>
                                        )}
                                    </div>

                                    {/* Password */}
                                    <div className="space-y-2">
                                        <Label htmlFor="password">Password {editingUser ? '(Leave blank to keep current)' : '* '}</Label>
                                        <Input
                                            id="password"
                                            type="password"
                                            value={formData.password}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFormData({ ...formData, password: e.target.value })}
                                            placeholder={editingUser ? 'Leave blank to keep current' : 'Enter password'}
                                            className={formErrors.password ? 'border-destructive' : ''}
                                        />
                                        {formErrors.password && (
                                            <p className="text-xs text-destructive">{formErrors.password}</p>
                                        )}
                                    </div>

                                    {/* Role */}
                                    <div className="space-y-2">
                                        <Label htmlFor="role">Role *</Label>
                                        <select
                                            id="role"
                                            value={formData.role}
                                            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setFormData({ ...formData, role: e.target.value })}
                                            className={`w-full h-10 px-3 rounded-md border bg-background text-sm ${formErrors.role ? 'border-destructive' : 'border-input'
                                                }`}
                                            disabled={editingUser?.role === 'SHOP_OWNER'} // Can't change SHOP_OWNER role
                                        >
                                            {/* Only show SHOP_OWNER if editing the current SHOP_OWNER */}
                                            {editingUser?.role === 'SHOP_OWNER' && (
                                                <option value="SHOP_OWNER">Shop Owner</option>
                                            )}
                                            <option value="SALES_ADMIN">Sales Admin</option>
                                            <option value="CASHIER">Cashier</option>
                                            <option value="SELLER">Seller</option>
                                        </select>
                                        {editingUser?.role === 'SHOP_OWNER' && (
                                            <p className="text-xs text-muted-foreground">Shop Owner role cannot be changed</p>
                                        )}
                                        {formErrors.role && (
                                            <p className="text-xs text-destructive">{formErrors.role}</p>
                                        )}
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
                                    {isSubmitting ? 'Saving...' : editingUser ? 'Update User' : 'Create User'}
                                </Button>
                            </div>
                        </CardContent>
            </SpringModal>

            {/* Delete Confirmation Modal */}
            <SpringModal isOpen={showDeleteModal && deletingUser !== null} setIsOpen={setShowDeleteModal} className="w-[95vw] sm:w-[400px] max-w-full">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-destructive">
                        <AlertCircle className="h-5 w-5" />
                        Delete User
                    </CardTitle>
                </CardHeader>
                        <CardContent>
                            <p className="text-sm text-muted-foreground mb-4">
                                Are you sure you want to delete <strong>{deletingUser?.name}</strong>?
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
                                    {isSubmitting ? 'Deleting...' : 'Delete User'}
                                </Button>
                            </div>
                        </CardContent>
            </SpringModal>
        </div>
    )
}