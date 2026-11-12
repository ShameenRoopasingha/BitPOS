import React, { useEffect } from 'react'
import {
    Settings,
    Moon,
    Sun,
    Bell,
    User,
    Info,
    Shield,
    Volume2,
    VolumeX,
    Laptop,
    Building2,
    Phone,
    Mail,
    MapPin,
    CreditCard,
    Rocket,
    Users,
    Box,
    Truck
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/renderer/components/ui/card'
import { SpotlightCard } from '@/renderer/components/ui/spotlight-card'
import { Label } from '@/renderer/components/ui/label'
import { Switch } from '@/renderer/components/ui/switch'
import { Button } from '@/renderer/components/ui/button'
import { Input } from '@/renderer/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/renderer/components/ui/tabs'
import { Avatar, AvatarFallback, AvatarImage } from '@/renderer/components/ui/avatar'
import { Separator } from '@/renderer/components/ui/separator'
import { Badge } from '@/renderer/components/ui/badge'
import { ScrollArea } from '@/renderer/components/ui/scroll-area'
import { Textarea } from '@/renderer/components/ui/textarea'
import { countries, currencies } from '@/shared/data/countries'
import { useAppDispatch, useAppSelector } from '@/renderer/store/hooks'
import { setPageHeader, setTheme } from '@/renderer/store/slices/uiSlice'
import { setCurrency, setRegion, setSoundEnabled, setAutoPrintLabels, setLabelType, setScreenSaverEnabled, setScreenSaverTimeout, setAutoPrintReceipt, setReportPaperSize, setMonthlyTarget, setBusinessName, setOwnerName, setBusinessAddress, setBusinessPhone, setBusinessEmail, setTaxRate, setTaxInclusive, LabelType, ReportPaperSize } from '@/renderer/store/slices/settingsSlice'
import { toast } from 'react-toastify'
import { TierGate } from '@/renderer/components/TierGate'

// Mock App Info
const APP_VERSION = '1.0.0'
const BUILD_NUMBER = '20240101'

export function SettingsPage() {
    const dispatch = useAppDispatch()
    const theme = useAppSelector((state) => state.ui.theme)
    const user = useAppSelector((state) => state.auth.user)
    const { currency, region, soundEnabled, autoPrintLabels, labelType, screenSaverEnabled, screenSaverTimeout, autoPrintReceipt, reportPaperSize, monthlyTarget, businessName, ownerName, businessAddress, businessPhone, businessEmail, taxRate, taxInclusive } = useAppSelector((state) => state.settings)

    // Local state for business form (only saved on OK/Apply)
    const [formBusinessName, setFormBusinessName] = React.useState(businessName)
    const [formOwnerName, setFormOwnerName] = React.useState(ownerName)
    const [formBusinessAddress, setFormBusinessAddress] = React.useState(businessAddress)
    const [formBusinessPhone, setFormBusinessPhone] = React.useState(businessPhone)
    const [formBusinessEmail, setFormBusinessEmail] = React.useState(businessEmail)
    const [usageSummary, setUsageSummary] = React.useState<any>(null)

    // Sync local state with store when store values change
    React.useEffect(() => {
        setFormBusinessName(businessName)
        setFormOwnerName(ownerName)
        setFormBusinessAddress(businessAddress)
        setFormBusinessPhone(businessPhone)
        setFormBusinessEmail(businessEmail)
    }, [businessName, ownerName, businessAddress, businessPhone, businessEmail])

    // Save business details to store
    const saveBusinessDetails = () => {
        dispatch(setBusinessName(formBusinessName))
        dispatch(setOwnerName(formOwnerName))
        dispatch(setBusinessAddress(formBusinessAddress))
        dispatch(setBusinessPhone(formBusinessPhone))
        dispatch(setBusinessEmail(formBusinessEmail))
        toast.success('Business details saved!')
    }

    useEffect(() => {
        dispatch(setPageHeader({
            title: 'Settings',
            subtitle: 'Manage application preferences and account settings',
            iconName: 'Settings'
        }))

        // Fetch usage summary
        window.electronAPI.license.getUsageSummary().then((summary: any) => {
            setUsageSummary(summary)
        }).catch((err: any) => console.error("Failed to load usage summary", err))
    }, [dispatch])

    const handleThemeChange = (newTheme: 'light' | 'dark' | 'system') => {
        dispatch(setTheme(newTheme))
        toast.info(`Theme set to ${newTheme}`)
    }

    const handleSoundToggle = (enabled: boolean) => {
        dispatch(setSoundEnabled(enabled))
        toast.info(`Sound effects ${enabled ? 'enabled' : 'disabled'}`)
    }

    const handleCurrencyChange = (newCurrency: string) => {
        dispatch(setCurrency(newCurrency))
        toast.info(`Currency set to ${newCurrency}`)
    }

    const handleRegionChange = (newRegion: string) => {
        dispatch(setRegion(newRegion))

        // Auto-set currency based on selected country
        const selectedCountry = countries.find(c => c.code === newRegion)
        if (selectedCountry) {
            // Check if the country's currency is in our curated list
            const currencyExists = currencies.find(c => c.code === selectedCountry.currency)
            if (currencyExists) {
                dispatch(setCurrency(selectedCountry.currency))
                toast.info(`Region set to ${selectedCountry.name}, currency set to ${selectedCountry.currency}`)
            } else {
                toast.info(`Region set to ${selectedCountry.name}`)
            }
        }
    }

    return (
        <div className="w-full max-w-4xl mx-auto py-4 sm:py-6 space-y-6 px-1 sm:px-4 md:px-8 pb-24 overflow-x-hidden">
            <Tabs defaultValue="general" className="w-full">
                <TabsList className={`flex w-full overflow-x-auto no-scrollbar justify-start sm:justify-center h-auto py-2 ${user?.role === 'SHOP_OWNER' ? 'lg:w-[500px]' : 'lg:w-[400px]'}`}>
                    <TabsTrigger value="general" className="shrink-0">General</TabsTrigger>
                    {user?.role === 'SHOP_OWNER' && (
                        <>
                            <TabsTrigger value="business" className="shrink-0">Business</TabsTrigger>
                            <TabsTrigger value="subscription" className="shrink-0">Subscription</TabsTrigger>
                        </>
                    )}
                    <TabsTrigger value="notifications" className="shrink-0">Notifications</TabsTrigger>
                    <TabsTrigger value="profile" className="shrink-0">Profile</TabsTrigger>
                    <TabsTrigger value="about" className="shrink-0">About</TabsTrigger>
                </TabsList>

                {/* General Settings */}
                <TabsContent value="general" className="mt-6 space-y-6">
                    <SpotlightCard>
                        <CardHeader>
                            <CardTitle>Appearance</CardTitle>
                            <CardDescription>
                                Customize how the application looks and feels.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 w-full min-w-0">
                                <div className="space-y-1 w-full sm:flex-1 min-w-0">
                                    <Label>Theme</Label>
                                    <p className="text-sm text-muted-foreground">
                                        Select your preferred color theme.
                                    </p>
                                </div>
                                <TierGate 
                                    requiredTier={['PRO', 'ENTERPRISE']} 
                                    featureName="Theme Customization"
                                    fallback={
                                        <div className="flex bg-muted p-1 rounded-lg opacity-50 cursor-not-allowed">
                                            <Button variant="default" size="sm" disabled className="h-8">
                                                <Laptop className="h-4 w-4 mr-2" /> System (PRO)
                                            </Button>
                                        </div>
                                    }
                                >
                                    <div className="flex w-full sm:w-auto bg-muted p-1 rounded-lg gap-1">
                                        <Button
                                            variant={theme === 'light' ? 'default' : 'ghost'}
                                            size="sm"
                                            onClick={() => handleThemeChange('light')}
                                            className="h-8 flex-1 sm:flex-none"
                                        >
                                            <Sun className="h-4 w-4 sm:mr-2" />
                                            <span className="hidden sm:inline">Light</span>
                                        </Button>
                                        <Button
                                            variant={theme === 'dark' ? 'default' : 'ghost'}
                                            size="sm"
                                            onClick={() => handleThemeChange('dark')}
                                            className="h-8 flex-1 sm:flex-none"
                                        >
                                            <Moon className="h-4 w-4 sm:mr-2" />
                                            <span className="hidden sm:inline">Dark</span>
                                        </Button>
                                        <Button
                                            variant={theme === 'system' ? 'default' : 'ghost'}
                                            size="sm"
                                            onClick={() => handleThemeChange('system')}
                                            className="h-8 flex-1 sm:flex-none"
                                        >
                                            <Laptop className="h-4 w-4 sm:mr-2" />
                                            <span className="hidden sm:inline">System</span>
                                        </Button>
                                    </div>
                                </TierGate>
                            </div>
                        </CardContent>
                    </SpotlightCard>

                    <SpotlightCard>
                        <CardHeader>
                            <CardTitle>Regional Settings</CardTitle>
                            <CardDescription>
                                Configure currency and regional preferences.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="flex flex-wrap items-center justify-between gap-4 w-full min-w-0">
                                <div className="space-y-1 flex-1 min-w-0">
                                    <Label>Currency</Label>
                                    <p className="text-sm text-muted-foreground">
                                        Select the currency for displaying prices.
                                    </p>
                                </div>
                                <select
                                    className="h-9 px-3 rounded-md border bg-background text-sm w-[140px] sm:w-[220px] shrink-0 truncate"
                                    value={currency}
                                    onChange={(e) => handleCurrencyChange(e.target.value)}
                                >
                                    {currencies.map((c) => (
                                        <option key={c.code} value={c.code}>
                                            {c.symbol} {c.code}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <Separator />
                            <div className="flex flex-wrap items-center justify-between gap-4 w-full min-w-0">
                                <div className="space-y-1 flex-1 min-w-0">
                                    <Label>Region / Country</Label>
                                    <p className="text-sm text-muted-foreground">
                                        Select your country for locale settings.
                                    </p>
                                </div>
                                <select
                                    className="h-9 px-3 rounded-md border bg-background text-sm w-[140px] sm:w-[220px] shrink-0 truncate"
                                    value={region}
                                    onChange={(e) => handleRegionChange(e.target.value)}
                                >
                                    {countries.map((c) => (
                                        <option key={c.code} value={c.code}>
                                            {c.name} ({c.phoneCode})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </CardContent>
                    </SpotlightCard>

                    <SpotlightCard>
                        <CardHeader>
                            <CardTitle>Tax Configuration</CardTitle>
                            <CardDescription>
                                Configure tax rate and calculation method.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="flex flex-wrap items-center justify-between gap-4 w-full min-w-0">
                                <div className="space-y-1 flex-1 min-w-0">
                                    <Label>Tax Rate (%)</Label>
                                    <p className="text-sm text-muted-foreground">
                                        Percentage tax applied to all sales.
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Input
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="0.1"
                                        value={taxRate}
                                        onChange={(e) => dispatch(setTaxRate(parseFloat(e.target.value) || 0))}
                                        className="w-24 h-9 text-center"
                                    />
                                    <span className="text-muted-foreground">%</span>
                                </div>
                            </div>
                            <Separator />
                            <div className="flex flex-wrap items-center justify-between gap-4 w-full min-w-0">
                                <div className="space-y-1 flex-1 min-w-0">
                                    <Label>Tax Inclusive Pricing</Label>
                                    <p className="text-sm text-muted-foreground">
                                        Product prices already include tax.
                                    </p>
                                </div>
                                <Switch
                                    checked={taxInclusive}
                                    onCheckedChange={(checked) => {
                                        dispatch(setTaxInclusive(checked))
                                        toast.info(checked ? 'Prices now include tax' : 'Tax will be added at checkout')
                                    }}
                                />
                            </div>
                        </CardContent>
                    </SpotlightCard>

                    <SpotlightCard>
                        <CardHeader>
                            <CardTitle>Sound & Feedback</CardTitle>
                            <CardDescription>
                                Configure interface sounds and feedback.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="flex flex-wrap items-center justify-between gap-4 w-full min-w-0">
                                <div className="space-y-1 flex-1 min-w-0">
                                    <Label>Interface Sounds</Label>
                                    <p className="text-sm text-muted-foreground">
                                        Play sounds when performing actions (e.g., adding to cart).
                                    </p>
                                </div>
                                <Switch
                                    checked={soundEnabled}
                                    onCheckedChange={handleSoundToggle}
                                    disabled
                                />
                            </div>
                        </CardContent>
                    </SpotlightCard>

                    <SpotlightCard>
                        <CardHeader>
                            <CardTitle>Screen Saver</CardTitle>
                            <CardDescription>
                                Auto-display dashboard when idle to show live stats.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="flex flex-wrap items-center justify-between gap-4 w-full min-w-0">
                                <div className="space-y-1 flex-1 min-w-0">
                                    <Label>Enable Screen Saver</Label>
                                    <p className="text-sm text-muted-foreground">
                                        Automatically switch to Dashboard after inactivity.
                                    </p>
                                </div>
                                <Switch
                                    checked={screenSaverEnabled}
                                    onCheckedChange={(checked) => {
                                        dispatch(setScreenSaverEnabled(checked))
                                        toast.info(`Screen saver ${checked ? 'enabled' : 'disabled'}`)
                                    }}
                                />
                            </div>
                            {screenSaverEnabled && (
                                <div className="flex flex-wrap items-center justify-between gap-4 w-full min-w-0">
                                    <div className="space-y-1 flex-1 min-w-0">
                                        <Label>Idle Timeout</Label>
                                        <p className="text-sm text-muted-foreground">
                                            Time before screen saver activates.
                                        </p>
                                    </div>
                                    <select
                                        className="h-9 px-3 rounded-md border bg-background text-sm w-[120px] shrink-0 truncate"
                                        value={screenSaverTimeout}
                                        onChange={(e) => {
                                            dispatch(setScreenSaverTimeout(Number(e.target.value)))
                                            toast.info(`Timeout set to ${e.target.value} minute(s)`)
                                        }}
                                    >
                                        <option value={0.5}>30 seconds</option>
                                        <option value={1}>1 minute</option>
                                        <option value={2}>2 minutes</option>
                                        <option value={5}>5 minutes</option>
                                        <option value={10}>10 minutes</option>
                                    </select>
                                </div>
                            )}
                        </CardContent>
                    </SpotlightCard>

                    <SpotlightCard>
                        <CardHeader>
                            <CardTitle>Sales Target</CardTitle>
                            <CardDescription>
                                Set your monthly sales goal for the dashboard progress chart.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="flex flex-wrap items-center justify-between gap-4 w-full min-w-0">
                                <div className="space-y-1 flex-1 min-w-0">
                                    <Label>Monthly Target</Label>
                                    <p className="text-sm text-muted-foreground">
                                        Your monthly revenue target in {currency}.
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-muted-foreground">{currency}</span>
                                    <Input
                                        type="number"
                                        className="w-32"
                                        value={monthlyTarget}
                                        min={0}
                                        step={1000}
                                        onChange={(e) => {
                                            const value = Number(e.target.value)
                                            if (value >= 0) {
                                                dispatch(setMonthlyTarget(value))
                                            }
                                        }}
                                        onBlur={() => {
                                            toast.info(`Monthly target set to ${currency} ${monthlyTarget.toLocaleString()}`)
                                        }}
                                    />
                                </div>
                            </div>
                        </CardContent>
                    </SpotlightCard>

                    <SpotlightCard>
                        <CardHeader>
                            <CardTitle>Barcode & Label Printing</CardTitle>
                            <CardDescription>
                                Configure automatic label printing when products are created.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="flex flex-wrap items-center justify-between gap-4 w-full min-w-0">
                                <div className="space-y-1 flex-1 min-w-0">
                                    <Label>Auto-Print Labels</Label>
                                    <p className="text-sm text-muted-foreground">
                                        Automatically print a label when a product is created.
                                    </p>
                                </div>
                                <Switch
                                    checked={autoPrintLabels}
                                    onCheckedChange={(checked) => {
                                        dispatch(setAutoPrintLabels(checked))
                                        toast.info(`Auto-print labels ${checked ? 'enabled' : 'disabled'}`)
                                    }}
                                />
                            </div>
                            <Separator />
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 w-full min-w-0">
                                <div className="space-y-1 w-full sm:flex-1 min-w-0">
                                    <Label>Label Type</Label>
                                    <p className="text-sm text-muted-foreground">
                                        Choose the type of code to print on labels.
                                    </p>
                                </div>
                                <div className="flex w-full sm:w-auto bg-muted p-1 rounded-lg gap-1">
                                    <Button
                                        variant={labelType === 'barcode' ? 'default' : 'ghost'}
                                        size="sm"
                                        onClick={() => {
                                            dispatch(setLabelType('barcode'))
                                            toast.info('Label type set to Barcode')
                                        }}
                                        className="h-8 flex-1 sm:flex-none"
                                    >
                                        Barcode
                                    </Button>
                                    <Button
                                        variant={labelType === 'qrcode' ? 'default' : 'ghost'}
                                        size="sm"
                                        onClick={() => {
                                            dispatch(setLabelType('qrcode'))
                                            toast.info('Label type set to QR Code')
                                        }}
                                        className="h-8 flex-1 sm:flex-none"
                                    >
                                        QR Code
                                    </Button>
                                </div>
                            </div>
                        </CardContent>
                    </SpotlightCard>

                    <SpotlightCard>
                        <CardHeader>
                            <CardTitle>Receipt Printing</CardTitle>
                            <CardDescription>
                                Configure automatic receipt printing after sales.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="flex flex-wrap items-center justify-between gap-4 w-full min-w-0">
                                <div className="space-y-1 flex-1 min-w-0">
                                    <Label>Auto Print Receipt</Label>
                                    <p className="text-sm text-muted-foreground">
                                        Automatically print receipt after each successful sale.
                                    </p>
                                </div>
                                <Switch
                                    checked={autoPrintReceipt}
                                    onCheckedChange={(checked) => {
                                        dispatch(setAutoPrintReceipt(checked))
                                        toast.info(`Auto-print receipt ${checked ? 'enabled' : 'disabled'}`)
                                    }}
                                />
                            </div>
                        </CardContent>
                    </SpotlightCard>

                    <SpotlightCard>
                        <CardHeader>
                            <CardTitle>Report Printing</CardTitle>
                            <CardDescription>
                                Configure paper size for printable reports (like Sales Reports).
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 w-full min-w-0">
                                <div className="space-y-1 w-full sm:flex-1 min-w-0">
                                    <Label>Paper Size</Label>
                                    <p className="text-sm text-muted-foreground">
                                        Choose the paper format for generated reports.
                                    </p>
                                </div>
                                <div className="flex w-full sm:w-auto bg-muted p-1 rounded-lg gap-1">
                                    <Button
                                        variant={reportPaperSize === 'A4' ? 'default' : 'ghost'}
                                        size="sm"
                                        onClick={() => {
                                            dispatch(setReportPaperSize('A4'))
                                            toast.info('Report paper size set to A4')
                                        }}
                                        className="h-8 flex-1 sm:flex-none"
                                    >
                                        A4
                                    </Button>
                                    <Button
                                        variant={reportPaperSize === 'Letter' ? 'default' : 'ghost'}
                                        size="sm"
                                        onClick={() => {
                                            dispatch(setReportPaperSize('Letter'))
                                            toast.info('Report paper size set to Letter')
                                        }}
                                        className="h-8 flex-1 sm:flex-none"
                                    >
                                        Letter
                                    </Button>
                                    <Button
                                        variant={reportPaperSize === '80mm' ? 'default' : 'ghost'}
                                        size="sm"
                                        onClick={() => {
                                            dispatch(setReportPaperSize('80mm'))
                                            toast.info('Report paper size set to 80mm Receipt')
                                        }}
                                        className="h-8 flex-1 sm:flex-none"
                                    >
                                        80mm
                                    </Button>
                                </div>
                            </div>
                        </CardContent>
                    </SpotlightCard>
                </TabsContent>

                {/* Business Details - Only visible to Shop Owner */}
                {user?.role === 'SHOP_OWNER' && (
                    <TabsContent value="business" className="mt-6 space-y-6">
                        <SpotlightCard>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Building2 className="h-5 w-5" />
                                    Business Information
                                </CardTitle>
                                <CardDescription>
                                    Configure your business details for receipts and reports.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                <div className="grid gap-4 md:grid-cols-2">
                                    <div className="space-y-2">
                                        <Label htmlFor="businessName">Business Name</Label>
                                        <Input
                                            id="businessName"
                                            value={formBusinessName}
                                            onChange={(e) => setFormBusinessName(e.target.value)}
                                            placeholder="Enter your business name"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="ownerName">Owner Name</Label>
                                        <Input
                                            id="ownerName"
                                            value={formOwnerName}
                                            onChange={(e) => setFormOwnerName(e.target.value)}
                                            placeholder="Enter owner's full name"
                                        />
                                    </div>
                                </div>
                                <Separator />
                                <div className="space-y-2">
                                    <Label htmlFor="businessAddress" className="flex items-center gap-2">
                                        <MapPin className="h-4 w-4" />
                                        Business Address
                                    </Label>
                                    <Textarea
                                        id="businessAddress"
                                        value={formBusinessAddress}
                                        onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setFormBusinessAddress(e.target.value)}
                                        placeholder="Enter your business address"
                                        rows={3}
                                    />
                                </div>
                                <div className="grid gap-4 md:grid-cols-2">
                                    <div className="space-y-2">
                                        <Label htmlFor="businessPhone" className="flex items-center gap-2">
                                            <Phone className="h-4 w-4" />
                                            Phone Number
                                        </Label>
                                        <Input
                                            id="businessPhone"
                                            type="tel"
                                            value={formBusinessPhone}
                                            onChange={(e) => setFormBusinessPhone(e.target.value)}
                                            placeholder="+1 (555) 123-4567"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="businessEmail" className="flex items-center gap-2">
                                            <Mail className="h-4 w-4" />
                                            Email Address
                                        </Label>
                                        <Input
                                            id="businessEmail"
                                            type="email"
                                            value={formBusinessEmail}
                                            onChange={(e) => setFormBusinessEmail(e.target.value)}
                                            placeholder="contact@business.com"
                                        />
                                    </div>
                                </div>
                                <Separator className="my-6" />
                                <div className="flex justify-end gap-3">
                                    <Button variant="outline" onClick={() => {
                                        setFormBusinessName(businessName)
                                        setFormOwnerName(ownerName)
                                        setFormBusinessAddress(businessAddress)
                                        setFormBusinessPhone(businessPhone)
                                        setFormBusinessEmail(businessEmail)
                                        toast.info('Changes discarded')
                                    }}>
                                        Cancel
                                    </Button>
                                    <Button onClick={saveBusinessDetails}>
                                        Save Changes
                                    </Button>
                                </div>
                            </CardContent>
                        </SpotlightCard>
                    </TabsContent>
                )}

                {/* Subscription Settings - Only visible to Shop Owner */}
                {user?.role === 'SHOP_OWNER' && (
                    <TabsContent value="subscription" className="mt-6 space-y-6">
                        <SpotlightCard>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <CreditCard className="h-5 w-5" />
                                    Subscription Plan
                                </CardTitle>
                                <CardDescription>
                                    Manage your current plan and view resource limits.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                <div className="flex flex-col md:flex-row justify-between gap-4 p-4 rounded-lg border bg-card text-card-foreground shadow-sm">
                                    <div className="space-y-1">
                                        <p className="text-sm font-medium text-muted-foreground">Current Plan</p>
                                        <div className="flex items-center gap-2">
                                            <span className="text-2xl font-bold tracking-tight">{usageSummary?.tier || 'Loading...'}</span>
                                            {usageSummary?.isActive && <Badge variant="default" className="bg-green-500">Active</Badge>}
                                            {!usageSummary?.isActive && <Badge variant="destructive">Expired</Badge>}
                                        </div>
                                    </div>
                                    <div className="space-y-1 md:text-right">
                                        <Button variant="default" onClick={() => window.open('https://your-website.com/pricing', '_blank')}>
                                            <Rocket className="mr-2 h-4 w-4" />
                                            Upgrade Plan
                                        </Button>
                                    </div>
                                </div>

                                <Separator />
                                <h4 className="text-sm font-medium mb-4">Resource Usage</h4>

                                <div className="grid gap-6 md:grid-cols-2">
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between text-sm">
                                            <Label className="flex items-center gap-2"><Box className="h-4 w-4" /> Products</Label>
                                            <span className="text-muted-foreground">{usageSummary?.products?.current || 0} / {usageSummary?.products?.limit || '∞'}</span>
                                        </div>
                                        <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                                            <div className="h-full bg-primary" style={{ width: `${Math.min(100, ((usageSummary?.products?.current || 0) / (usageSummary?.products?.limit || 1)) * 100)}%` }} />
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between text-sm">
                                            <Label className="flex items-center gap-2"><User className="h-4 w-4" /> Users</Label>
                                            <span className="text-muted-foreground">{usageSummary?.users?.current || 0} / {usageSummary?.users?.limit || '∞'}</span>
                                        </div>
                                        <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                                            <div className="h-full bg-primary" style={{ width: `${Math.min(100, ((usageSummary?.users?.current || 0) / (usageSummary?.users?.limit || 1)) * 100)}%` }} />
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between text-sm">
                                            <Label className="flex items-center gap-2"><Users className="h-4 w-4" /> Customers</Label>
                                            <span className="text-muted-foreground">{usageSummary?.customers?.current || 0} / {usageSummary?.customers?.limit || '∞'}</span>
                                        </div>
                                        <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                                            <div className="h-full bg-primary" style={{ width: `${Math.min(100, ((usageSummary?.customers?.current || 0) / (usageSummary?.customers?.limit || 1)) * 100)}%` }} />
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between text-sm">
                                            <Label className="flex items-center gap-2"><Truck className="h-4 w-4" /> Suppliers</Label>
                                            <span className="text-muted-foreground">{usageSummary?.suppliers?.current || 0} / {usageSummary?.suppliers?.limit || '∞'}</span>
                                        </div>
                                        <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                                            <div className="h-full bg-primary" style={{ width: `${Math.min(100, ((usageSummary?.suppliers?.current || 0) / (usageSummary?.suppliers?.limit || 1)) * 100)}%` }} />
                                        </div>
                                    </div>
                                </div>
                            </CardContent>
                        </SpotlightCard>
                    </TabsContent>
                )}

                {/* Notifications Settings */}
                <TabsContent value="notifications" className="mt-6">
                    <SpotlightCard>
                        <CardHeader>
                            <CardTitle>Notifications</CardTitle>
                            <CardDescription>
                                Manage what alerts you want to receive.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-4 w-full min-w-0">
                                <div className="space-y-1 flex-1 min-w-0">
                                    <Label>Stock Alerts</Label>
                                    <p className="text-sm text-muted-foreground">
                                        Get notified when products are running low on stock.
                                    </p>
                                </div>
                                <Switch checked={true} disabled />
                            </div>
                            <Separator />
                            <div className="flex flex-wrap items-center justify-between gap-4 w-full min-w-0">
                                <div className="space-y-1 flex-1 min-w-0">
                                    <Label>System Updates</Label>
                                    <p className="text-sm text-muted-foreground">
                                        Receive notifications about system maintenance and updates.
                                    </p>
                                </div>
                                <Switch checked={true} disabled />
                            </div>
                        </CardContent>
                    </SpotlightCard>
                </TabsContent>

                {/* Profile Settings */}
                <TabsContent value="profile" className="mt-6">
                    <SpotlightCard>
                        <CardHeader>
                            <CardTitle>Profile Info</CardTitle>
                            <CardDescription>
                                View your account details and role.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="flex items-center space-x-4">
                                <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center text-primary text-2xl font-bold">
                                    {user?.name?.charAt(0) || 'U'}
                                </div>
                                <div className="space-y-1 w-full sm:flex-1">
                                    <h3 className="text-lg font-medium">{user?.name}</h3>
                                    <p className="text-sm text-muted-foreground break-all">{user?.email}</p>
                                    <Badge variant="secondary" className="mt-1">
                                        {user?.role}
                                    </Badge>
                                </div>
                            </div>

                            <Separator />

                            <div className="grid gap-4 md:grid-cols-2">
                                <div className="space-y-1 w-full sm:flex-1">
                                    <Label>User ID</Label>
                                    <div className="p-2 bg-muted rounded text-sm font-mono break-all">
                                        {user?.id}
                                    </div>
                                </div>
                                <div className="space-y-1 w-full sm:flex-1">
                                    <Label>Security Role</Label>
                                    <div className="flex items-center gap-2 p-2 bg-muted rounded text-sm">
                                        <Shield className="h-4 w-4 text-primary" />
                                        {user?.role}
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </SpotlightCard>
                </TabsContent>

                {/* About Section */}
                <TabsContent value="about" className="mt-6">
                    <SpotlightCard>
                        <CardHeader>
                            <CardTitle>About Application</CardTitle>
                            <CardDescription>
                                Version and system information.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex justify-between py-2">
                                <span className="font-medium">Version</span>
                                <span className="text-muted-foreground">v{APP_VERSION}</span>
                            </div>
                            <Separator />
                            <div className="flex justify-between py-2">
                                <span className="font-medium">Build</span>
                                <span className="text-muted-foreground">{BUILD_NUMBER}</span>
                            </div>
                            <Separator />
                            <div className="flex justify-between py-2">
                                <span className="font-medium">Developer</span>
                                <span className="text-muted-foreground">Bitgard</span>
                            </div>
                        </CardContent>
                    </SpotlightCard>
                </TabsContent>
            </Tabs>
        </div>
    )
}

