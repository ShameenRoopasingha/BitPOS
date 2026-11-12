import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, ShoppingCart, Package, Settings } from 'lucide-react';
import { cn } from '@/renderer/lib/utils';
import { useAppSelector } from '@/renderer/store/hooks';

export const MobileNavbar = () => {
    const { items } = useAppSelector((state) => state.cart);
    const cartItemCount = items.reduce((sum, item) => sum + item.quantity, 0);

    const navItems = [
        { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
        { path: '/sales', icon: ShoppingCart, label: 'Sales', badge: cartItemCount > 0 ? cartItemCount : undefined },
        { path: '/inventory', icon: Package, label: 'Inventory' },
        { path: '/settings', icon: Settings, label: 'Settings' },
    ];

    return (
        <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-lg border-t border-border pb-safe">
            <nav className="flex justify-around items-center h-16 px-2">
                {navItems.map((item) => (
                    <NavLink
                        key={item.path}
                        to={item.path}
                        className={({ isActive }) =>
                            cn(
                                "relative flex flex-col items-center justify-center w-full h-full space-y-1 transition-colors",
                                isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
                            )
                        }
                    >
                        {({ isActive }) => (
                            <>
                                <div className="relative">
                                    <item.icon className={cn("w-6 h-6 transition-transform", isActive && "scale-110")} strokeWidth={isActive ? 2.5 : 2} />
                                    {item.badge !== undefined && (
                                        <span className="absolute -top-1 -right-2 bg-primary text-primary-foreground text-[10px] font-bold px-1.5 min-w-4 h-4 rounded-full flex items-center justify-center shadow-sm">
                                            {item.badge > 99 ? '99+' : item.badge}
                                        </span>
                                    )}
                                </div>
                                <span className={cn("text-[10px] font-medium", isActive && "font-semibold")}>
                                    {item.label}
                                </span>
                            </>
                        )}
                    </NavLink>
                ))}
            </nav>
        </div>
    );
};
