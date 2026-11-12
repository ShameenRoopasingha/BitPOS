// Reusable Data Table Component using TanStack Table
import React, { useState, useEffect } from 'react'
import { motion, useAnimation, useMotionValue, PanInfo } from 'framer-motion'
import {
    ColumnDef,
    ColumnFiltersState,
    SortingState,
    flexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    useReactTable,
} from '@tanstack/react-table'
import { ChevronDown, ChevronUp, ChevronsUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react'

import { Button } from '@/renderer/components/ui/button'
import { Input } from '@/renderer/components/ui/input'
import { cn } from '@/renderer/lib/utils'

interface DataTableProps<TData, TValue> {
    columns: ColumnDef<TData, TValue>[]
    data: TData[]
    searchKey?: string
    searchPlaceholder?: string
    onRowClick?: (row: TData) => void
    pageSize?: number
    actionSlot?: React.ReactNode
}

export function DataTable<TData, TValue>({
    columns,
    data,
    searchKey,
    searchPlaceholder = 'Search...',
    onRowClick,
    pageSize = 10,
    actionSlot,
}: DataTableProps<TData, TValue>) {
    const [sorting, setSorting] = useState<SortingState>([])
    const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([])
    const [globalFilter, setGlobalFilter] = useState('')

    const table = useReactTable({
        data,
        columns,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        onSortingChange: setSorting,
        onColumnFiltersChange: setColumnFilters,
        onGlobalFilterChange: setGlobalFilter,
        globalFilterFn: 'includesString',
        state: {
            sorting,
            columnFilters,
            globalFilter,
        },
        initialState: {
            pagination: {
                pageSize,
            },
        },
    })

    return (
        <div className="flex flex-col h-full gap-3">
            {/* Search and Actions Row */}
            {(searchKey || actionSlot) && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shrink-0 w-full">
                    {searchKey ? (
                        <div className="relative w-full sm:w-auto flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder={searchPlaceholder}
                                value={globalFilter}
                                onChange={(e) => setGlobalFilter(e.target.value)}
                                className="w-full sm:w-[380px] h-9 pl-9 rounded-full"
                            />
                        </div>
                    ) : (
                        <div />
                    )}
                    {actionSlot && <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">{actionSlot}</div>}
                </div>
            )}

            {/* Table */}
            <div className="flex-1 rounded-md md:border overflow-auto px-2 md:px-0">
                <table className="w-full text-xs sm:text-sm block md:table">
                    <thead className="hidden md:table-header-group bg-muted/50 sticky top-0 z-10 backdrop-blur-sm">
                        {table.getHeaderGroups().map((headerGroup) => (
                            <tr key={headerGroup.id}>
                                {headerGroup.headers.map((header) => (
                                    <th
                                        key={header.id}
                                        className="h-9 sm:h-10 px-3 sm:px-4 text-left align-middle font-medium text-muted-foreground bg-muted/50 whitespace-nowrap text-xs sm:text-sm"
                                    >
                                        {header.isPlaceholder ? null : (
                                            <div
                                                className={cn(
                                                    'flex items-center gap-1',
                                                    header.column.getCanSort() && 'cursor-pointer select-none'
                                                )}
                                                onClick={header.column.getToggleSortingHandler()}
                                            >
                                                {flexRender(
                                                    header.column.columnDef.header,
                                                    header.getContext()
                                                )}
                                                {header.column.getCanSort() && (
                                                    <span className="ml-1">
                                                        {header.column.getIsSorted() === 'asc' ? (
                                                            <ChevronUp className="h-4 w-4" />
                                                        ) : header.column.getIsSorted() === 'desc' ? (
                                                            <ChevronDown className="h-4 w-4" />
                                                        ) : (
                                                            <ChevronsUpDown className="h-4 w-4 opacity-50" />
                                                        )}
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </th>
                                ))}
                            </tr>
                        ))}
                    </thead>
                    <tbody className="block md:table-row-group">
                        {table.getRowModel().rows?.length ? (
                            table.getRowModel().rows.map((row, index) => {
                                const isEven = index % 2 === 0
                                return (
                                    <SwipeableTableRow 
                                        key={row.id} 
                                        row={row} 
                                        isEven={isEven} 
                                        onClick={() => onRowClick?.(row.original)} 
                                    />
                                )
                            })
                        ) : (
                            <tr className="block md:table-row">
                                <td colSpan={columns.length} className="block md:table-cell h-24 text-center text-muted-foreground px-4 py-8">
                                    No results found.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Pagination */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4 px-2 shrink-0 pb-2">
                <div className="text-[11px] sm:text-sm text-muted-foreground text-center sm:text-left">
                    Showing {table.getState().pagination.pageIndex * table.getState().pagination.pageSize + 1} to{' '}
                    {Math.min(
                        (table.getState().pagination.pageIndex + 1) * table.getState().pagination.pageSize,
                        table.getFilteredRowModel().rows.length
                    )}{' '}
                    of {table.getFilteredRowModel().rows.length} results
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => table.previousPage()}
                        disabled={!table.getCanPreviousPage()}
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-[11px] sm:text-sm min-w-[70px] sm:min-w-[80px] text-center">
                        Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount() || 1}
                    </span>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => table.nextPage()}
                        disabled={!table.getCanNextPage()}
                    >
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                </div>
            </div>
        </div>
    )
}

function SwipeableTableRow({ row, isEven, onClick }: { row: any, isEven: boolean, onClick?: () => void }) {
    const [isMobile, setIsMobile] = useState(window.innerWidth < 768)
    const x = useMotionValue(0)
    const controls = useAnimation()

    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 768)
        window.addEventListener('resize', handleResize)
        return () => window.removeEventListener('resize', handleResize)
    }, [])

    const handleDragEnd = (e: any, info: PanInfo) => {
        if (info.offset.x < -50) {
            controls.start({ x: -100 })
        } else {
            controls.start({ x: 0 })
        }
    }

    const cells = row.getVisibleCells()
    // Assume last cell is actions
    const contentCells = cells.slice(0, -1)
    const actionCell = cells[cells.length - 1]

    if (!isMobile) {
        return (
            <tr
                className={cn(
                    'table-row transition-all duration-150',
                    'border-t border-border/70',
                    isEven ? 'bg-card hover:bg-muted/50' : 'bg-muted/15 hover:bg-muted/50',
                    onClick && 'cursor-pointer hover:shadow-sm'
                )}
                onClick={onClick}
            >
                {cells.map((cell: any) => (
                    <td key={cell.id} className="table-cell px-4 py-3 align-middle whitespace-nowrap">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                ))}
            </tr>
        )
    }

    return (
        <div className="relative mb-4 overflow-hidden rounded-xl border shadow-sm block bg-muted/20">
            {/* Background Actions */}
            <div className="absolute inset-y-0 right-0 w-[100px] flex items-center justify-center bg-destructive/10">
                {flexRender(actionCell.column.columnDef.cell, actionCell.getContext())}
            </div>

            {/* Foreground Content */}
            <motion.div
                drag="x"
                dragConstraints={{ left: -100, right: 0 }}
                dragElastic={0.1}
                onDragEnd={handleDragEnd}
                animate={controls}
                style={{ x }}
                className={cn(
                    'relative z-10 block bg-card border border-border shadow-sm overflow-hidden p-1',
                    onClick && 'cursor-pointer hover:shadow-md'
                )}
                onClick={onClick}
            >
                {contentCells.map((cell: any) => (
                    <div key={cell.id} className="flex justify-between items-center px-3 py-2 align-middle border-b border-border/50 last:border-b-0">
                        <span className="font-medium text-muted-foreground mr-3 shrink-0 text-[11px]">
                            {typeof cell.column.columnDef.header === 'string' 
                                ? cell.column.columnDef.header 
                                : (cell.column.id.charAt(0).toUpperCase() + cell.column.id.slice(1))}
                        </span>
                        <span className="text-right flex-1 flex justify-end overflow-hidden break-words text-wrap">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </span>
                    </div>
                ))}
            </motion.div>
        </div>
    )
}
