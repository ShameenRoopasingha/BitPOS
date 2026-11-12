// Reports Page - Printable Sales Reports with Wave Chart
import React, { useState, useEffect, useCallback, useRef } from 'react'
import {
    BarChart3, Calendar, Printer, TrendingUp, DollarSign,
    ShoppingCart, CreditCard, Banknote, Smartphone, FileText,
    ChevronDown
} from 'lucide-react'
import Chart from 'react-apexcharts'
import _ from 'lodash'
import { useCurrencyFormatter } from '@/renderer/hooks/useCurrencyFormatter'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/renderer/components/ui/card'
import { Button } from '@/renderer/components/ui/button'
import { Input } from '@/renderer/components/ui/input'
import { Label } from '@/renderer/components/ui/label'
import { Separator } from '@/renderer/components/ui/separator'
import { Badge } from '@/renderer/components/ui/badge'
import { ScrollArea } from '@/renderer/components/ui/scroll-area'
import { useAppDispatch, useAppSelector } from '@/renderer/store/hooks'
import { setPageHeader } from '@/renderer/store/slices/uiSlice'
import { toast } from 'react-toastify'
import { format, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear, subDays } from 'date-fns'
import type { Sale, PaymentType } from '@/shared/types'
import { TierGate } from '@/renderer/components/TierGate'
import { SpotlightCard } from '@/renderer/components/ui/spotlight-card'

type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom'

interface ReportData {
    sales: Sale[]
    totalRevenue: number
    totalTransactions: number
    averageSale: number
    paymentBreakdown: { type: PaymentType; count: number; amount: number }[]
    chartData: { date: string; revenue: number; transactions: number }[]
    topProducts: { name: string; quantity: number; revenue: number }[]
}

