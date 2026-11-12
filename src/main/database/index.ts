// Database initialization and Prisma client
import { PrismaClient } from '@prisma/client'
import path from 'path'
import fs from 'fs'
import { hashPassword } from '../auth/jwt'

let prisma: PrismaClient | null = null

function getUserDataDir(): string {
    if (process.env.APPDATA) {
        return path.join(process.env.APPDATA, 'com.pos-ims.app')
    }
    if (process.platform === 'darwin') {
        return path.join(process.env.HOME || '.', 'Library', 'Application Support', 'com.pos-ims.app')
    }
    return path.join(process.env.HOME || '.', '.config', 'pos-ims')
}

export function getPrismaClient(): PrismaClient {
    if (!prisma) {
        // Set database path portably: local dev.db for dev/test, or AppData for production
        const isDev = process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test' || !process.env.NODE_ENV
        const dbPath = process.env.DATABASE_PATH || (isDev
            ? path.join(process.cwd(), 'prisma', 'dev.db')
            : path.join(getUserDataDir(), 'pos-ims.db'))

        const dbDir = path.dirname(dbPath)
        if (!fs.existsSync(dbDir)) {
            fs.mkdirSync(dbDir, { recursive: true })
        }

        if (!isDev && !fs.existsSync(dbPath)) {
            const templatePath = path.join(process.cwd(), 'prisma', 'prod.db')
            if (fs.existsSync(templatePath)) {
                fs.copyFileSync(templatePath, dbPath)
                console.log('Created new database from template at', dbPath)
            }
        }

        process.env.DATABASE_URL = `file:${dbPath}`

        prisma = new PrismaClient({
            log: isDev ? ['query', 'error', 'warn'] : ['error'],
        })
    }
    return prisma
}

export async function initializeDatabase(): Promise<void> {
    const client = getPrismaClient()

    try {
        // Test connection
        await client.$connect()
        console.log('Database connected successfully')

        // Create default admin user if no users exist
        const userCount = await client.user.count()
        if (userCount === 0) {
            await seedDefaultData(client)
        }
    } catch (error) {
        console.error('Failed to initialize database:', error)
        throw error
    }
}

async function seedDefaultData(client: PrismaClient): Promise<void> {
    console.log('Seeding default data...')

    // NOTE: Shop Owner is NOT created here - they will register via SetupPage on first launch

    // Create default categories (using upsert to avoid P2002 constraint errors)
    const categories = ['Electronics', 'Clothing', 'Food & Beverages', 'Home & Garden', 'Other']
    for (const name of categories) {
        try {
            await client.category.upsert({
                where: { name },
                update: {},
                create: { name },
            })
        } catch (err) {
            // Silently skip if category already exists (handles race conditions)
            console.warn(`Category '${name}' seed skipped:`, (err as Error).message)
        }
    }

    console.log('Default categories seeded successfully')
}

export async function closeDatabase(): Promise<void> {
    if (prisma) {
        await prisma.$disconnect()
        prisma = null
    }
}
