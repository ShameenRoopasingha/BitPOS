// Offline First-Time Setup Page
import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Store, Loader2, UserPlus } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/renderer/components/ui/card'
import { Button } from '@/renderer/components/ui/button'
import { Input } from '@/renderer/components/ui/input'
import { Label } from '@/renderer/components/ui/label'
import { toast } from 'react-toastify'
import { AuroraBackground } from '@/renderer/components/ui/aurora-background'
import { motion } from 'framer-motion'
import { useAppDispatch } from '@/renderer/store/hooks'
import { login } from '@/renderer/store/slices/authSlice'
import { fetchLicenseStatus } from '@/renderer/store/slices/licenseSlice'

export function SetupPage() {
    const [name, setName] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [isLoading, setIsLoading] = useState(false)
    const navigate = useNavigate()
    const dispatch = useAppDispatch()

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setIsLoading(true)
        try {
            // Create the local SHOP_OWNER user directly via IPC
            const result = await window.electronAPI.users.create({
                name,
                email,
                password,
                role: 'SHOP_OWNER',
                isActive: true
            })

            if (result.success) {
                toast.success('Offline Admin Account Created Successfully!')
                
                // Automatically log them in now
                const loginResult = await dispatch(login({ email, password }))
                if (login.fulfilled.match(loginResult)) {
                    await dispatch(fetchLicenseStatus())
                    navigate('/')
                } else {
                    navigate('/login')
                }
            } else {
                toast.error(result.error || 'Failed to create offline account')
            }
        } catch (err: any) {
            toast.error(err.message || 'Failed to complete setup.')
        } finally {
            setIsLoading(false)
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
                            <UserPlus className="h-8 w-8" />
                        </div>
                        <CardTitle className="text-3xl font-heading font-bold tracking-wider text-holo-orange">Initial Setup</CardTitle>
                        <CardDescription className="text-muted-foreground">
                            Create your offline Admin account to get started. No internet required.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleSubmit} className="space-y-5">
                            <div className="space-y-2">
                                <Label htmlFor="name">Full Name</Label>
                                <Input
                                    id="name"
                                    type="text"
                                    placeholder="John Doe"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="h-11 border-input bg-background/80 focus-visible:ring-primary"
                                    required
                                    autoFocus
                                />
                            </div>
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
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="password">Admin Password</Label>
                                <Input
                                    id="password"
                                    type="password"
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="h-11 border-input bg-background/80 focus-visible:ring-primary"
                                    required
                                    minLength={6}
                                />
                            </div>

                            <Button type="submit" className="w-full h-11 mt-2 btn-tactile-primary" disabled={isLoading}>
                                {isLoading ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        Setting up...
                                    </>
                                ) : (
                                    'Create Offline Account'
                                )}
                            </Button>
                        </form>
                    </CardContent>
                </Card>
            </motion.div>
        </AuroraBackground>
    )
}
