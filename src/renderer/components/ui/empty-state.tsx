import * as React from "react"
import { cn } from "@/renderer/lib/utils"
import { Button } from "./button"
import {
    Package, Users, ShoppingCart, FileText, Inbox,
    Search, AlertCircle, LucideIcon
} from "lucide-react"

interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
    /** Icon to display */
    icon?: LucideIcon
    /** Title text */
    title: string
    /** Description text */
    description?: string
    /** Action button text */
    actionLabel?: string
    /** Action button click handler */
    onAction?: () => void
    /** Size variant */
    size?: "sm" | "default" | "lg"
}

const iconMap = {
    products: Package,
    users: Users,
    cart: ShoppingCart,
    documents: FileText,
    inbox: Inbox,
    search: Search,
    error: AlertCircle,
}

function EmptyState({
    icon: Icon = Inbox,
    title,
    description,
    actionLabel,
    onAction,
    size = "default",
    className,
    ...props
}: EmptyStateProps) {
    const sizeStyles = {
        sm: {
            container: "py-8",
            icon: "h-10 w-10",
            title: "text-sm",
            description: "text-xs",
        },
        default: {
            container: "py-12",
            icon: "h-12 w-12",
            title: "text-base",
            description: "text-sm",
        },
        lg: {
            container: "py-16",
            icon: "h-16 w-16",
            title: "text-lg",
            description: "text-base",
        },
    }

    const styles = sizeStyles[size]

    return (
        <div
            className={cn(
                "flex flex-col items-center justify-center text-center animate-fade-in",
                styles.container,
                className
            )}
            {...props}
        >
            <div className="rounded-full bg-muted p-4 mb-4">
                <Icon className={cn("text-muted-foreground", styles.icon)} />
            </div>
            <h3 className={cn("font-medium text-foreground mb-1", styles.title)}>
                {title}
            </h3>
            {description && (
                <p className={cn("text-muted-foreground max-w-sm", styles.description)}>
                    {description}
                </p>
            )}
            {actionLabel && onAction && (
                <Button
                    onClick={onAction}
                    className="mt-4"
                    size={size === "sm" ? "sm" : "default"}
                >
                    {actionLabel}
                </Button>
            )}
        </div>
    )
}

// Pre-built empty states
function EmptyProducts({ onAction }: { onAction?: () => void }) {
    return (
        <EmptyState
            icon={Package}
            title="No products found"
            description="Get started by adding your first product to the inventory."
            actionLabel="Add Product"
            onAction={onAction}
        />
    )
}

function EmptySearch({ query }: { query?: string }) {
    return (
        <EmptyState
            icon={Search}
            title="No results found"
            description={query ? `No items match "${query}". Try a different search term.` : "Try adjusting your search or filter criteria."}
        />
    )
}

function EmptyCart() {
    return (
        <EmptyState
            icon={ShoppingCart}
            title="Your cart is empty"
            description="Add products to get started with a new sale."
            size="sm"
        />
    )
}

function EmptyNotifications() {
    return (
        <EmptyState
            icon={Inbox}
            title="All caught up!"
            description="No new notifications at the moment."
            size="sm"
        />
    )
}

export {
    EmptyState,
    EmptyProducts,
    EmptySearch,
    EmptyCart,
    EmptyNotifications,
    iconMap
}
