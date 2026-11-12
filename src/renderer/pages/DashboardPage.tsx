// Dashboard Page
import { useEffect, useState, useMemo, useRef } from 'react'
import {
    DollarSign,
    ShoppingCart,
    Package,
    Users,
    AlertTriangle,
    Clock,
    TrendingUp,
    Target
} from 'lucide-react'
import Chart from 'react-apexcharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/renderer/components/ui/card'
import { Button } from '@/renderer/components/ui/button'
import { useCurrencyFormatter } from '@/renderer/hooks/useCurrencyFormatter'
import { Badge } from '@/renderer/components/ui/badge'
import { ScrollArea } from '@/renderer/components/ui/scroll-area'
import { useAppDispatch, useAppSelector } from '@/renderer/store/hooks'
import { setPageHeader } from '@/renderer/store/slices/uiSlice'
import type { DashboardStats, Alert, Sale } from '@/shared/types'
import { toast } from 'react-toastify'
import { ReceiptDialog } from '@/renderer/components/ReceiptDialog'
import { SpotlightCard } from '@/renderer/components/ui/spotlight-card'
import { SpringModal } from '@/renderer/components/ui/spring-modal'

export function DashboardPage() {
    const [stats, setStats] = useState<DashboardStats | null>(null)
    const [alerts, setAlerts] = useState<Alert[]>([])
    const [recentSales, setRecentSales] = useState<Sale[]>([])
    const [monthlySales, setMonthlySales] = useState(0)
    const [todaySalesData, setTodaySalesData] = useState<{ hour: string; sales: number }[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [selectedSale, setSelectedSale] = useState<Sale | null>(null)
    const [receiptDialogOpen, setReceiptDialogOpen] = useState(false)
    const [selectedMetric, setSelectedMetric] = useState<'revenue' | 'products' | 'lowStock' | 'expired' | 'customers' | 'monthlyTarget' | 'todaySalesChart' | 'alerts' | 'recentSales' | null>(null)
    const lastAlertCountRef = useRef<number>(-1)

    const dispatch = useAppDispatch()
    const { monthlyTarget, currencySymbol } = useAppSelector((state) => state.settings)

    // Calculate progress percentage
    const progressPercentage = useMemo(() => {
        if (!monthlyTarget || monthlyTarget === 0) return 0
        const percentage = (monthlySales / monthlyTarget) * 100
        return Math.min(100, Number(percentage.toFixed(1)))
    }, [monthlySales, monthlyTarget])

    const theme = useAppSelector((state) => state.ui.theme)
    const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(
        window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    )

    useEffect(() => {
        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
        const handleChange = (e: MediaQueryListEvent) => {
            setSystemTheme(e.matches ? 'dark' : 'light')
        }
        mediaQuery.addEventListener('change', handleChange)
        return () => mediaQuery.removeEventListener('change', handleChange)
    }, [])

    const chartMode = theme === 'system' ? systemTheme : theme === 'dark' ? 'dark' : 'light'

    useEffect(() => {
        dispatch(setPageHeader({
            title: 'Dashboard',
            subtitle: 'Overview of your business performance',
            iconName: 'LayoutDashboard'
        }))
        loadDashboardData()

        // Set up polling for real-time updates
        const interval = setInterval(loadDashboardData, 30000)
        return () => clearInterval(interval)
    }, [dispatch])

    const loadDashboardData = async () => {
        try {
            // Get current month and today date ranges
            const now = new Date()
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
            const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59)
            const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
            const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59)

            const [statsRes, alertsRes, salesRes, monthlySalesRes, todaySalesRes] = await Promise.all([
                window.electronAPI.dashboard.getStats(),
                window.electronAPI.dashboard.getAlerts(),
                window.electronAPI.dashboard.getRecentSales(5),
                window.electronAPI.sales.getByDateRange(
                    startOfMonth.toISOString(),
                    endOfMonth.toISOString()
                ),
                window.electronAPI.sales.getByDateRange(
                    startOfToday.toISOString(),
                    endOfToday.toISOString()
                ),
            ])

            // Process today's sales into hourly data
            if (todaySalesRes.success && todaySalesRes.data) {
                const hourlyMap = new Map<number, number>()
                // Initialize all hours with 0
                for (let i = 0; i < 24; i++) {
                    hourlyMap.set(i, 0)
                }
                // Sum sales by hour
                todaySalesRes.data.forEach((sale: Sale) => {
                    const hour = new Date(sale.createdAt).getHours()
                    hourlyMap.set(hour, (hourlyMap.get(hour) || 0) + sale.total)
                })
                // Convert to chart data (only show hours up to current + 1)
                const currentHour = now.getHours()
                const chartData = Array.from(hourlyMap.entries())
                    .filter(([hour]) => hour <= currentHour + 1)
                    .map(([hour, sales]) => ({
                        hour: hour.toString().padStart(2, '0') + ':00',
                        sales: Math.round(sales * 100) / 100
                    }))
                setTodaySalesData(chartData)
            }

            if (statsRes.success) setStats(statsRes.data!)
            if (alertsRes.success) setAlerts(alertsRes.data!)
            if (salesRes.success) setRecentSales(salesRes.data!)

            // Calculate monthly sales total
            if (monthlySalesRes.success && monthlySalesRes.data) {
                const total = monthlySalesRes.data.reduce((sum: number, sale: Sale) => sum + sale.total, 0)
                setMonthlySales(total)
            }

            // Show toast for critical alerts only if the count increased
            if (alertsRes.success && alertsRes.data) {
                const criticalAlerts = alertsRes.data.filter(
                    (a: Alert) => a.type === 'OUT_OF_STOCK' || a.type === 'EXPIRED'
                )
                if (criticalAlerts.length > 0) {
                    if (lastAlertCountRef.current !== -1 && criticalAlerts.length > lastAlertCountRef.current) {
                        toast.warning(`${criticalAlerts.length} critical alert(s) require attention`)
                    }
                    lastAlertCountRef.current = criticalAlerts.length
                } else {
                    lastAlertCountRef.current = 0
                }
            }
        } catch (error) {
            console.error('Failed to load dashboard data:', error)
        } finally {
            setIsLoading(false)
        }
    }

    const formatCurrency = useCurrencyFormatter()

    const alertVariants: Record<Alert['type'], 'destructive' | 'warning' | 'secondary'> = {
        OUT_OF_STOCK: 'destructive',
        EXPIRED: 'destructive',
        LOW_STOCK: 'warning',
        EXPIRING_SOON: 'warning',
        DEFECTIVE: 'destructive',
        SUBSCRIPTION_EXPIRY: 'warning',
    }

    if (isLoading) {
        return (
            <div className="flex h-full items-center justify-center">
                <div className="text-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto" />
                    <p className="mt-2 text-muted-foreground">Loading dashboard...</p>
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-6">

            {/* Stats Cards */}
            <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-5">
                <SpotlightCard className="cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]" onClick={() => setSelectedMetric('revenue')}>
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-sm font-medium">Today's Revenue</CardTitle>
                        <DollarSign className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{formatCurrency(stats?.todaySales ?? 0)}</div>
                        <p className="text-xs text-muted-foreground mt-1">
                            {stats?.todaySalesCount ?? 0} {stats?.todaySalesCount === 1 ? 'sale' : 'sales'} today
                        </p>
                    </CardContent>
                </SpotlightCard>

                <SpotlightCard className="cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]" onClick={() => setSelectedMetric('products')}>
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-sm font-medium">Products</CardTitle>
                        <Package className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{stats?.totalProducts ?? 0}</div>
                        <p className="text-xs text-muted-foreground">Active items in catalog</p>
                    </CardContent>
                </SpotlightCard>

                <SpotlightCard className="cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]" onClick={() => setSelectedMetric('lowStock')}>
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-sm font-medium">Low Stock</CardTitle>
                        <AlertTriangle className="h-4 w-4 text-yellow-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-yellow-600">{stats?.lowStockCount ?? 0}</div>
                        <p className="text-xs text-muted-foreground">Items need restocking</p>
                    </CardContent>
                </SpotlightCard>

                <SpotlightCard className="cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]" onClick={() => setSelectedMetric('expired')}>
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-sm font-medium">Expired</CardTitle>
                        <Clock className="h-4 w-4 text-red-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-red-600">{stats?.expiredCount ?? 0}</div>
                        <p className="text-xs text-muted-foreground">Batches past expiry</p>
                    </CardContent>
                </SpotlightCard>

                <SpotlightCard className="cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]" onClick={() => setSelectedMetric('customers')}>
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-sm font-medium">Customers</CardTitle>
                        <Users className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{stats?.totalCustomers ?? 0}</div>
                        <p className="text-xs text-muted-foreground">Total registered</p>
                    </CardContent>
                </SpotlightCard>
            </div>

            {/* Monthly Target Progress */}
            <div className="grid gap-4 md:grid-cols-3">
                <SpotlightCard className="md:col-span-1" onClick={() => setSelectedMetric('monthlyTarget')}>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium flex items-center gap-2">
                            <Target className="h-4 w-4" />
                            Monthly Sales Target
                        </CardTitle>
                        <CardDescription>
                            {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center gap-4">
                            <div className="relative w-32 h-32 shrink-0">
                                <Chart
                                    key={`progress-${chartMode}-${progressPercentage}`}
                                    options={{
                                        chart: { 
                                            type: 'radialBar', 
                                            background: 'transparent', 
                                            animations: { enabled: false },
                                            dropShadow: { enabled: true, top: 3, left: 0, blur: 4, opacity: 0.24 } 
                                        },
                                        theme: { mode: chartMode },
                                        plotOptions: {
                                            radialBar: {
                                                hollow: { size: '65%', dropShadow: { enabled: true, top: 2, left: 0, blur: 4, opacity: 0.15 } },
                                                track: { background: chartMode === 'dark' ? '#1f2937' : '#E8E2D8', strokeWidth: '100%', dropShadow: { enabled: true, top: 2, left: 0, blur: 3, opacity: chartMode === 'dark' ? 0.4 : 0.08 } },
                                                dataLabels: {
                                                    name: { show: false },
                                                    value: { show: true, fontSize: '24px', fontWeight: 'bold', color: chartMode === 'dark' ? '#fff' : '#1F1D1A', formatter: (val) => val + "%" }
                                                }
                                            }
                                        },
                                        fill: { type: 'gradient', gradient: { shade: 'dark', type: 'horizontal', shadeIntensity: 0.5, gradientToColors: ['#ec8353'], inverseColors: true, opacityFrom: 1, opacityTo: 1, stops: [0, 100] } },
                                        stroke: { lineCap: 'round' },
                                        colors: ['#e8732a']
                                    }}
                                    series={[progressPercentage]}
                                    type="radialBar"
                                    height={200}
                                />
                            </div>
                            <div className="flex-1 space-y-2">
                                <div>
                                    <p className="text-xs text-muted-foreground">Current</p>
                                    <p className="text-lg font-bold">{formatCurrency(monthlySales)}</p>
                                </div>
                                <div>
                                    <p className="text-xs text-muted-foreground">Target</p>
                                    <p className="text-lg font-semibold text-muted-foreground">
                                        {formatCurrency(monthlyTarget)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-muted-foreground">Remaining</p>
                                    <p className="text-sm font-medium">
                                        {monthlySales >= monthlyTarget
                                            ? '🎉 Target achieved!'
                                            : `${formatCurrency(monthlyTarget - monthlySales)} to go`
                                        }
                                    </p>
                                </div>
                            </div>
                        </div>
                    </CardContent>
                </SpotlightCard>

                {/* Today's Sales Wave Chart */}
                <SpotlightCard className="md:col-span-2" onClick={() => setSelectedMetric('todaySalesChart')}>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium flex items-center gap-2">
                            <TrendingUp className="h-4 w-4" />
                            Today's Sales
                        </CardTitle>
                        <CardDescription>
                            Hourly revenue breakdown • {new Date().toLocaleDateString()}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="w-full h-[120px]">
                            {todaySalesData.length > 0 ? (
                                    <Chart
                                        key={`today-${chartMode}-${todaySalesData.length}`}
                                        options={{
                                            colors: ['#e8732a'],
                                            chart: {
                                                type: 'area',
                                                toolbar: { show: false },
                                                zoom: { enabled: false },
                                                background: 'transparent',
                                                animations: { enabled: false }
                                            },
                                            theme: { mode: chartMode },
                                            dataLabels: { enabled: false },
                                            stroke: { curve: 'smooth', width: 3, colors: ['#e8732a'] },
                                            fill: {
                                                type: 'gradient',
                                                gradient: {
                                                    shadeIntensity: 1,
                                                    opacityFrom: 0.5,
                                                    opacityTo: 0.0,
                                                    stops: [0, 90, 100],
                                                    colorStops: [
                                                        { offset: 0, color: '#e8732a', opacity: 0.6 },
                                                        { offset: 100, color: '#f1a47f', opacity: 0.05 }
                                                    ]
                                                }
                                            },
                                            xaxis: {
                                                categories: todaySalesData.map(d => d.hour),
                                                axisBorder: { show: false },
                                                axisTicks: { show: false },
                                                labels: { style: { colors: chartMode === 'dark' ? '#94A3B8' : '#6F675F', fontSize: '12px' } },
                                                crosshairs: { stroke: { color: '#e8732a', dashArray: 4 } }
                                            },
                                            yaxis: { show: false },
                                            grid: { show: false, padding: { left: -10, right: 0, bottom: 0, top: -10 } },
                                            markers: { size: 0, hover: { size: 6, sizeOffset: 3 }, colors: ['#e8732a'], strokeColors: '#fff', strokeWidth: 2 },
                                            tooltip: {
                                                theme: chartMode,
                                                marker: {
                                                    show: true,
                                                    fillColors: ['#e8732a']
                                                },
                                                y: { formatter: function (val) { return currencySymbol + val.toFixed(2) } }
                                            }
                                        }}
                                        series={[{ name: 'Sales', data: todaySalesData.map(d => d.sales) }]}
                                        type="area"
                                        height={120}
                                    />
                            ) : (
                                <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
                                    No sales yet today
                                </div>
                            )}
                        </div>
                    </CardContent>
                </SpotlightCard>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
                {/* Alerts Card */}
                <SpotlightCard onClick={() => setSelectedMetric('alerts')}>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5" />
                            Alerts
                        </CardTitle>
                        <CardDescription>Issues requiring attention</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {alerts.length === 0 ? (
                            <p className="text-sm text-muted-foreground text-center py-4">
                                No alerts - everything looks good!
                            </p>
                        ) : (
                            <div className="space-y-3">
                                {alerts.map((alert, index) => (
                                    <div key={index} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                                        <div className="flex items-center gap-3">
                                            {alert.type === 'LOW_STOCK' || alert.type === 'EXPIRING_SOON' ? (
                                                <Clock className="h-4 w-4 text-yellow-500" />
                                            ) : (
                                                <AlertTriangle className="h-4 w-4 text-destructive" />
                                            )}
                                            <div>
                                                <p className="text-sm font-medium">{alert.title}</p>
                                                <p className="text-xs text-muted-foreground">{alert.message}</p>
                                            </div>
                                        </div>
                                        <Badge variant={alertVariants[alert.type]}>
                                            {alert.count}
                                        </Badge>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </SpotlightCard>

                {/* Recent Sales */}
                <SpotlightCard onClick={() => setSelectedMetric('recentSales')}>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <TrendingUp className="h-5 w-5" />
                            Recent Sales
                        </CardTitle>
                        <CardDescription>Latest transactions</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <ScrollArea className="h-[250px]">
                            {recentSales.length === 0 ? (
                                <p className="text-sm text-muted-foreground text-center py-4">
                                    No sales yet
                                </p>
                            ) : (
                                <div className="space-y-3">
                                    {recentSales.map((sale) => (
                                        <div
                                            key={sale.id}
                                            className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted cursor-pointer transition-colors"
                                            onClick={() => {
                                                setSelectedSale(sale)
                                                setReceiptDialogOpen(true)
                                            }}
                                        >
                                            <div>
                                                <p className="text-sm font-medium">{sale.saleNumber}</p>
                                                <p className="text-xs text-muted-foreground">
                                                    {sale.customer?.name || 'Walk-in'} • {sale.items.length} items
                                                </p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-sm font-bold">{formatCurrency(sale.total)}</p>
                                                <p className="text-xs text-muted-foreground">
                                                    {new Date(sale.createdAt).toLocaleTimeString()}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </ScrollArea>
                    </CardContent>
                </SpotlightCard>
            </div>

            {/* Receipt Dialog */}
            <ReceiptDialog
                sale={selectedSale}
                open={receiptDialogOpen}
                onOpenChange={setReceiptDialogOpen}
            />

            {/* Metric Detail Modal */}
            <SpringModal isOpen={selectedMetric !== null} setIsOpen={(open) => !open && setSelectedMetric(null)} className="w-[95vw] md:w-[800px] max-w-full">
                {selectedMetric && (
                    <MetricDetailContent metric={selectedMetric} currencySymbol={currencySymbol} />
                )}
            </SpringModal>
        </div>
    )
}

function MetricDetailContent({ metric, currencySymbol }: { metric: string, currencySymbol: string }) {
    const [data, setData] = useState<any[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        let isMounted = true
        const fetchData = async () => {
            setLoading(true)
            try {
                const now = new Date()
                const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
                const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59).toISOString()

                if (metric === 'revenue') {
                    const res = await window.electronAPI.sales.getByDateRange(startOfToday, endOfToday)
                    if (res.success && isMounted) setData(res.data || [])
                } else if (metric === 'products') {
                    const res = await window.electronAPI.products.getAll()
                    if (res.success && isMounted) setData(res.data || [])
                } else if (metric === 'lowStock') {
                    const res = await window.electronAPI.inventory.getLowStock()
                    if (res.success && isMounted) setData(res.data || [])
                } else if (metric === 'expired') {
                    const res = await window.electronAPI.inventory.getDefective()
                    // Filter specifically for EXPIRED or use getExpiring(0) but getDefective might contain expired status
                    // Actually, let's just use getDefective since it returns InventoryBatch[] which matches our Expired items usually
                    // Or we can just fetch all expiring in 0 days
                    const expRes = await window.electronAPI.inventory.getExpiring(0)
                    if (expRes.success && isMounted) setData(expRes.data || [])
                } else if (metric === 'customers') {
                    const res = await window.electronAPI.customers.getAll()
                    if (res.success && isMounted) {
                        const sorted = (res.data || []).sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                        setData(sorted)
                    }
                } else if (metric === 'monthlyTarget') {
                    // Fetch all sales for this month
                    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
                    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59).toISOString()
                    const res = await window.electronAPI.sales.getByDateRange(startOfMonth, endOfMonth)
                    if (res.success && isMounted) setData(res.data || [])
                } else if (metric === 'todaySalesChart') {
                    const res = await window.electronAPI.sales.getByDateRange(startOfToday, endOfToday)
                    if (res.success && isMounted) setData(res.data || [])
                } else if (metric === 'alerts') {
                    const res = await window.electronAPI.dashboard.getAlerts()
                    if (res.success && isMounted) setData(res.data || [])
                } else if (metric === 'recentSales') {
                    const res = await window.electronAPI.dashboard.getRecentSales(50)
                    if (res.success && isMounted) setData(res.data || [])
                }
            } catch (err) {
                console.error(err)
            } finally {
                if (isMounted) setLoading(false)
            }
        }
        fetchData()
        return () => { isMounted = false }
    }, [metric])

    if (loading) {
        return (
            <div className="p-8 flex justify-center items-center h-[400px]">
                <div className="animate-spin rounded-full h-8 w-8 border-4 border-primary border-t-transparent"></div>
            </div>
        )
    }

    const renderContent = () => {
        switch (metric) {
            case 'revenue':
                return (
                    <>
                        <CardHeader>
                            <CardTitle>Today's Sales</CardTitle>
                            <CardDescription>Detailed list of all transactions made today</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <ScrollArea className="h-[400px]">
                                {data.length === 0 ? <p className="text-muted-foreground text-center py-8">No sales today</p> : (
                                    <div className="space-y-4">
                                        {data.map(sale => (
                                            <div key={sale.id} className="flex justify-between items-center p-4 bg-muted/50 rounded-lg">
                                                <div>
                                                    <p className="font-semibold">{sale.saleNumber}</p>
                                                    <p className="text-xs text-muted-foreground">{new Date(sale.createdAt).toLocaleTimeString()} • {sale.items?.length || 0} items</p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="font-bold">{currencySymbol}{sale.total.toFixed(2)}</p>
                                                    <Badge variant="outline">{sale.paymentType}</Badge>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </ScrollArea>
                        </CardContent>
                    </>
                )
            case 'products':
                const activeCount = data.filter(p => p.isActive).length
                return (
                    <>
                        <CardHeader>
                            <CardTitle>Product Catalog Overview</CardTitle>
                            <CardDescription>Quick summary of your inventory items</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="flex gap-4 mb-6">
                                <div className="p-4 bg-primary/10 text-primary rounded-lg flex-1">
                                    <p className="text-sm">Total Products</p>
                                    <p className="text-2xl font-bold">{data.length}</p>
                                </div>
                                <div className="p-4 bg-green-500/10 text-green-500 rounded-lg flex-1">
                                    <p className="text-sm">Active</p>
                                    <p className="text-2xl font-bold">{activeCount}</p>
                                </div>
                                <div className="p-4 bg-destructive/10 text-destructive rounded-lg flex-1">
                                    <p className="text-sm">Inactive</p>
                                    <p className="text-2xl font-bold">{data.length - activeCount}</p>
                                </div>
                            </div>
                            <h4 className="font-semibold mb-2">Recently Added</h4>
                            <ScrollArea className="h-[250px]">
                                <div className="space-y-2">
                                    {data.slice(0, 10).map(p => (
                                        <div key={p.id} className="flex justify-between p-3 bg-muted/30 rounded border border-border/50">
                                            <span>{p.name} <span className="text-xs text-muted-foreground ml-2">{p.sku}</span></span>
                                            <span>{currencySymbol}{p.price.toFixed(2)}</span>
                                        </div>
                                    ))}
                                </div>
                            </ScrollArea>
                        </CardContent>
                    </>
                )
            case 'lowStock':
                return (
                    <>
                        <CardHeader>
                            <CardTitle className="text-yellow-500 flex items-center gap-2"><AlertTriangle className="w-5 h-5" /> Low Stock Alerts</CardTitle>
                            <CardDescription>Items that are currently below their minimum stock threshold</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <ScrollArea className="h-[400px]">
                                {data.length === 0 ? <p className="text-muted-foreground text-center py-8">No low stock items!</p> : (
                                    <div className="space-y-3">
                                        {data.map(inv => (
                                            <div key={inv.id} className="flex justify-between items-center p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
                                                <div>
                                                    <p className="font-semibold">{inv.product?.name}</p>
                                                    <p className="text-xs text-muted-foreground">SKU: {inv.product?.sku}</p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="font-bold text-yellow-600 dark:text-yellow-400">{inv.quantity} in stock</p>
                                                    <p className="text-xs text-muted-foreground">Min required: {inv.minStock}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </ScrollArea>
                        </CardContent>
                    </>
                )
            case 'expired':
                return (
                    <>
                        <CardHeader>
                            <CardTitle className="text-destructive flex items-center gap-2"><AlertTriangle className="w-5 h-5" /> Expired Batches</CardTitle>
                            <CardDescription>Items that have passed their expiration date</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <ScrollArea className="h-[400px]">
                                {data.length === 0 ? <p className="text-muted-foreground text-center py-8">No expired items!</p> : (
                                    <div className="space-y-3">
                                        {data.map(batch => (
                                            <div key={batch.id} className="flex justify-between items-center p-4 bg-destructive/10 border border-destructive/20 rounded-lg">
                                                <div>
                                                    <p className="font-semibold">Batch: {batch.batchNo}</p>
                                                    <p className="text-xs text-muted-foreground">Expired: {new Date(batch.expiryDate).toLocaleDateString()}</p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="font-bold text-destructive">{batch.quantity} units</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </ScrollArea>
                        </CardContent>
                    </>
                )
            case 'customers':
                return (
                    <>
                        <CardHeader>
                            <CardTitle>Recent Customers</CardTitle>
                            <CardDescription>Latest customer registrations</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <ScrollArea className="h-[400px]">
                                {data.length === 0 ? <p className="text-muted-foreground text-center py-8">No customers registered</p> : (
                                    <div className="space-y-3">
                                        {data.slice(0, 15).map(customer => (
                                            <div key={customer.id} className="flex justify-between items-center p-4 bg-muted/50 rounded-lg">
                                                <div>
                                                    <p className="font-semibold">{customer.name}</p>
                                                    <p className="text-xs text-muted-foreground">{customer.email || customer.phone || 'No contact info'}</p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-xs text-muted-foreground">Joined</p>
                                                    <p className="text-sm">{new Date(customer.createdAt).toLocaleDateString()}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </ScrollArea>
                        </CardContent>
                    </>
                )
            case 'monthlyTarget':
                // Group sales by day for the chart
                const dailySales = new Map<number, number>()
                const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate()
                for (let i = 1; i <= daysInMonth; i++) dailySales.set(i, 0)
                
                data.forEach((sale: any) => {
                    const day = new Date(sale.createdAt).getDate()
                    dailySales.set(day, (dailySales.get(day) || 0) + sale.total)
                })
                
                const barData = Array.from(dailySales.entries()).map(([day, total]) => ({
                    x: `Day ${day}`,
                    y: Math.round(total * 100) / 100
                }))

                return (
                    <>
                        <CardHeader>
                            <CardTitle>Monthly Progress Detail</CardTitle>
                            <CardDescription>Daily sales breakdown for {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="w-full h-[350px]">
                                <Chart
                                    options={{
                                        chart: { 
                                            type: 'bar', 
                                            toolbar: { show: false }, 
                                            background: 'transparent',
                                            animations: { enabled: false }
                                        },
                                        theme: { mode: 'dark' }, // Fallback, would ideally use chartMode
                                        plotOptions: { bar: { borderRadius: 4, dataLabels: { position: 'top' } } },
                                        dataLabels: { enabled: false },
                                        xaxis: { type: 'category' },
                                        colors: ['#e8732a'],
                                        tooltip: {
                                            marker: {
                                                show: true,
                                                fillColors: ['#e8732a']
                                            },
                                            y: { formatter: (val) => currencySymbol + val.toFixed(2) }
                                        }
                                    }}
                                    series={[{ name: 'Sales', data: barData }]}
                                    type="bar"
                                    height={350}
                                />
                            </div>
                        </CardContent>
                    </>
                )
            case 'todaySalesChart':
                const hourlySalesMap = new Map<number, number>()
                for (let i = 0; i < 24; i++) hourlySalesMap.set(i, 0)
                data.forEach((sale: any) => {
                    const hour = new Date(sale.createdAt).getHours()
                    hourlySalesMap.set(hour, (hourlySalesMap.get(hour) || 0) + sale.total)
                })
                
                const currentHour = new Date().getHours()
                const expandedChartData = Array.from(hourlySalesMap.entries())
                    .filter(([hour]) => hour <= currentHour + 1)
                    .map(([hour, sales]) => ({
                        x: hour.toString().padStart(2, '0') + ':00',
                        y: Math.round(sales * 100) / 100
                    }))

                return (
                    <>
                        <CardHeader>
                            <CardTitle>Today's Sales Breakdown</CardTitle>
                            <CardDescription>Interactive chart showing hourly transaction volume</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="w-full h-[350px]">
                                <Chart
                                    options={{
                                        chart: { 
                                            type: 'area', 
                                            toolbar: { show: true }, 
                                            background: 'transparent',
                                            animations: { enabled: false }
                                        },
                                        theme: { mode: 'dark' },
                                        stroke: { curve: 'smooth', width: 3, colors: ['#e8732a'] },
                                        fill: {
                                            type: 'gradient',
                                            gradient: {
                                                shadeIntensity: 1, opacityFrom: 0.6, opacityTo: 0.1, stops: [0, 90, 100],
                                                colorStops: [{ offset: 0, color: '#e8732a', opacity: 0.6 }, { offset: 100, color: '#f1a47f', opacity: 0.1 }]
                                            }
                                        },
                                        xaxis: { type: 'category' },
                                        yaxis: { labels: { formatter: (val) => currencySymbol + val.toFixed(0) } },
                                        markers: {
                                            size: 4,
                                            colors: ['#e8732a'],
                                            strokeColors: '#ffffff',
                                            strokeWidth: 2,
                                            hover: { size: 7 }
                                        },
                                        tooltip: {
                                            marker: {
                                                show: true,
                                                fillColors: ['#e8732a']
                                            },
                                            y: { formatter: (val) => currencySymbol + val.toFixed(2) }
                                        }
                                    }}
                                    series={[{ name: 'Sales Volume', data: expandedChartData }]}
                                    type="area"
                                    height={350}
                                />
                            </div>
                        </CardContent>
                    </>
                )
            case 'alerts':
                return (
                    <>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5" /> All Alerts</CardTitle>
                            <CardDescription>Comprehensive list of system notifications</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <ScrollArea className="h-[400px]">
                                {data.length === 0 ? <p className="text-muted-foreground text-center py-8">No alerts found.</p> : (
                                    <div className="space-y-3">
                                        {data.map((alert: any, idx: number) => (
                                            <div key={idx} className="flex items-center justify-between p-4 bg-muted/50 rounded-lg">
                                                <div>
                                                    <p className="font-semibold text-lg">{alert.title}</p>
                                                    <p className="text-sm text-muted-foreground">{alert.message}</p>
                                                </div>
                                                <Badge variant="outline" className="text-lg px-4 py-1">{alert.count}</Badge>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </ScrollArea>
                        </CardContent>
                    </>
                )
            case 'recentSales':
                return (
                    <>
                        <CardHeader>
                            <CardTitle>Recent Transactions</CardTitle>
                            <CardDescription>The last 50 sales made in the system</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <ScrollArea className="h-[400px]">
                                {data.length === 0 ? <p className="text-muted-foreground text-center py-8">No recent transactions.</p> : (
                                    <div className="space-y-3">
                                        {data.map((sale: any) => (
                                            <div key={sale.id} className="flex justify-between items-center p-4 bg-muted/50 rounded-lg">
                                                <div>
                                                    <p className="font-semibold">{sale.saleNumber}</p>
                                                    <p className="text-xs text-muted-foreground">{sale.customer?.name || 'Walk-in'} • {new Date(sale.createdAt).toLocaleString()}</p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="font-bold">{currencySymbol}{sale.total.toFixed(2)}</p>
                                                    <Badge variant="outline">{sale.paymentType}</Badge>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </ScrollArea>
                        </CardContent>
                    </>
                )
            default:
                return null
        }
    }

    return (
        <div className="flex flex-col h-full">
            {renderContent()}
        </div>
    )
}
