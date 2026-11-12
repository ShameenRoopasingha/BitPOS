// Settings Slice - Store user preferences (currency, region, sound, barcode, business details, etc.)
import { createSlice, PayloadAction } from '@reduxjs/toolkit'
import { getCurrencySymbol } from '@/shared/data/countries'

export type LabelType = 'barcode' | 'qrcode'
export type ReportPaperSize = 'A4' | 'Letter' | '80mm'

export interface SettingsState {
    currency: string
    currencySymbol: string
    region: string
    soundEnabled: boolean
    // Barcode printing settings
    autoPrintLabels: boolean
    labelType: LabelType
    // Monthly sales target
    monthlyTarget: number
    // Screen saver / idle mode
    screenSaverEnabled: boolean
    screenSaverTimeout: number // in minutes
    autoPrintReceipt: boolean
    // Report printing settings
    reportPaperSize: ReportPaperSize
    // Business details
    businessName: string
    ownerName: string
    businessAddress: string
    businessPhone: string
    businessEmail: string
    // Tax configuration
    taxRate: number  // e.g., 10 for 10%
    taxInclusive: boolean  // true = prices include tax
}

// Load from localStorage if available
const loadSettings = (): SettingsState => {
    try {
        const saved = localStorage.getItem('app_settings')
        if (saved) {
            const parsed = JSON.parse(saved)
            // Ensure new fields have defaults
            return {
                currency: parsed.currency || 'USD',
                currencySymbol: parsed.currencySymbol || '$',
                region: parsed.region || 'US',
                soundEnabled: parsed.soundEnabled ?? true,
                autoPrintLabels: parsed.autoPrintLabels ?? false,
                labelType: parsed.labelType || 'barcode',
                monthlyTarget: parsed.monthlyTarget ?? 10000,
                screenSaverEnabled: parsed.screenSaverEnabled ?? true,
                screenSaverTimeout: parsed.screenSaverTimeout ?? 1,
                autoPrintReceipt: parsed.autoPrintReceipt ?? true,
                reportPaperSize: parsed.reportPaperSize || 'A4',
                businessName: parsed.businessName || 'My Business',
                ownerName: parsed.ownerName || '',
                businessAddress: parsed.businessAddress || '',
                businessPhone: parsed.businessPhone || '',
                businessEmail: parsed.businessEmail || '',
                taxRate: parsed.taxRate ?? 0,
                taxInclusive: parsed.taxInclusive ?? false,
            }
        }
    } catch (e) {
        console.error('Failed to load settings:', e)
    }
    return {
        currency: 'USD',
        currencySymbol: '$',
        region: 'US',
        soundEnabled: true,
        autoPrintLabels: false,
        labelType: 'barcode',
        monthlyTarget: 10000,
        screenSaverEnabled: true,
        screenSaverTimeout: 1,
        autoPrintReceipt: true,
        reportPaperSize: 'A4',
        businessName: 'My Business',
        ownerName: '',
        businessAddress: '',
        businessPhone: '',
        businessEmail: '',
        taxRate: 0,
        taxInclusive: false,
    }
}

const initialState: SettingsState = loadSettings()

const settingsSlice = createSlice({
    name: 'settings',
    initialState,
    reducers: {
        setCurrency: (state, action: PayloadAction<string>) => {
            state.currency = action.payload
            state.currencySymbol = getCurrencySymbol(action.payload)
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setRegion: (state, action: PayloadAction<string>) => {
            state.region = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setSoundEnabled: (state, action: PayloadAction<boolean>) => {
            state.soundEnabled = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setAutoPrintLabels: (state, action: PayloadAction<boolean>) => {
            state.autoPrintLabels = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setLabelType: (state, action: PayloadAction<LabelType>) => {
            state.labelType = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setMonthlyTarget: (state, action: PayloadAction<number>) => {
            state.monthlyTarget = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setScreenSaverEnabled: (state, action: PayloadAction<boolean>) => {
            state.screenSaverEnabled = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setScreenSaverTimeout: (state, action: PayloadAction<number>) => {
            state.screenSaverTimeout = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setAutoPrintReceipt: (state, action: PayloadAction<boolean>) => {
            state.autoPrintReceipt = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setReportPaperSize: (state, action: PayloadAction<ReportPaperSize>) => {
            state.reportPaperSize = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setBusinessName: (state, action: PayloadAction<string>) => {
            state.businessName = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setOwnerName: (state, action: PayloadAction<string>) => {
            state.ownerName = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setBusinessAddress: (state, action: PayloadAction<string>) => {
            state.businessAddress = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setBusinessPhone: (state, action: PayloadAction<string>) => {
            state.businessPhone = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setBusinessEmail: (state, action: PayloadAction<string>) => {
            state.businessEmail = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setTaxRate: (state, action: PayloadAction<number>) => {
            state.taxRate = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
        setTaxInclusive: (state, action: PayloadAction<boolean>) => {
            state.taxInclusive = action.payload
            localStorage.setItem('app_settings', JSON.stringify(state))
        },
    },
})

export const {
    setCurrency, setRegion, setSoundEnabled, setAutoPrintLabels, setLabelType,
    setMonthlyTarget, setScreenSaverEnabled, setScreenSaverTimeout, setAutoPrintReceipt,
    setReportPaperSize,
    setBusinessName, setOwnerName, setBusinessAddress, setBusinessPhone, setBusinessEmail,
    setTaxRate, setTaxInclusive
} = settingsSlice.actions
export default settingsSlice.reducer

