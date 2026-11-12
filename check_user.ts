// User Check Utility
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function checkUser() {
    console.log('Checking user authentication...')

    // Check if there are any users in the database
    const users = await prisma.user.findMany()
    console.log(`Found ${users.length} users in the database.`)

    if (users.length === 0) {
        console.log('No users found. Creating a default admin user.')
        const hashedPassword = await bcrypt.hash('admin123', 10)
        await prisma.user.create({
            data: {
                email: 'admin@pos.local',
                password: hashedPassword,
                name: 'Admin User',
                role: 'SHOP_OWNER'
            }
        })
        console.log('Default admin user created: admin@pos.local / admin123')
    } else {
        console.log('Users found:')
        users.forEach(user => {
            console.log(`- ${user.name} (${user.email}) - ${user.role}`)
        })
    }

    await prisma.$disconnect()
}

checkUser().catch(console.error)