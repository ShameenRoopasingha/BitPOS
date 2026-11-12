// Customer Service
import { getPrismaClient } from '../database'
import Fuse from 'fuse.js'
import type { Customer, CreateCustomerInput, UpdateCustomerInput, ApiResponse } from '../../shared/types'

export class CustomerService {
    private static fuseInstance: Fuse<Customer> | null = null

    private static mapCustomer(c: any): Customer {
        return {
            id: c.id,
            name: c.name,
            email: c.email,
            phone: c.phone,
            address: c.address,
            notes: c.notes,
            nid: c.nid,
            isActive: c.isActive,
            createdAt: c.createdAt.toISOString(),
            updatedAt: c.updatedAt.toISOString(),
        }
    }

    static async create(data: CreateCustomerInput): Promise<ApiResponse<Customer>> {
        try {
            const prisma = getPrismaClient()

            if (data.email) {
                const existing = await prisma.customer.findUnique({
                    where: { email: data.email },
                })
                if (existing) {
                    return { success: false, error: 'Email already exists' }
                }
            }

            const customer = await prisma.customer.create({
                data: {
                    name: data.name,
                    email: data.email,
                    phone: data.phone,
                    address: data.address,
                    notes: data.notes,
                    nid: data.nid,
                    isActive: data.isActive ?? true,
                },
            })

            this.fuseInstance = null
            return { success: true, data: this.mapCustomer(customer) }
        } catch (error) {
            console.error('Create customer error:', error)
            return { success: false, error: 'Failed to create customer' }
        }
    }

    static async getAll(): Promise<ApiResponse<Customer[]>> {
        try {
            const prisma = getPrismaClient()
            const customers = await prisma.customer.findMany({
                where: { deletedAt: null },
                orderBy: { name: 'asc' },
            })

            return { success: true, data: customers.map(this.mapCustomer) }
        } catch (error) {
            console.error('Get all customers error:', error)
            return { success: false, error: 'Failed to fetch customers' }
        }
    }

    static async getById(id: string): Promise<ApiResponse<Customer>> {
        try {
            const prisma = getPrismaClient()
            const customer = await prisma.customer.findFirst({
                where: { id, deletedAt: null },
            })

            if (!customer) {
                return { success: false, error: 'Customer not found' }
            }

            return { success: true, data: this.mapCustomer(customer) }
        } catch (error) {
            console.error('Get customer by id error:', error)
            return { success: false, error: 'Failed to fetch customer' }
        }
    }

    static async update(id: string, data: UpdateCustomerInput): Promise<ApiResponse<Customer>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.customer.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to update customer' }
            }

            const customer = await prisma.customer.update({
                where: { id },
                data,
            })

            this.fuseInstance = null
            return { success: true, data: this.mapCustomer(customer) }
        } catch (error) {
            console.error('Update customer error:', error)
            return { success: false, error: 'Failed to update customer' }
        }
    }

    static async delete(id: string): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()

            const existing = await prisma.customer.findFirst({
                where: { id, deletedAt: null },
            })
            if (!existing) {
                return { success: false, error: 'Failed to delete customer' }
            }

            await prisma.customer.update({
                where: { id },
                data: {
                    deletedAt: new Date(),
                    isActive: false,
                },
            })

            this.fuseInstance = null
            return { success: true, data: true }
        } catch (error) {
            console.error('Delete customer error:', error)
            return { success: false, error: 'Failed to delete customer' }
        }
    }

    static async search(query: string): Promise<ApiResponse<Customer[]>> {
        try {
            const result = await this.getAll()
            if (!result.success || !result.data) {
                return result
            }

            if (!query.trim()) {
                return result
            }

            if (!this.fuseInstance) {
                this.fuseInstance = new Fuse(result.data, {
                    keys: ['name', 'email', 'phone', 'nid'],
                    threshold: 0.3,
                })
            }

            const searchResults = this.fuseInstance.search(query)
            return { success: true, data: searchResults.map((r) => r.item) }
        } catch (error) {
            console.error('Search customers error:', error)
            return { success: false, error: 'Failed to search customers' }
        }
    }
}
