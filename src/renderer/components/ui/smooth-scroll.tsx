// Smooth Scroll Component
import React, { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

interface SmoothScrollProps {
    children: React.ReactNode
}

export function SmoothScroll({ children }: SmoothScrollProps) {
    const location = useLocation()
    const scrollContainerRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTo({
                top: 0,
                behavior: 'smooth'
            })
        }
    }, [location.pathname])

    return (
        <div ref={scrollContainerRef} style={{ scrollBehavior: 'smooth' }}>
            {children}
        </div>
    )
}