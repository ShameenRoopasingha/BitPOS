// Price formatting utility with currency support
import { store } from '@/renderer/store'

/**
 * Format a price with the current currency symbol
 * @param price - The price value in base currency (stored in DB)
 * @param options - Formatting options
 */
export function formatPrice(
    price: number,
    options: { showSymbol?: boolean; decimals?: number } = {}
): string {
    const { showSymbol = true, decimals = 2 } = options
    const state = store.getState()
    const { currencySymbol } = state.settings

    const formattedNumber = price.toFixed(decimals)

    if (showSymbol) {
        return `${currencySymbol}${formattedNumber}`
    }
    return formattedNumber
}

/**
 * Get the current currency symbol from Redux state
 */
export function getCurrencySymbolFromStore(): string {
    const state = store.getState()
    return state.settings.currencySymbol
}
