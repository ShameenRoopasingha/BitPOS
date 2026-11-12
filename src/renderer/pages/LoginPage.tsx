// Login Page
import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Store, Loader2 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/renderer/components/ui/card'
import { Button } from '@/renderer/components/ui/button'
import { Input } from '@/renderer/components/ui/input'
import { Label } from '@/renderer/components/ui/label'
import { useAppDispatch, useAppSelector } from '@/renderer/store/hooks'
import { login, clearError } from '@/renderer/store/slices/authSlice'
import { toast } from 'react-toastify'
import { AuroraBackground } from '@/renderer/components/ui/aurora-background'
import { motion } from 'framer-motion'

export function LoginPage() {
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const dispatch = useAppDispatch()
    const navigate = useNavigate()
    const { isLoading, error: authError } = useAppSelector((state) => state.auth)
    const { businessName } = useAppSelector((state) => state.settings)
    const [isCheckingSetup, setIsCheckingSetup] = useState(true)

    // Automatically check if this is the first launch (no users in DB)
    useEffect(() => {
        const checkSetup = async () => {
            try {
                const res = await window.electronAPI.auth.checkSetupRequired()
                if (res.required) {
                    navigate('/setup')
                } else {
                    setIsCheckingSetup(false)
                }
            } catch (err) {
                console.error('Failed to check setup', err)
                setIsCheckingSetup(false)
            }
        }
        checkSetup()
    }, [navigate])

    if (isCheckingSetup) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-background">
                <div className="text-center">
                    <Loader2 className="h-8 w-8 animate-spin rounded-full text-primary mx-auto" />
                    <p className="mt-4 text-muted-foreground">Checking system status...</p>
                </div>
            </div>
        )
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        dispatch(clearError())

        // 1. Try local offline login
        const result = await dispatch(login({ email, password }))

        if (login.fulfilled.match(result)) {
            toast.success('Welcome back!')
            navigate('/')
        } else {
            // 2. Local login failed (maybe first time, or password changed on cloud)
            // Attempt Cloud Login via License Service
            try {
                const cloudRes = await window.electronAPI.license.activate(email, password)
                if (cloudRes.success) {
                    // Cloud login succeeded (license activated & user synced locally)
                    // Retry local login now that local DB is synced
                    const retryResult = await dispatch(login({ email, password }))
                    if (login.fulfilled.match(retryResult)) {
                        toast.success('Cloud Login Successful!')
                        navigate('/')
                    } else {
                        toast.error('Cloud Login succeeded but local session failed.')
                    }
                } else {
                    toast.error(cloudRes.error || result.payload as string || 'Invalid email or password.')
                }
            } catch (err: any) {
                toast.error(err.message || 'Login failed. Please check your connection if this is your first login.')
            }
        }
    }

    return (
        <AuroraBackground>
            <motion.div
                initial={{ opacity: 0.0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                    delay: 0.3,
                    duration: 0.8,
                    ease: "easeInOut",
                }}
                className="w-full flex justify-center px-4"
            >
                <Card className="w-full max-w-md card-tactical shadow-2xl">
                    <CardHeader className="text-center pb-6">
                        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary border border-primary/20 shadow-glow">
                            <Store className="h-8 w-8" />
                        </div>
                        <CardTitle className="text-3xl font-heading font-bold tracking-wider text-holo-orange">{businessName || 'POS & IMS'}</CardTitle>
                        <CardDescription className="text-muted-foreground">Sign in to your workspace</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleSubmit} className="space-y-5">
                            <div className="space-y-2">
                                <Label htmlFor="email">Email Address</Label>
                                <Input
                                    id="email"
                                    type="email"
                                    placeholder="admin@pos.local"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="h-11 border-input bg-background/80 focus-visible:ring-primary"
                                    required
                                    autoFocus
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="password">Password</Label>
                                <Input
                                    id="password"
                                    type="password"
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="h-11 border-input bg-background/80 focus-visible:ring-primary"
                                    required
                                />
                            </div>

                            {authError && (
                                <p className="text-sm text-destructive font-medium">{authError}</p>
                            )}

                            <Button type="submit" className="w-full h-11 mt-2 btn-tactile-primary" disabled={isLoading}>
                                {isLoading ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Authenticating...
                                    </>
                                ) : (
                                    'Sign In'
                                )}
                            </Button>
                        </form>
                    </CardContent>
                </Card>
            </motion.div>
        </AuroraBackground>
    )
}
