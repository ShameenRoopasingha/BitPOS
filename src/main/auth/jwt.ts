// JWT Authentication utilities
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import type { User, Role } from '../../shared/types'

const JWT_SECRET = process.env.JWT_SECRET || 'pos-ims-super-secret-key-change-in-production'
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d'

export interface TokenPayload {
    userId: string
    email: string
    role: Role
}

export async function hashPassword(password: string): Promise<string> {
    const salt = await bcrypt.genSalt(10)
    return bcrypt.hash(password, salt)
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash)
}

export function generateToken(user: Pick<User, 'id' | 'email' | 'role'>): string {
    const payload: TokenPayload = {
        userId: user.id,
        email: user.email,
        role: user.role,
    }

    return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] })
}

export function verifyToken(token: string): TokenPayload | null {
    try {
        const decoded = jwt.verify(token, JWT_SECRET) as TokenPayload
        return decoded
    } catch (error: any) {
        if (error instanceof jwt.TokenExpiredError || error.name === 'TokenExpiredError') {
            console.error('Token expired:', error.expiredAt)
            throw error
        }
        console.error('Token verification failed:', error)
        return null
    }
}

export function decodeToken(token: string): TokenPayload | null {
    try {
        return jwt.decode(token) as TokenPayload
    } catch {
        return null
    }
}
