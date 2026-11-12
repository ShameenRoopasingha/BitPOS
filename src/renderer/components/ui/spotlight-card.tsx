import React from 'react'
import { Card } from './card'
import { Spotlight } from './spotlight'
import { cn } from '@/renderer/lib/utils'

interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
    children: React.ReactNode;
}

export const SpotlightCard = React.forwardRef<HTMLDivElement, SpotlightCardProps>(({ children, className, ...props }, ref) => (
    <Spotlight className={cn("rounded-2xl cursor-pointer flex flex-col", className)} ref={ref} {...props}>
        <Card className="flex-1 bg-card/85 backdrop-blur-xl border border-border shadow-[0_2px_12px_rgba(0,0,0,0.04)] transition-all hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)] hover:bg-card/95 hover:border-primary/40 overflow-hidden rounded-2xl flex flex-col">
            {children}
        </Card>
    </Spotlight>
))
SpotlightCard.displayName = "SpotlightCard"
