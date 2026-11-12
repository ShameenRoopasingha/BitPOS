// Auth Service
import { getPrismaClient } from '../database'
import { hashPassword, comparePassword, generateToken, verifyToken } from '../auth/jwt'
import type { User, AuthResponse } from '../../shared/types'

export class AuthService {
    private static currentUser: User | null = null

    static async login(email: string, password: string): Promise<AuthResponse> {
        try {
            const prisma = getPrismaClient()

            const user = await prisma.user.findUnique({
                where: { email },
            })

            if (!user) {
                return { success: false, error: 'Invalid email or password' }
            }

            if (!user.isActive) {
                return { success: false, error: 'Account is deactivated' }
            }

            const isValidPassword = await comparePassword(password, user.password)
            if (!isValidPassword) {
                return { success: false, error: 'Invalid email or password' }
            }

            const token = generateToken(user as unknown as User)
            const userWithoutPassword = {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role as User['role'],
                isActive: user.isActive,
                createdAt: user.createdAt.toISOString(),
                updatedAt: user.updatedAt.toISOString(),
            }

            this.currentUser = userWithoutPassword

            return { success: true, token, user: userWithoutPassword }
        } catch (error) {
            console.error('Login error:', error)
            return { success: false, error: 'An error occurred during login' }
        }
    }

    static async logout(): Promise<{ success: boolean }> {
        this.currentUser = null
        return { success: true }
    }

    static async verify(token: string): Promise<AuthResponse> {
        try {
            const payload = verifyToken(token)
            if (!payload) {
                return { success: false, error: 'Invalid token' }
            }

            const prisma = getPrismaClient()
            const user = await prisma.user.findUnique({
                where: { id: payload.userId },
            })

            if (!user || !user.isActive) {
                return { success: false, error: 'User not found or inactive' }
            }

            const userWithoutPassword = {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role as User['role'],
                isActive: user.isActive,
                createdAt: user.createdAt.toISOString(),
                updatedAt: user.updatedAt.toISOString(),
            }

            this.currentUser = userWithoutPassword

            return { success: true, user: userWithoutPassword }
        } catch (error: any) {
            if (error?.name === 'TokenExpiredError') {
                return { success: false, error: 'Token expired' }
            }
            console.error('Token verification error:', error)
            return { success: false, error: 'Token verification failed' }
        }
    }

    // Check if first-time setup is required (no users in database)
    static async checkSetupRequired(): Promise<{ required: boolean }> {
        try {
            const prisma = getPrismaClient()
            const userCount = await prisma.user.count()
            return { required: userCount === 0 }
        } catch (error) {
            console.error('Check setup required error:', error)
            return { required: false }
        }
    }

    static getCurrentUser(): User | null {
        return this.currentUser
    }
}
