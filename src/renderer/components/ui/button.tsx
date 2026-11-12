import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/renderer/lib/utils"

const buttonVariants = cva(
    "inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none active:scale-[0.98]",
    {
        variants: {
            variant: {
                default: "bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-md disabled:bg-primary/15 disabled:text-primary disabled:border disabled:border-primary/30 dark:disabled:bg-primary/20 dark:disabled:text-primary dark:disabled:border-primary/40",
                destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90 hover:shadow-md disabled:bg-destructive/15 disabled:text-destructive disabled:border disabled:border-destructive/30",
                outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground hover:border-accent-foreground/20 disabled:border-border/80 disabled:text-muted-foreground/60 disabled:bg-muted/30",
                secondary: "bg-secondary text-secondary-foreground border border-border/80 hover:bg-secondary/80 hover:shadow-sm disabled:bg-secondary/60 disabled:text-muted-foreground disabled:border-border/70",
                ghost: "hover:bg-accent hover:text-accent-foreground disabled:text-muted-foreground/50",
                link: "text-primary underline-offset-4 hover:underline disabled:text-muted-foreground/50",
            },
            size: {
                default: "h-10 px-4 py-2",
                sm: "h-9 rounded-md px-3",
                lg: "h-11 rounded-md px-8",
                icon: "h-10 w-10",
            },
        },
        defaultVariants: {
            variant: "default",
            size: "default",
        },
    }
)

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
    asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant, size, asChild = false, ...props }, ref) => {
        const Comp = asChild ? Slot : "button"
        return (
            <Comp
                className={cn(buttonVariants({ variant, size, className }))}
                ref={ref}
                {...props}
            />
        )
    }
)
Button.displayName = "Button"

export { Button, buttonVariants }
