// Supplier Service
import { getPrismaClient } from '../database'
import type { Supplier, CreateSupplierInput, UpdateSupplierInput, ApiResponse } from '../../shared/types'

export class SupplierService {
    private static mapSupplier(s: any): Supplier {
        return {
            id: s.id,
            name: s.name,
            company: s.company,
            contactName: s.contactName,
            email: s.email,
            phone: s.phone,
            address: s.address,
            notes: s.notes,
            isActive: s.isActive,
            createdAt: s.createdAt.toISOString(),
            updatedAt: s.updatedAt.toISOString(),
        }
    }

    static async create(data: CreateSupplierInput): Promise<ApiResponse<Supplier>> {
        try {
            const prisma = getPrismaClient()

            if (data.email) {
                const existing = await prisma.supplier.findUnique({
                    where: { email: data.email },
                })
                if (existing) {
                    return { success: false, error: 'Email already exists' }
                }
            }

            const supplier = await prisma.supplier.create({ data })

            return { success: true, data: this.mapSupplier(supplier) }
        } catch (error) {
            console.error('Create supplier error:', error)
            return { success: false, error: 'Failed to create supplier' }
        }
    }

    static async getAll(): Promise<ApiResponse<Supplier[]>> {
        try {
            const prisma = getPrismaClient()
            const suppliers = await prisma.supplier.findMany({
                where: { deletedAt: null },
                orderBy: { name: 'asc' },
            })

            return { success: true, data: suppliers.map(this.mapSupplier) }
        } catch (error) {
            console.error('Get all suppliers error:', error)
            return { success: false, error: 'Failed to fetch suppliers' }
        }
    }

    static async getById(id: string): Promise<ApiResponse<Supplier>> {
        try {
            const prisma = getPrismaClient()
            const supplier = await prisma.supplier.findFirst({
                where: { id, deletedAt: null },
            })

            if (!supplier) {
                return { success: false, error: 'Supplier not found' }
            }

            return { success: true, data: this.mapSupplier(supplier) }
        } catch (error) {
            console.error('Get supplier by id error:', error)
            return { success: false, error: 'Failed to fetch supplier' }
        }
    }

    static async update(id: string, data: UpdateSupplierInput): Promise<ApiResponse<Supplier>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.supplier.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to update supplier' }
            }

            const supplier = await prisma.supplier.update({
                where: { id },
                data,
            })

            return { success: true, data: this.mapSupplier(supplier) }
        } catch (error) {
            console.error('Update supplier error:', error)
            return { success: false, error: 'Failed to update supplier' }
        }
    }

    static async delete(id: string): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.supplier.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to delete supplier' }
            }

            // Check if supplier has active products
            const productCount = await prisma.product.count({
                where: { supplierId: id, deletedAt: null },
            })
            if (productCount > 0) {
                return { success: false, error: 'Cannot delete supplier with associated products' }
            }

            await prisma.supplier.update({
                where: { id },
                data: {
                    deletedAt: new Date(),
                    isActive: false,
                },
            })

            return { success: true, data: true }
        } catch (error) {
            console.error('Delete supplier error:', error)
            return { success: false, error: 'Failed to delete supplier' }
        }
    }
}
