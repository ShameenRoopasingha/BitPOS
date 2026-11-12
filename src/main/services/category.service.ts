// Category Service
import { getPrismaClient } from '../database'
import type { Category, CreateCategoryInput, ApiResponse } from '../../shared/types'

export class CategoryService {
    static async create(data: CreateCategoryInput): Promise<ApiResponse<Category>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.category.findUnique({
                where: { name: data.name },
            })
            if (existing) {
                return { success: false, error: 'Category already exists' }
            }

            const category = await prisma.category.create({
                data: { name: data.name },
            })

            return {
                success: true,
                data: {
                    id: category.id,
                    name: category.name,
                    createdAt: category.createdAt.toISOString(),
                    updatedAt: category.updatedAt.toISOString(),
                },
            }
        } catch (error) {
            console.error('Create category error:', error)
            return { success: false, error: 'Failed to create category' }
        }
    }

    static async getAll(): Promise<ApiResponse<Category[]>> {
        try {
            const prisma = getPrismaClient()
            const categories = await prisma.category.findMany({
                where: { deletedAt: null },
                orderBy: { name: 'asc' },
            })

            return {
                success: true,
                data: categories.map((cat) => ({
                    id: cat.id,
                    name: cat.name,
                    createdAt: cat.createdAt.toISOString(),
                    updatedAt: cat.updatedAt.toISOString(),
                })),
            }
        } catch (error) {
            console.error('Get all categories error:', error)
            return { success: false, error: 'Failed to fetch categories' }
        }
    }

    static async getById(id: string): Promise<ApiResponse<Category>> {
        try {
            const prisma = getPrismaClient()
            const category = await prisma.category.findFirst({
                where: { id, deletedAt: null },
            })

            if (!category) {
                return { success: false, error: 'Category not found' }
            }

            return {
                success: true,
                data: {
                    id: category.id,
                    name: category.name,
                    createdAt: category.createdAt.toISOString(),
                    updatedAt: category.updatedAt.toISOString(),
                },
            }
        } catch (error) {
            console.error('Get category by id error:', error)
            return { success: false, error: 'Failed to fetch category' }
        }
    }

    static async update(id: string, data: Partial<CreateCategoryInput>): Promise<ApiResponse<Category>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.category.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to update category' }
            }

            const category = await prisma.category.update({
                where: { id },
                data,
            })

            return {
                success: true,
                data: {
                    id: category.id,
                    name: category.name,
                    createdAt: category.createdAt.toISOString(),
                    updatedAt: category.updatedAt.toISOString(),
                },
            }
        } catch (error) {
            console.error('Update category error:', error)
            return { success: false, error: 'Failed to update category' }
        }
    }

    static async delete(id: string): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.category.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to delete category' }
            }

            // Check if category has active products
            const productCount = await prisma.product.count({
                where: { categoryId: id, deletedAt: null },
            })
            if (productCount > 0) {
                return { success: false, error: 'Cannot delete category with products' }
            }

            await prisma.category.update({
                where: { id },
                data: { deletedAt: new Date() },
            })

            return { success: true, data: true }
        } catch (error) {
            console.error('Delete category error:', error)
            return { success: false, error: 'Failed to delete category' }
        }
    }
}
