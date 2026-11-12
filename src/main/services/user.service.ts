// User Service
import { getPrismaClient } from '../database'
import { hashPassword } from '../auth/jwt'
import type { User, CreateUserInput, UpdateUserInput, ApiResponse } from '../../shared/types'

export class UserService {
    static async create(data: CreateUserInput): Promise<ApiResponse<User>> {
        try {
            const prisma = getPrismaClient()

            // Check if email already exists
            const existing = await prisma.user.findUnique({
                where: { email: data.email },
            })
            if (existing) {
                return { success: false, error: 'Email already exists' }
            }

            // Only one SHOP_OWNER is allowed
            if (data.role === 'SHOP_OWNER') {
                const existingOwner = await prisma.user.findFirst({
                    where: { role: 'SHOP_OWNER', deletedAt: null },
                })
                if (existingOwner) {
                    return { success: false, error: 'A Shop Owner already exists. Only one Shop Owner is allowed.' }
                }
            }

            const hashedPassword = await hashPassword(data.password)

            const user = await prisma.user.create({
                data: {
                    email: data.email,
                    password: hashedPassword,
                    name: data.name,
                    role: data.role,
                },
            })

            return {
                success: true,
                data: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    role: user.role as User['role'],
                    isActive: user.isActive,
                    createdAt: user.createdAt.toISOString(),
                    updatedAt: user.updatedAt.toISOString(),
                },
            }
        } catch (error) {
            console.error('Create user error:', error)
            return { success: false, error: 'Failed to create user' }
        }
    }

    static async getAll(): Promise<ApiResponse<User[]>> {
        try {
            const prisma = getPrismaClient()
            const users = await prisma.user.findMany({
                where: { deletedAt: null },
                orderBy: { createdAt: 'desc' },
            })

            return {
                success: true,
                data: users.map((user) => ({
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    role: user.role as User['role'],
                    isActive: user.isActive,
                    createdAt: user.createdAt.toISOString(),
                    updatedAt: user.updatedAt.toISOString(),
                })),
            }
        } catch (error) {
            console.error('Get all users error:', error)
            return { success: false, error: 'Failed to fetch users' }
        }
    }

    static async getById(id: string): Promise<ApiResponse<User>> {
        try {
            const prisma = getPrismaClient()
            const user = await prisma.user.findFirst({
                where: { id, deletedAt: null },
            })

            if (!user) {
                return { success: false, error: 'User not found' }
            }

            return {
                success: true,
                data: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    role: user.role as User['role'],
                    isActive: user.isActive,
                    createdAt: user.createdAt.toISOString(),
                    updatedAt: user.updatedAt.toISOString(),
                },
            }
        } catch (error) {
            console.error('Get user by id error:', error)
            return { success: false, error: 'Failed to fetch user' }
        }
    }

    static async update(id: string, data: UpdateUserInput): Promise<ApiResponse<User>> {
        try {
            const prisma = getPrismaClient()

            // Get the current user
            const currentUser = await prisma.user.findFirst({ where: { id, deletedAt: null } })
            if (!currentUser) {
                return { success: false, error: 'User not found' }
            }

            // Prevent changing SHOP_OWNER's role
            if (currentUser.role === 'SHOP_OWNER' && data.role && data.role !== 'SHOP_OWNER') {
                return { success: false, error: 'Cannot change the Shop Owner role. Transfer ownership first.' }
            }

            // Prevent promoting someone to SHOP_OWNER if one already exists
            if (data.role === 'SHOP_OWNER' && currentUser.role !== 'SHOP_OWNER') {
                const existingOwner = await prisma.user.findFirst({
                    where: { role: 'SHOP_OWNER', deletedAt: null },
                })
                if (existingOwner) {
                    return { success: false, error: 'A Shop Owner already exists. Only one Shop Owner is allowed.' }
                }
            }

            const updateData: Record<string, unknown> = { ...data }
            if (data.password) {
                updateData.password = await hashPassword(data.password)
            }

            const user = await prisma.user.update({
                where: { id },
                data: updateData,
            })

            return {
                success: true,
                data: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    role: user.role as User['role'],
                    isActive: user.isActive,
                    createdAt: user.createdAt.toISOString(),
                    updatedAt: user.updatedAt.toISOString(),
                },
            }
        } catch (error) {
            console.error('Update user error:', error)
            return { success: false, error: 'Failed to update user' }
        }
    }

    static async delete(id: string): Promise<ApiResponse<boolean>> {
        try {
            const prisma = getPrismaClient()

            // Check if user is SHOP_OWNER
            const user = await prisma.user.findFirst({ where: { id, deletedAt: null } })
            if (!user) {
                return { success: false, error: 'User not found' }
            }

            if (user.role === 'SHOP_OWNER') {
                return { success: false, error: 'Cannot delete the Shop Owner account.' }
            }

            await prisma.user.update({
                where: { id },
                data: {
                    deletedAt: new Date(),
                    isActive: false,
                },
            })

            return { success: true, data: true }
        } catch (error) {
            console.error('Delete user error:', error)
            return { success: false, error: 'Failed to delete user' }
        }
    }
}
