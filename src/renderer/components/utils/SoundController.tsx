import { useEffect, useRef } from 'react'
import { toast, ToastItem } from 'react-toastify'
import { useAppSelector } from '@/renderer/store/hooks'

// Sound generation utility
const playSound = (type: 'success' | 'error' | 'warning' | 'info' | 'default') => {
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioContext) return

    const ctx = new AudioContext()
    const oscillator = ctx.createOscillator()
    const gainNode = ctx.createGain()

    oscillator.connect(gainNode)
    gainNode.connect(ctx.destination)

    const now = ctx.currentTime

    switch (type) {
        case 'success':
            // Success: Bright, ascending "Cash Register" / "Success" chime
            // Play C6 -> E6 -> G6 quickly
            const nowSuccess = ctx.currentTime
            const notes = [1046.50, 1318.51, 1567.98] // C6, E6, G6

            notes.forEach((freq, i) => {
                const osc = ctx.createOscillator()
                const gain = ctx.createGain()
                osc.type = 'sine'
                osc.frequency.value = freq

                osc.connect(gain)
                gain.connect(ctx.destination)

                const startTime = nowSuccess + (i * 0.08)

                gain.gain.setValueAtTime(0, startTime)
                gain.gain.linearRampToValueAtTime(0.1, startTime + 0.01)
                gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.3)

                osc.start(startTime)
                osc.stop(startTime + 0.3)
            })
            break

        case 'error':
            // Error: Low, heavy "Bonk" / "Thud"
            oscillator.type = 'sawtooth'
            oscillator.frequency.setValueAtTime(150, now)
            oscillator.frequency.exponentialRampToValueAtTime(50, now + 0.3)

            gainNode.gain.setValueAtTime(0.2, now)
            gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.3)

            oscillator.start(now)
            oscillator.stop(now + 0.3)
            break

        case 'warning':
            // Warning: Urgent "Beep-Beep" (High pitch)
            oscillator.type = 'square'
            oscillator.frequency.setValueAtTime(800, now)

            gainNode.gain.setValueAtTime(0.05, now)
            gainNode.gain.setValueAtTime(0.05, now + 0.1)
            gainNode.gain.linearRampToValueAtTime(0, now + 0.1)

            // Second beep re-using context (creating new nodes for cleanliness)
            const oscWarn2 = ctx.createOscillator()
            const gainWarn2 = ctx.createGain()
            oscWarn2.type = 'square'
            oscWarn2.frequency.value = 800

            oscWarn2.connect(gainWarn2)
            gainWarn2.connect(ctx.destination)

            gainWarn2.gain.setValueAtTime(0.05, now + 0.2)
            gainWarn2.gain.linearRampToValueAtTime(0, now + 0.3)

            oscillator.start(now)
            oscillator.stop(now + 0.1)
            oscWarn2.start(now + 0.2)
            oscWarn2.stop(now + 0.3)
            break

        case 'info':
            // Info: Gentle "Bubble" pop ascending
            oscillator.type = 'sine'
            oscillator.frequency.setValueAtTime(400, now)
            oscillator.frequency.exponentialRampToValueAtTime(800, now + 0.2)

            gainNode.gain.setValueAtTime(0.1, now)
            gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.2)

            oscillator.start(now)
            oscillator.stop(now + 0.2)
            break

        case 'default':
        default:
            // Default: Neural "Click" / "Tap"
            oscillator.type = 'sine'
            oscillator.frequency.setValueAtTime(800, now)

            gainNode.gain.setValueAtTime(0.05, now)
            gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.1)

            oscillator.start(now)
            oscillator.stop(now + 0.1)
            break
    }
}

export function SoundController() {
    // We could add a setting to mute sounds later, checking store
    // const soundEnabled = useAppSelector(state => state.ui.soundEnabled)
    const soundEnabled = true

    useEffect(() => {
        if (!soundEnabled) return

        const unsubscribe = toast.onChange((payload: ToastItem) => {
            if (payload.status === 'added') {
                playSound(payload.type || 'default')
            }
        })

        return () => {
            unsubscribe()
        }
    }, [soundEnabled])

    return null
}
