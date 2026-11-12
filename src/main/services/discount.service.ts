// Discount Service
import { getPrismaClient } from '../database'
import type { Discount, CreateDiscountInput, ValidateDiscountResult, ApiResponse } from '../../shared/types'

export class DiscountService {
    static async create(data: CreateDiscountInput): Promise<ApiResponse<Discount>> {
        try {
            const prisma = getPrismaClient()

            // Check if code already exists
            const existing = await prisma.discount.findUnique({
                where: { code: data.code.toUpperCase() },
            })
            if (existing) {
                return { success: false, error: 'Discount code already exists' }
            }

            const discount = await prisma.discount.create({
                data: {
                    code: data.code.toUpperCase(),
                    name: data.name,
                    type: data.type,
                    value: data.value,
                    minPurchase: data.minPurchase,
                    maxDiscount: data.maxDiscount,
                    startDate: data.startDate ? new Date(data.startDate) : null,
                    endDate: data.endDate ? new Date(data.endDate) : null,
                    usageLimit: data.usageLimit,
                },
            })

            return {
                success: true,
                data: this.mapDiscount(discount),
            }
        } catch (error) {
            console.error('Create discount error:', error)
            return { success: false, error: 'Failed to create discount' }
        }
    }

    static async getAll(): Promise<ApiResponse<Discount[]>> {
        try {
            const prisma = getPrismaClient()
            const discounts = await prisma.discount.findMany({
                where: { deletedAt: null },
                orderBy: { createdAt: 'desc' },
            })

            return {
                success: true,
                data: discounts.map(this.mapDiscount),
            }
        } catch (error) {
            console.error('Get all discounts error:', error)
            return { success: false, error: 'Failed to fetch discounts' }
        }
    }

    static async validate(code: string, cartTotal: number): Promise<ValidateDiscountResult> {
        try {
            const prisma = getPrismaClient()
            const discount = await prisma.discount.findUnique({
                where: { code: code.toUpperCase() },
            })

            if (!discount || discount.deletedAt) {
                return { valid: false, error: 'Invalid discount code' }
            }

            if (!discount.isActive) {
                return { valid: false, error: 'Discount is not active' }
            }

            // Check date validity
            const now = new Date()
            if (discount.startDate && now < discount.startDate) {
                return { valid: false, error: 'Discount is not yet active' }
            }
            if (discount.endDate && now > discount.endDate) {
                return { valid: false, error: 'Discount has expired' }
            }

            // Check usage limit
            if (discount.usageLimit && discount.usageCount >= discount.usageLimit) {
                return { valid: false, error: 'Discount usage limit reached' }
            }

            // Check minimum purchase
            if (discount.minPurchase && cartTotal < discount.minPurchase) {
                return { valid: false, error: `Minimum purchase of ${discount.minPurchase} required` }
            }

            // Calculate discount amount
            let discountAmount = 0
            if (discount.type === 'PERCENTAGE') {
                discountAmount = (cartTotal * discount.value) / 100
                if (discount.maxDiscount && discountAmount > discount.maxDiscount) {
                    discountAmount = discount.maxDiscount
                }
            } else {
                discountAmount = discount.value
            }

            return {
                valid: true,
                discount: this.mapDiscount(discount),
                discountAmount,
            }
        } catch (error) {
            console.error('Validate discount error:', error)
            return { valid: false, error: 'Failed to validate discount' }
        }
    }

    static async incrementUsage(code: string): Promise<void> {
        try {
            const prisma = getPrismaClient()
            await prisma.discount.update({
                where: { code: code.toUpperCase() },
                data: { usageCount: { increment: 1 } },
            })
        } catch (error) {
            console.error('Increment discount usage error:', error)
        }
    }

    static async delete(id: string): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()
            await prisma.discount.update({
                where: { id },
                data: { deletedAt: new Date() },
            })
            return { success: true, data: true }
        } catch (error) {
            console.error('Delete discount error:', error)
            return { success: false, error: 'Failed to delete discount' }
        }
    }

    private static mapDiscount(d: any): Discount {
        return {
            id: d.id,
            code: d.code,
            name: d.name,
            type: d.type,
            value: d.value,
            minPurchase: d.minPurchase,
            maxDiscount: d.maxDiscount,
            startDate: d.startDate?.toISOString(),
            endDate: d.endDate?.toISOString(),
            isActive: d.isActive,
            usageLimit: d.usageLimit,
            usageCount: d.usageCount,
            createdAt: d.createdAt.toISOString(),
            updatedAt: d.updatedAt.toISOString(),
        }
    }
}
