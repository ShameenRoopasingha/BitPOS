// useIdleTimer hook - Detects user inactivity and triggers callback
import { useEffect, useRef, useCallback } from 'react'

interface UseIdleTimerOptions {
    /** Idle timeout in milliseconds */
    timeout: number
    /** Callback when user becomes idle */
    onIdle: () => void
    /** Callback when user becomes active again */
    onActive?: () => void
    /** Whether the timer is enabled */
    enabled?: boolean
    /** Grace period after idle before activity detection resumes (ms) */
    gracePeriod?: number
}

export function useIdleTimer({
    timeout,
    onIdle,
    onActive,
    enabled = true,
    gracePeriod = 2000, // 2 seconds default
}: UseIdleTimerOptions) {
    const timeoutRef = useRef<NodeJS.Timeout | null>(null)
    const isIdleRef = useRef(false)
    const idleTimestampRef = useRef<number>(0)

    const resetTimer = useCallback(() => {
        if (!enabled) return

        // Clear existing timeout
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current)
        }

        // If was idle, check grace period before triggering onActive
        if (isIdleRef.current && onActive) {
            const timeSinceIdle = Date.now() - idleTimestampRef.current
            // Only trigger onActive if grace period has passed
            if (timeSinceIdle >= gracePeriod) {
                isIdleRef.current = false
                idleTimestampRef.current = 0
                onActive()
            }
            // If still in grace period, just restart the timer without triggering onActive
        }

        // Set new timeout
        timeoutRef.current = setTimeout(() => {
            isIdleRef.current = true
            idleTimestampRef.current = Date.now()
            onIdle()
        }, timeout)
    }, [timeout, onIdle, onActive, enabled, gracePeriod])

    useEffect(() => {
        if (!enabled) {
            // Clear timeout when disabled
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current)
                timeoutRef.current = null
            }
            isIdleRef.current = false
            idleTimestampRef.current = 0
            return
        }

        // Events to listen for
        const events = [
            'mousemove',
            'mousedown',
            'keydown',
            'touchstart',
            'scroll',
            'wheel',
        ]

        // Add listeners
        events.forEach((event) => {
            document.addEventListener(event, resetTimer, { passive: true })
        })

        // Start initial timer
        resetTimer()

        // Cleanup
        return () => {
            events.forEach((event) => {
                document.removeEventListener(event, resetTimer)
            })
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current)
            }
        }
    }, [resetTimer, enabled])

    return {
        isIdle: isIdleRef.current,
        reset: resetTimer,
    }
}

