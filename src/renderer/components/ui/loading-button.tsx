import * as React from "react"
import { Loader2 } from "lucide-react"
import { Button, ButtonProps } from "./button"
import { cn } from "@/renderer/lib/utils"

interface LoadingButtonProps extends ButtonProps {
    /** Whether the button is in loading state */
    loading?: boolean
    /** Text to show when loading (defaults to children) */
    loadingText?: string
}

const LoadingButton = React.forwardRef<HTMLButtonElement, LoadingButtonProps>(
    ({ className, children, loading, loadingText, disabled, ...props }, ref) => {
        return (
            <Button
                ref={ref}
                className={cn("relative", className)}
                disabled={disabled || loading}
                {...props}
            >
                {loading && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                <span className={cn(loading && !loadingText && "opacity-0")}>
                    {loading && loadingText ? loadingText : children}
                </span>
            </Button>
        )
    }
)
LoadingButton.displayName = "LoadingButton"

export { LoadingButton }
