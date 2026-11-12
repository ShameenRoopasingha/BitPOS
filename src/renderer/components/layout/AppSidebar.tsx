// Application Sidebar Navigation
import React from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
    LayoutDashboard,
    ShoppingCart,
    Users,
    Package,
    Warehouse,
    Truck,
    UserCog,
    BarChart3,
    Settings,
    Store,
    LogOut,
} from 'lucide-react'
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/renderer/components/ui/sidebar'
import { useAppDispatch, useAppSelector } from '@/renderer/store/hooks'
import { logout } from '@/renderer/store/slices/authSlice'

const generalNavItems = [
    { title: 'Dashboard', icon: LayoutDashboard, path: '/', roles: ['SHOP_OWNER', 'SALES_ADMIN', 'CASHIER', 'SELLER'] },
]

const operationNavItems = [
    { title: 'Sales', icon: ShoppingCart, path: '/sales', roles: ['SHOP_OWNER', 'SALES_ADMIN', 'CASHIER', 'SELLER'] },
    { title: 'Inventory', icon: Warehouse, path: '/inventory', roles: ['SHOP_OWNER', 'SALES_ADMIN'] },
    { title: 'Customers', icon: Users, path: '/customers', roles: ['SHOP_OWNER', 'SALES_ADMIN', 'CASHIER', 'SELLER'] },
    { title: 'Suppliers', icon: Truck, path: '/suppliers', roles: ['SHOP_OWNER', 'SALES_ADMIN', 'CASHIER', 'SELLER'] },
]

const adminNavItems = [
    { title: 'Reports', icon: BarChart3, path: '/reports', roles: ['SHOP_OWNER', 'SALES_ADMIN', 'CASHIER'] },
    { title: 'Users', icon: UserCog, path: '/users', roles: ['SHOP_OWNER'] },
]

type NavItem = {
    title: string
    icon: React.ElementType
    path: string
    roles: string[]
}

export function AppSidebar() {
    const location = useLocation()
    const navigate = useNavigate()
    const dispatch = useAppDispatch()
    const user = useAppSelector((state) => state.auth.user)
    const { businessName } = useAppSelector((state) => state.settings)

    const userRole = user?.role || 'SELLER'

    const filterByRole = (items: NavItem[]) => {
        return items.filter((item) => item.roles.includes(userRole))
    }

    const isActive = (path: string) => {
        if (path === '/') return location.pathname === '/'
        return location.pathname.startsWith(path)
    }

    const handleLogout = () => {
        dispatch(logout())
        navigate('/login')
    }

    return (
        <Sidebar collapsible="icon">
            <SidebarHeader className="border-b border-sidebar-border">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" className="cursor-default hover:bg-transparent">
                            <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-background text-foreground border-foreground border">
                                <Store className="size-4" />
                            </div>
                            <div className="flex flex-col gap-0.5 leading-none">
                                <span className="font-semibold">{businessName || 'POS & IMS'}</span>
                                <span className="text-xs text-muted-foreground">{userRole.replace('_', ' ')}</span>
                            </div>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent>
                {/* Operations Section (Top Priority) */}
                <SidebarGroup>
                    <SidebarGroupLabel>Operations</SidebarGroupLabel>
                    <SidebarGroupContent>
                        <SidebarMenu>
                            {filterByRole(operationNavItems).map((item) => (
                                <SidebarMenuItem key={item.path}>
                                    <SidebarMenuButton
                                        onClick={() => navigate(item.path)}
                                        isActive={isActive(item.path)}
                                        tooltip={item.title}
                                    >
                                        <item.icon className="size-4" />
                                        <span>{item.title}</span>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            ))}
                        </SidebarMenu>
                    </SidebarGroupContent>
                </SidebarGroup>

                {/* General Section */}
                <SidebarGroup>
                    <SidebarGroupLabel>General</SidebarGroupLabel>
                    <SidebarGroupContent>
                        <SidebarMenu>
                            {filterByRole(generalNavItems).map((item) => (
                                <SidebarMenuItem key={item.path}>
                                    <SidebarMenuButton
                                        onClick={() => navigate(item.path)}
                                        isActive={isActive(item.path)}
                                        tooltip={item.title}
                                    >
                                        <item.icon className="size-4" />
                                        <span>{item.title}</span>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            ))}
                        </SidebarMenu>
                    </SidebarGroupContent>
                </SidebarGroup>

                {/* Admin Section */}
                {filterByRole(adminNavItems).length > 0 && (
                    <SidebarGroup>
                        <SidebarGroupLabel>Administration</SidebarGroupLabel>
                        <SidebarGroupContent>
                            <SidebarMenu>
                                {filterByRole(adminNavItems).map((item) => (
                                    <SidebarMenuItem key={item.path}>
                                        <SidebarMenuButton
                                            onClick={() => navigate(item.path)}
                                            isActive={isActive(item.path)}
                                            tooltip={item.title}
                                        >
                                            <item.icon className="size-4" />
                                            <span>{item.title}</span>
                                        </SidebarMenuButton>
                                    </SidebarMenuItem>
                                ))}
                            </SidebarMenu>
                        </SidebarGroupContent>
                    </SidebarGroup>
                )}
            </SidebarContent>

            <SidebarFooter className="border-t border-sidebar-border">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <div className="flex items-center justify-between px-2 py-2 gap-2">
                            <div className="flex flex-col gap-0.5 min-w-0 overflow-hidden">
                                <span className="text-sm font-medium truncate">{user?.name}</span>
                                <span className="text-xs text-muted-foreground truncate">{user?.email}</span>
                            </div>
                            <button
                                onClick={handleLogout}
                                className="p-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground rounded-md transition-colors"
                                title="Sign Out"
                            >
                                <LogOut className="size-4" />
                            </button>
                        </div>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarFooter>
        </Sidebar>
    )
}
