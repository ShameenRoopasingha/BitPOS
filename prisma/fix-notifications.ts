import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

async function cleanup() {
    console.log('Starting enhanced cleanup of notifications...')
    const notifications = await prisma.notification.findMany()
    const toDelete: string[] = []

    for (const n of notifications) {
        if (n.data) {
            try {
                const data = JSON.parse(n.data)
                if (data.productId) {
                    const product = await prisma.product.findUnique({
                        where: { id: data.productId },
                        include: { inventory: true }
                    })

                    if (!product) {
                        toDelete.push(n.id)
                        console.log(`Deleting orphan: ${n.message}`)
                        continue
                    }

                    // Validate stock level
                    if (n.type === 'LOW_STOCK' || n.type === 'OUT_OF_STOCK') {
                        const inv = product.inventory
                        if (inv) {
                            if (n.type === 'LOW_STOCK' && inv.quantity > inv.minStock) {
                                toDelete.push(n.id)
                                console.log(`Deleting false LOW_STOCK (Qty: ${inv.quantity}, Min: ${inv.minStock}): ${product.name}`)
                            } else if (n.type === 'OUT_OF_STOCK' && inv.quantity > 0) {
                                toDelete.push(n.id)
                                console.log(`Deleting false OUT_OF_STOCK (Qty: ${inv.quantity}): ${product.name}`)
                            }
                        }
                    }
                }
            } catch (e) { }
        }

        // Catch leftovers without metadata
        const leftovers = ['Milk 1L', 'Greek Yogurt', 'USB-C', 'Mouse']
        if (leftovers.some(name => n.message.includes(name) || n.title.includes(name))) {
            if (!toDelete.includes(n.id)) {
                toDelete.push(n.id)
                console.log(`Deleting invalid legacy alert: ${n.message}`)
            }
        }
    }

    if (toDelete.length > 0) {
        await prisma.notification.deleteMany({
            where: { id: { in: toDelete } }
        })
        console.log(`Successfully deleted ${toDelete.length} invalid notifications.`)
    } else {
        console.log('No invalid notifications found.')
    }
}

cleanup().finally(() => prisma.$disconnect())
