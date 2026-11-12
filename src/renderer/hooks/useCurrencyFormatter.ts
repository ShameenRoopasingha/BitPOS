import { useCallback } from 'react'
import { useAppSelector } from '../store/hooks'

export function useCurrencyFormatter() {
    const { currency, currencySymbol } = useAppSelector((state) => state.settings)

    const formatCurrency = useCallback((amount: number) => {
        // Handle undefined/null amounts gracefully
        if (amount == null) return ''
        
        try {
            return new Intl.NumberFormat(undefined, {
                style: 'currency',
                currency: currency,
                currencyDisplay: 'symbol'
            }).format(amount)
        } catch (e) {
            // Fallback if the currency code is invalid or not supported by Intl
            return `${currencySymbol}${amount.toFixed(2)}`
        }
    }, [currency, currencySymbol])

    return formatCurrency
}
