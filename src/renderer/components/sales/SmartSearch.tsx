// Smart Search Bar - Searches items and customers with dropdown
import { useState, useEffect, useRef, useMemo } from 'react'
import { Search, Package, User, X, ScanLine } from 'lucide-react'
import { Input } from '@/renderer/components/ui/input'
import { Badge } from '@/renderer/components/ui/badge'
import { ScrollArea } from '@/renderer/components/ui/scroll-area'
import type { Product, Customer } from '@/shared/types'

interface SearchResult {
    type: 'product' | 'customer'
    id: string
    name: string
    subtitle: string
    data: Product | Customer
}

interface SmartSearchProps {
    products: Product[]
    customers: Customer[]
    onSelectProduct: (product: Product) => void
    onSelectCustomer: (customer: Customer) => void
    placeholder?: string
    onQueryChange?: (query: string) => void
    value?: string
    currencySymbol?: string
    onScanRequest?: () => void
}

export function SmartSearch({
    products,
    customers,
    onSelectProduct,
    onSelectCustomer,
    placeholder = 'Search items or customers...',
    onQueryChange,
    value,
    currencySymbol = '$',
    onScanRequest,
}: SmartSearchProps) {
    // If value prop is provided, use it (controlled). Otherwise use internal state (uncontrolled).
    const [internalQuery, setInternalQuery] = useState('')
    const isControlled = value !== undefined
    const query = isControlled ? value : internalQuery

    const [isOpen, setIsOpen] = useState(false)
    const [selectedIndex, setSelectedIndex] = useState(0)
    const inputRef = useRef<HTMLInputElement>(null)
    const dropdownRef = useRef<HTMLDivElement>(null)

    // Sync internal state if value changes externally (shouldn't strictly be needed if using 'query' derived var, but good for resets)
    useEffect(() => {
        if (isControlled && value === '') {
            setInternalQuery('')
        }
    }, [value, isControlled])

    // Search results
    const results = useMemo(() => {
        if (!query.trim()) return []

        const searchTerm = query.toLowerCase()
        const matchedResults: SearchResult[] = []

        // Search products
        products.forEach((product) => {
            if (
                product.name.toLowerCase().includes(searchTerm) ||
                product.sku.toLowerCase().includes(searchTerm) ||
                product.category?.name.toLowerCase().includes(searchTerm)
            ) {
                const stock = product.inventory?.quantity ?? 0
                matchedResults.push({
                    type: 'product',
                    id: product.id,
                    name: product.name,
                    subtitle: `${product.sku} • ${currencySymbol}${product.price.toFixed(2)} • ${stock} in stock`,
                    data: product,
                })
            }
        })

        // Search customers
        customers.forEach((customer) => {
            if (
                customer.name.toLowerCase().includes(searchTerm) ||
                customer.email?.toLowerCase().includes(searchTerm) ||
                customer.phone?.includes(searchTerm)
            ) {
                matchedResults.push({
                    type: 'customer',
                    id: customer.id,
                    name: customer.name,
                    subtitle: `${customer.phone || ''} ${customer.email ? `• ${customer.email}` : ''}`.trim(),
                    data: customer,
                })
            }
        })

        // Sort: Products first, then customers. Within each, sort by match position
        return matchedResults
            .sort((a, b) => {
                // First, products come before customers
                if (a.type !== b.type) {
                    return a.type === 'product' ? -1 : 1
                }
                // Then sort by how early the match appears
                const aIndex = a.name.toLowerCase().indexOf(searchTerm)
                const bIndex = b.name.toLowerCase().indexOf(searchTerm)
                return aIndex - bIndex
            })
            .slice(0, 10) // Limit to 10 results
    }, [query, products, customers])

    // Handle keyboard navigation
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!isOpen || results.length === 0) return

            switch (e.key) {
                case 'ArrowDown':
                    e.preventDefault()
                    setSelectedIndex((prev) => (prev + 1) % results.length)
                    break
                case 'ArrowUp':
                    e.preventDefault()
                    setSelectedIndex((prev) => (prev - 1 + results.length) % results.length)
                    break
                case 'Enter':
                    e.preventDefault()
                    handleSelect(results[selectedIndex])
                    break
                case 'Escape':
                    setIsOpen(false)
                    setQuery('')
                    if (onQueryChange) onQueryChange('')
                    break
            }
        }

        document.addEventListener('keydown', handleKeyDown)
        return () => document.removeEventListener('keydown', handleKeyDown)
    }, [isOpen, results, selectedIndex, onQueryChange])

    // Reset selection when results change
    useEffect(() => {
        setSelectedIndex(0)
    }, [results])

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (
                dropdownRef.current &&
                !dropdownRef.current.contains(e.target as Node) &&
                inputRef.current &&
                !inputRef.current.contains(e.target as Node)
            ) {
                setIsOpen(false)
            }
        }

        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    const setQuery = (newQuery: string) => {
        if (!isControlled) {
            setInternalQuery(newQuery)
        }
    }

    const handleSelect = (result: SearchResult) => {
        if (result.type === 'product') {
            onSelectProduct(result.data as Product)
        } else {
            onSelectCustomer(result.data as Customer)
        }
        setQuery('')
        if (onQueryChange) onQueryChange('')
        setIsOpen(false)
        inputRef.current?.focus()
    }

    const handleInputChange = (value: string) => {
        setQuery(value)
        if (onQueryChange) onQueryChange(value)
        setIsOpen(value.trim().length > 0)
    }

    return (
        <div className="relative w-full md:max-w-[380px] flex-1 md:flex-none">
            <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                    ref={inputRef}
                    type="text"
                    placeholder={placeholder}
                    value={query}
                    onChange={(e) => handleInputChange(e.target.value)}
                    onFocus={() => query.trim() && setIsOpen(true)}
                    className="pl-9 pr-8 h-9 rounded-full"
                    autoComplete="off"
                />
                {query && (
                    <button
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 hover:bg-muted rounded"
                        onClick={() => {
                            setQuery('')
                            if (onQueryChange) onQueryChange('')
                            setIsOpen(false)
                            inputRef.current?.focus()
                        }}
                    >
                        <X className="h-4 w-4 text-muted-foreground" />
                    </button>
                )}
                {!query && onScanRequest && (
                    <button
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground transition-colors"
                        onClick={onScanRequest}
                        title="Scan Barcode"
                    >
                        <ScanLine className="h-4 w-4" />
                    </button>
                )}
            </div>

            {/* Dropdown */}
            {isOpen && results.length > 0 && (
                <div
                    ref={dropdownRef}
                    className="absolute top-full left-0 right-0 mt-1 bg-popover border rounded-md shadow-lg z-50 overflow-hidden"
                >
                    <ScrollArea className="max-h-80">
                        <div className="py-1">
                            {results.map((result, index) => (
                                <div
                                    key={`${result.type}-${result.id}`}
                                    className={`flex items-center gap-3 px-3 py-2 cursor-pointer transition-colors ${index === selectedIndex
                                        ? 'bg-accent'
                                        : 'hover:bg-muted/50'
                                        }`}
                                    onClick={() => handleSelect(result)}
                                    onMouseEnter={() => setSelectedIndex(index)}
                                >
                                    {/* Icon */}
                                    <div className={`flex-shrink-0 p-1.5 rounded ${result.type === 'product'
                                        ? 'bg-primary/15 text-primary'
                                        : 'bg-green-500/10 text-green-500'
                                        }`}>
                                        {result.type === 'product' ? (
                                            <Package className="h-4 w-4" />
                                        ) : (
                                            <User className="h-4 w-4" />
                                        )}
                                    </div>

                                    {/* Content */}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="font-medium truncate">{result.name}</span>
                                            <Badge
                                                variant={result.type === 'product' ? 'default' : 'secondary'}
                                                className="text-xs shrink-0"
                                            >
                                                {result.type === 'product' ? 'Item' : 'Customer'}
                                            </Badge>
                                        </div>
                                        <p className="text-xs text-muted-foreground truncate">
                                            {result.subtitle}
                                        </p>
                                    </div>

                                    {/* Action hint */}
                                    <span className="text-xs text-muted-foreground shrink-0">
                                        {result.type === 'product' ? '+ Add to cart' : '→ Assign'}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </ScrollArea>

                    {/* Keyboard hints */}
                    <div className="flex items-center justify-between px-3 py-2 bg-muted/30 border-t text-xs text-muted-foreground">
                        <span>
                            <kbd className="px-1.5 py-0.5 bg-muted rounded mr-1">↑↓</kbd>
                            Navigate
                        </span>
                        <span>
                            <kbd className="px-1.5 py-0.5 bg-muted rounded mr-1">Enter</kbd>
                            Select
                        </span>
                        <span>
                            <kbd className="px-1.5 py-0.5 bg-muted rounded mr-1">Esc</kbd>
                            Close
                        </span>
                    </div>
                </div>
            )}

            {/* No results */}
            {isOpen && query.trim() && results.length === 0 && (
                <div
                    ref={dropdownRef}
                    className="absolute top-full left-0 right-0 mt-1 bg-popover border rounded-md shadow-lg z-50 p-4 text-center text-muted-foreground"
                >
                    <p>No items or customers found for "{query}"</p>
                </div>
            )}
        </div>
    )
}
