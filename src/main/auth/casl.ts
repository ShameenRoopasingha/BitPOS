// CASL Ability definitions for RBAC
import { AbilityBuilder, PureAbility, AbilityClass } from '@casl/ability'
import type { Role } from '../../shared/types'

// Define action types
type Actions = 'manage' | 'create' | 'read' | 'update' | 'delete'

// Define subject types
type Subjects =
    | 'User'
    | 'Product'
    | 'Category'
    | 'Inventory'
    | 'Sale'
    | 'Customer'
    | 'Supplier'
    | 'Report'
    | 'Notification'
    | 'Dashboard'
    | 'all'

export type AppAbility = PureAbility<[Actions, Subjects]>
const AppAbilityClass = PureAbility as AbilityClass<AppAbility>

export function defineAbilityFor(role: Role): AppAbility {
    const { can, cannot, build } = new AbilityBuilder<AppAbility>(AppAbilityClass)

    switch (role) {
        case 'SHOP_OWNER':
            // Full access to everything
            can('manage', 'all')
            break

        case 'SALES_ADMIN':
            // Can manage most things except users
            can('manage', 'Product')
            can('manage', 'Category')
            can('manage', 'Inventory')
            can('manage', 'Sale')
            can('manage', 'Customer')
            can('manage', 'Supplier')
            can('read', 'Report')
            can('read', 'Dashboard')
            can('read', 'Notification')
            can('update', 'Notification')
            // Cannot manage users
            can('read', 'User')
            cannot('create', 'User')
            cannot('update', 'User')
            cannot('delete', 'User')
            break

        case 'CASHIER':
            // Can process sales, view products, manage own transactions
            can('read', 'Product')
            can('read', 'Category')
            can('read', 'Inventory')
            can('create', 'Sale')
            can('read', 'Sale')
            can('read', 'Customer')
            can('create', 'Customer')
            can('read', 'Dashboard')
            can('read', 'Notification')
            can('update', 'Notification')
            can('read', 'Report') // Can view reports
            can('read', 'Supplier') // Can view suppliers
            // Limited access
            cannot('delete', 'Sale')
            cannot('manage', 'User')
            break

        case 'SELLER':
            // Basic access - view products, create sales
            can('read', 'Product')
            can('read', 'Category')
            can('read', 'Inventory')
            can('create', 'Sale')
            can('read', 'Sale')
            can('read', 'Customer')
            can('create', 'Customer') // Can add customers
            can('read', 'Supplier') // Can view suppliers
            can('read', 'Dashboard')
            can('read', 'Notification')
            // Limited access
            cannot('manage', 'User')
            cannot('read', 'Report')
            break

        default:
            // No permissions
            break
    }

    return build()
}

// Helper to check if a role has at least the specified level
export function hasRoleLevel(userRole: Role, requiredRole: Role): boolean {
    const roleOrder: Role[] = ['SELLER', 'CASHIER', 'SALES_ADMIN', 'SHOP_OWNER']
    const userIndex = roleOrder.indexOf(userRole)
    const requiredIndex = roleOrder.indexOf(requiredRole)
    return userIndex >= requiredIndex
}
