// Product Service
import { getPrismaClient } from '../database'
import Fuse from 'fuse.js'
import type { Product, CreateProductInput, UpdateProductInput, ApiResponse } from '../../shared/types'

export class ProductService {
    private static fuseInstance: Fuse<Product> | null = null

    private static mapProduct(product: any): Product {
        return {
            id: product.id,
            sku: product.sku,
            barcode: (product.barcode ?? null) as any,
            name: product.name,
            description: product.description,
            price: product.price,
            cost: product.cost ?? 0,
            categoryId: product.categoryId,
            category: product.category ? {
                id: product.category.id,
                name: product.category.name,
                createdAt: product.category.createdAt.toISOString(),
                updatedAt: product.category.updatedAt.toISOString(),
            } : undefined,
            supplierId: product.supplierId,
            supplier: product.supplier ? {
                id: product.supplier.id,
                name: product.supplier.name,
                contactName: product.supplier.contactName,
                email: product.supplier.email,
                phone: product.supplier.phone,
                address: product.supplier.address,
                notes: product.supplier.notes,
                isActive: product.supplier.isActive,
                createdAt: product.supplier.createdAt.toISOString(),
                updatedAt: product.supplier.updatedAt.toISOString(),
            } : undefined,
            sellType: product.sellType || 'PACKAGED',
            unitOfMeasure: product.unitOfMeasure || 'pcs',
            isActive: product.isActive,
            inventory: product.inventory ? {
                id: product.inventory.id,
                productId: product.inventory.productId,
                quantity: product.inventory.quantity,
                minStock: product.inventory.minStock,
                location: product.inventory.location,
                createdAt: product.inventory.createdAt.toISOString(),
                updatedAt: product.inventory.updatedAt.toISOString(),
            } : undefined,
            createdAt: product.createdAt.toISOString(),
            updatedAt: product.updatedAt.toISOString(),
        }
    }

    static async create(data: CreateProductInput): Promise<ApiResponse<Product>> {
        try {
            const prisma = getPrismaClient()

            const product = await prisma.$transaction(async (tx) => {
                // Check if SKU already exists
                const existing = await tx.product.findUnique({
                    where: { sku: data.sku },
                })
                if (existing) {
                    throw new Error('SKU already exists')
                }

                const barcode = (data.barcode && data.barcode.trim() !== '') ? data.barcode.trim() : null

                const createdProduct = await tx.product.create({
                    data: {
                        sku: data.sku,
                        barcode,
                        name: data.name,
                        description: data.description,
                        price: data.price,
                        cost: data.cost ?? 0,
                        categoryId: data.categoryId,
                        supplierId: data.supplierId,
                        sellType: data.sellType ?? 'PACKAGED',
                        unitOfMeasure: data.unitOfMeasure ?? 'pcs',
                    },
                    include: {
                        category: true,
                        supplier: true,
                    },
                })

                // Always create inventory record for new products
                const inventory = await tx.inventory.create({
                    data: {
                        productId: createdProduct.id,
                        quantity: data.initialStock ?? 0,
                        minStock: data.minStock ?? 10,
                    },
                })

                return {
                    ...createdProduct,
                    inventory,
                }
            })

            // Invalidate Fuse cache
            this.fuseInstance = null

            return { success: true, data: this.mapProduct(product) }
        } catch (error) {
            console.error('Create product error:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Failed to create product',
            }
        }
    }

    static async getAll(): Promise<ApiResponse<Product[]>> {
        try {
            const prisma = getPrismaClient()
            const products = await prisma.product.findMany({
                where: { deletedAt: null },
                include: {
                    category: true,
                    supplier: true,
                    inventory: true,
                },
                orderBy: { name: 'asc' },
            })

            return {
                success: true,
                data: products.map(this.mapProduct),
            }
        } catch (error) {
            console.error('Get all products error:', error)
            return { success: false, error: 'Failed to fetch products' }
        }
    }

    static async getById(id: string): Promise<ApiResponse<Product>> {
        try {
            const prisma = getPrismaClient()
            const product = await prisma.product.findFirst({
                where: { id, deletedAt: null },
                include: {
                    category: true,
                    supplier: true,
                    inventory: true,
                },
            })

            if (!product) {
                return { success: false, error: 'Product not found' }
            }

            return { success: true, data: this.mapProduct(product) }
        } catch (error) {
            console.error('Get product by id error:', error)
            return { success: false, error: 'Failed to fetch product' }
        }
    }

    static async update(id: string, data: UpdateProductInput): Promise<ApiResponse<Product>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.product.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to update product' }
            }

            const updateData: any = { ...data }
            if (data.barcode !== undefined) {
                updateData.barcode = (data.barcode && data.barcode.trim() !== '') ? data.barcode.trim() : null
            }

            const product = await prisma.product.update({
                where: { id },
                data: updateData,
                include: {
                    category: true,
                    supplier: true,
                    inventory: true,
                },
            })

            // Invalidate Fuse cache
            this.fuseInstance = null

            return { success: true, data: this.mapProduct(product) }
        } catch (error) {
            console.error('Update product error:', error)
            return { success: false, error: 'Failed to update product' }
        }
    }

    static async delete(id: string): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.product.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to delete product' }
            }

            // Soft-delete related inventory
            await prisma.inventory.updateMany({
                where: { productId: id, deletedAt: null },
                data: { deletedAt: new Date() },
            })

            // Cleanup notifications
            const { NotificationService } = await import('./notification.service')
            await NotificationService.deleteByProductId(id)

            // Soft-delete product
            await prisma.product.update({
                where: { id },
                data: {
                    deletedAt: new Date(),
                    isActive: false,
                },
            })

            // Invalidate Fuse cache
            this.fuseInstance = null

            return { success: true, data: true }
        } catch (error) {
            console.error('Delete product error:', error)
            return { success: false, error: 'Failed to delete product' }
        }
    }

    static async search(query: string): Promise<ApiResponse<Product[]>> {
        try {
            // Get all products for searching
            const result = await this.getAll()
            if (!result.success || !result.data) {
                return result
            }

            if (!query.trim()) {
                return result
            }

            // Initialize or use cached Fuse instance
            if (!this.fuseInstance) {
                this.fuseInstance = new Fuse(result.data, {
                    keys: ['name', 'sku', 'barcode', 'description', 'category.name'],
                    threshold: 0.3,
                    includeScore: true,
                })
            }

            const searchResults = this.fuseInstance.search(query)
            return {
                success: true,
                data: searchResults.map((r) => r.item),
            }
        } catch (error) {
            console.error('Search products error:', error)
            return { success: false, error: 'Failed to search products' }
        }
    }
}
