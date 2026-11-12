import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

async function debug() {
    const notifications = await prisma.notification.findMany()
    console.log('--- Current Notifications ---')
    for (const n of notifications) {
        let hasProduct = 'N/A'
        if (n.data) {
            try {
                const data = JSON.parse(n.data)
                if (data.productId) {
                    const p = await prisma.product.findUnique({ where: { id: data.productId } })
                    hasProduct = p ? 'Exists' : 'DELETED'
                }
            } catch (e) { }
        }
        console.log(`ID: ${n.id} | Type: ${n.type} | Title: ${n.title} | Data: ${n.data} | Product Status: ${hasProduct}`)
    }
}

debug().finally(() => prisma.$disconnect())