export function ReportsPage() {
    const dispatch = useAppDispatch()
    const printRef = useRef<HTMLDivElement>(null)

    const [period, setPeriod] = useState<ReportPeriod>('daily')
    const [customStartDate, setCustomStartDate] = useState('')
    const [customEndDate, setCustomEndDate] = useState('')
    const [isLoading, setIsLoading] = useState(false)
    const [reportData, setReportData] = useState<ReportData | null>(null)
    const { currencySymbol, businessName, businessAddress, businessPhone } = useAppSelector((state) => state.settings)
    const theme = useAppSelector((state) => state.ui.theme)
    const chartMode = theme === 'dark' ? 'dark' : 'light'

    useEffect(() => {
        dispatch(setPageHeader({
            title: 'Reports',
            subtitle: 'Sales Analytics & Printable Reports',
            iconName: 'FileText'
        }))
    }, [dispatch])

    const getDateRange = useCallback(() => {
        const now = new Date()
        switch (period) {
            case 'daily':
                return { start: startOfDay(now), end: endOfDay(now) }
            case 'weekly':
                return { start: startOfWeek(now, { weekStartsOn: 1 }), end: endOfWeek(now, { weekStartsOn: 1 }) }
            case 'monthly':
                return { start: startOfMonth(now), end: endOfMonth(now) }
            case 'yearly':
                return { start: startOfYear(now), end: endOfYear(now) }
            case 'custom':
                return {
                    start: customStartDate ? new Date(customStartDate) : subDays(now, 30),
                    end: customEndDate ? new Date(customEndDate) : now
                }
            default:
                return { start: startOfDay(now), end: endOfDay(now) }
        }
    }, [period, customStartDate, customEndDate])

    const loadReport = useCallback(async () => {
        setIsLoading(true)
        try {
            const { start, end } = getDateRange()
            const result = await window.electronAPI.sales.getByDateRange(
                start.toISOString(),
                end.toISOString()
            )

            if (result.success && result.data) {
                // Feature 22: Ensure voided transactions are excluded from report summaries
                const sales = (result.data as Sale[]).filter((s) => s.status !== 'VOIDED')

                // Calculate totals
                const totalRevenue = _.sumBy(sales, 'total') || 0
                const totalTransactions = sales.length
                const averageSale = totalTransactions > 0 ? totalRevenue / totalTransactions : 0

                // Payment breakdown
                const paymentGroups = _.groupBy(sales, 'paymentType')
                const paymentBreakdown = _.map(paymentGroups, (group, type) => ({
                    type: type as PaymentType,
                    count: group.length,
                    amount: _.sumBy(group, 'total')
                }))

                // Chart data - group by date
                const dateGroups = _.groupBy(sales, sale => format(new Date(sale.createdAt), 'MMM dd'))
                const chartData = _.map(dateGroups, (group, date) => ({
                    date,
                    revenue: _.sumBy(group, 'total'),
                    transactions: group.length
                }))

                // Top products
                const allItems = _.flatMap(sales, 'items')
                const productGroups = _.groupBy(allItems, item => item?.product?.name || 'Unknown')
                const topProducts = _(productGroups)
                    .map((group, name) => ({
                        name,
                        quantity: _.sumBy(group, 'quantity'),
                        revenue: _.sumBy(group, 'total')
                    }))
                    .orderBy(['revenue'], ['desc'])
                    .take(5)
                    .value()

                setReportData({
                    sales,
                    totalRevenue,
                    totalTransactions,
                    averageSale,
                    paymentBreakdown,
                    chartData,
                    topProducts
                })
            }
        } catch (error) {
            toast.error('Failed to load report data')
        } finally {
            setIsLoading(false)
        }
    }, [getDateRange])

    useEffect(() => {
        loadReport()
    }, [period])

    const handlePrint = () => {
        if (!printRef.current || !reportData) {
            toast.error('No report data to print')
            return
        }

        const { start, end } = getDateRange()
        const periodLabel = period === 'custom'
            ? `${format(start, 'MMM dd, yyyy')} - ${format(end, 'MMM dd, yyyy')}`
            : period.charAt(0).toUpperCase() + period.slice(1) + ' Report'

        const printWindow = window.open('', '_blank', 'width=400,height=600')
        if (!printWindow) {
            toast.error('Could not open print window')
            return
        }

        const chartSvg = printRef.current.querySelector('.apexcharts-canvas svg, .recharts-wrapper svg')
        const chartHtml = chartSvg ? chartSvg.outerHTML : ''

        printWindow.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Sales Report - ${periodLabel}</title>
                <style>
                    @page { size: 80mm auto; margin: 2mm; }
                    * { margin: 0; padding: 0; box-sizing: border-box; }
                    body { 
                        font-family: 'Courier New', monospace; 
                        font-size: 10px;
                        width: 76mm;
                        padding: 2mm;
                    }
                    .header { text-align: center; margin-bottom: 3mm; }
                    .header h1 { font-size: 14px; margin-bottom: 2px; }
                    .header p { font-size: 8px; color: #666; }
                    .divider { 
                        border-top: 1px dashed #000; 
                        margin: 2mm 0; 
                    }
                    .stat-row { 
                        display: flex; 
                        justify-content: space-between; 
                        margin: 1mm 0;
                    }
                    .stat-label { color: #666; }
                    .stat-value { font-weight: bold; }
                    .section-title { 
                        font-weight: bold; 
                        font-size: 11px;
                        margin: 3mm 0 1mm 0;
                    }
                    .product-row {
                        display: flex;
                        justify-content: space-between;
                        font-size: 9px;
                        margin: 0.5mm 0;
                    }
                    .chart-container {
                        margin: 3mm 0;
                        text-align: center;
                    }
                    .chart-container svg {
                        max-width: 100%;
                        height: 60mm;
                    }
                    .footer {
                        text-align: center;
                        font-size: 8px;
                        color: #666;
                        margin-top: 3mm;
                    }
                </style>
            </head>
            <body>
                <div class="header">
                    <h1>${businessName || 'POS & IMS'} Sales Report</h1>
                    <p>Period: ${format(start, 'PP')} to ${format(end, 'PP')}</p>
                    ${businessAddress ? `<p style="margin-top: 4px; font-size: 12px; font-weight: normal;">${businessAddress}</p>` : ''}
                    ${businessPhone ? `<p style="font-size: 12px; font-weight: normal;">Tel: ${businessPhone}</p>` : ''}
                    <p>Generated: ${format(new Date(), 'MMM dd, yyyy HH:mm')}</p>
                </div>
                
                <div class="divider"></div>
                
                <div class="stat-row">
                    <span class="stat-label">Total Revenue:</span>
                    <span class="stat-value">$${reportData.totalRevenue.toFixed(2)}</span>
                </div>
                <div class="stat-row">
                    <span class="stat-label">Transactions:</span>
                    <span class="stat-value">${reportData.totalTransactions}</span>
                </div>
                <div class="stat-row">
                    <span class="stat-label">Avg. Sale:</span>
                    <span class="stat-value">$${reportData.averageSale.toFixed(2)}</span>
                </div>
                
                <div class="divider"></div>
                
                <div class="section-title">💳 Payment Methods</div>
                ${reportData.paymentBreakdown.map(p => `
                    <div class="stat-row">
                        <span class="stat-label">${p.type}:</span>
                        <span class="stat-value">${p.count}x / $${p.amount.toFixed(2)}</span>
                    </div>
                `).join('')}
                
                <div class="divider"></div>
                
                <div class="section-title">🏆 Top Products</div>
                ${reportData.topProducts.map((p, i) => `
                    <div class="product-row">
                        <span>${i + 1}. ${p.name.substring(0, 20)}</span>
                        <span>x${p.quantity} / $${p.revenue.toFixed(2)}</span>
                    </div>
                `).join('')}
                
                <div class="divider"></div>
                
                <div class="section-title">📈 Sales Trend</div>
                <div class="chart-container">
                    ${chartHtml || '<p>Chart not available</p>'}
                </div>
                
                <div class="divider"></div>
                
                <div class="footer">
                    <p>Thank you for your business!</p>
                    <p>${businessName || 'POS & IMS System'}</p>
                </div>
                
                <script>
                    setTimeout(() => { window.print(); window.close(); }, 500);
                </script>
            </body>
            </html>
        `)
        printWindow.document.close()
        toast.success('Report sent to printer!')
    }

    const formatCurrency = useCurrencyFormatter()

    const getPeriodLabel = () => {
        const { start, end } = getDateRange()
        switch (period) {
            case 'daily':
                return format(start, 'MMMM dd, yyyy')
            case 'weekly':
                return `${format(start, 'MMM dd')} - ${format(end, 'MMM dd, yyyy')}`
            case 'monthly':
                return format(start, 'MMMM yyyy')
            case 'yearly':
                return format(start, 'yyyy')
            case 'custom':
                return `${format(start, 'MMM dd')} - ${format(end, 'MMM dd, yyyy')}`
            default:
                return ''
        }
    }

    return (
        <div className="flex flex-col h-[calc(100vh-7rem)] gap-4">
            {/* Controls */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-2 overflow-x-auto w-full pb-2 md:pb-0 touch-pan-x no-scrollbar">
                    {(['daily', 'weekly', 'monthly', 'yearly'] as ReportPeriod[]).map((p) => (
                        <Button
                            key={p}
                            variant={period === p ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setPeriod(p)}
                        >
                            {p.charAt(0).toUpperCase() + p.slice(1)}
                        </Button>
                    ))}
                    <Button
                        variant={period === 'custom' ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setPeriod('custom')}
                    >
                        <Calendar className="h-4 w-4 mr-1" />
                        Custom
                    </Button>
                </div>

                {period === 'custom' && (
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 w-full md:w-auto">
                        <Input
                            type="date"
                            value={customStartDate}
                            onChange={(e) => setCustomStartDate(e.target.value)}
                            className="w-36 h-9"
                        />
                        <span className="text-muted-foreground">to</span>
                        <Input
                            type="date"
                            value={customEndDate}
                            onChange={(e) => setCustomEndDate(e.target.value)}
                            className="w-36 h-9"
                        />
                        <Button size="sm" onClick={loadReport}>
                            Apply
                        </Button>
                    </div>
                )}

                <Button onClick={handlePrint} disabled={!reportData || isLoading} className="w-full md:w-auto">
                    <Printer className="h-4 w-4 mr-2" />
                    Print Report
                </Button>
            </div>

            <ScrollArea className="flex-1">
                <div ref={printRef} className="space-y-4 pr-4">
                    {/* Period Header */}
                    <div className="flex items-center gap-2">
                        <BarChart3 className="h-5 w-5 text-muted-foreground" />
                        <h2 className="text-lg font-semibold">{getPeriodLabel()}</h2>
                        {isLoading && (
                            <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                        )}
                    </div>

                    {/* Summary Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
                        <SpotlightCard>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1">
                                    <DollarSign className="h-3 w-3" />
                                    Total Revenue
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">
                                    {formatCurrency(reportData?.totalRevenue || 0)}
                                </div>
                            </CardContent>
                        </SpotlightCard>

                        <SpotlightCard>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1">
                                    <ShoppingCart className="h-3 w-3" />
                                    Transactions
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">
                                    {reportData?.totalTransactions || 0}
                                </div>
                            </CardContent>
                        </SpotlightCard>

                        <SpotlightCard>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1">
                                    <TrendingUp className="h-3 w-3" />
                                    Avg. Sale
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">
                                    {formatCurrency(reportData?.averageSale || 0)}
                                </div>
                            </CardContent>
                        </SpotlightCard>

                        <SpotlightCard>
                            <CardHeader className="pb-2">
                                <CardDescription className="flex items-center gap-1">
                                    <CreditCard className="h-3 w-3" />
                                    Payment Methods
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="flex gap-2">
                                    {reportData?.paymentBreakdown.map((p) => (
                                        <Badge key={p.type} variant="secondary" className="text-xs">
                                            {p.type}: {p.count}
                                        </Badge>
                                    ))}
                                </div>
                            </CardContent>
                        </SpotlightCard>
                    </div>

                    {/* Advanced Reports (Pro+) */}
                    <TierGate requiredTier={['PRO', 'ENTERPRISE']} featureName="Advanced Analytics">
                        <div className="space-y-4">
                            {/* Top Products */}
                            <SpotlightCard>
                        <CardHeader>
                            <CardTitle className="text-base flex items-center gap-2">
                                🏆 Top Selling Products
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-2">
                                {reportData?.topProducts.map((product, index) => (
                                    <div key={product.name} className="flex items-center justify-between py-2 border-b last:border-0">
                                        <div className="flex items-center gap-3">
                                            <span className="text-lg font-bold text-muted-foreground w-6">
                                                {index + 1}.
                                            </span>
                                            <span className="font-medium">{product.name}</span>
                                        </div>
                                        <div className="flex items-center gap-4">
                                            <Badge variant="outline">{product.quantity} sold</Badge>
                                            <span className="font-semibold">{formatCurrency(product.revenue)}</span>
                                        </div>
                                    </div>
                                ))}
                                {(!reportData?.topProducts || reportData.topProducts.length === 0) && (
                                    <p className="text-muted-foreground text-center py-4">No sales data available</p>
                                )}
                            </div>
                        </CardContent>
                    </SpotlightCard>

                    {/* Wave Chart */}
                    <SpotlightCard>
                        <CardHeader>
                            <CardTitle className="text-base flex items-center gap-2">
                                📈 Sales Trend
                            </CardTitle>
                            <CardDescription>Revenue over time</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="h-[300px]">
                                {reportData?.chartData && reportData.chartData.length > 0 ? (
                                    <Chart
                                        key={`report-${chartMode}-${reportData.chartData.length}`}
                                        options={{
                                            colors: ['#e8732a'],
                                            chart: {
                                                type: 'area',
                                                background: 'transparent',
                                                toolbar: { show: true },
                                                animations: { enabled: false }
                                            },
                                            theme: { mode: chartMode },
                                            dataLabels: { enabled: false },
                                            stroke: { curve: 'smooth', width: 3, colors: ['#e8732a'] },
                                            markers: {
                                                size: 0,
                                                colors: ['#e8732a'],
                                                strokeColors: '#ffffff',
                                                strokeWidth: 2,
                                                hover: {
                                                    size: 6,
                                                    sizeOffset: 3
                                                }
                                            },
                                            fill: {
                                                type: 'gradient',
                                                gradient: {
                                                    shadeIntensity: 1,
                                                    opacityFrom: 0.4,
                                                    opacityTo: 0.05,
                                                    stops: [0, 90, 100],
                                                    colorStops: [
                                                        { offset: 0, color: '#e8732a', opacity: 0.5 },
                                                        { offset: 100, color: '#f1a47f', opacity: 0.05 }
                                                    ]
                                                }
                                            },
                                            xaxis: {
                                                categories: reportData.chartData.map(d => d.date),
                                                labels: { style: { colors: chartMode === 'dark' ? '#94A3B8' : '#6F675F' } },
                                                crosshairs: {
                                                    stroke: {
                                                        color: '#e8732a',
                                                        width: 1,
                                                        dashArray: 4
                                                    }
                                                }
                                            },
                                            yaxis: {
                                                labels: {
                                                    style: { colors: chartMode === 'dark' ? '#94A3B8' : '#6F675F' },
                                                    formatter: (val) => currencySymbol + val.toLocaleString()
                                                }
                                            },
                                            tooltip: {
                                                theme: chartMode,
                                                marker: {
                                                    show: true,
                                                    fillColors: ['#e8732a']
                                                },
                                                y: {
                                                    formatter: (val) => currencySymbol + val.toLocaleString()
                                                }
                                            }
                                        }}
                                        series={[{ name: 'Revenue', data: reportData.chartData.map(d => d.revenue) }]}
                                        type="area"
                                        height={300}
                                    />
                                ) : (
                                    <div className="flex items-center justify-center h-full text-muted-foreground">
                                        No chart data available for this period
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </SpotlightCard>
                        </div>
                    </TierGate>
                </div>
            </ScrollArea>
        </div>
    )
}
