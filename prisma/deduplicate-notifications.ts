import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

async function deduplicate() {
    console.log('Starting thorough deduplication of all notifications...')
    const notifications = await prisma.notification.findMany({
        orderBy: { createdAt: 'desc' }
    })

    const seen = new Set<string>()
    const toDelete: string[] = []

    for (const n of notifications) {
        let key = ''
        if (n.data) {
            try {
                const data = JSON.parse(n.data)
                if (data.productId && data.batchNo) {
                    key = `${n.type}:${data.productId}:${data.batchNo}`
                } else if (data.productId) {
                    key = `${n.type}:${data.productId}`
                } else if (data.batchNo) {
                    key = `${n.type}:${data.batchNo}`
                }
            } catch (e) { }
        }

        if (!key) {
            // Fallback to title/message for seeded data without JSON
            key = `${n.type}:${n.message}`
        }

        if (seen.has(key)) {
            toDelete.push(n.id)
            console.log(`Marking duplicate for deletion: ${n.type} - ${n.message} (${n.isRead ? 'Read' : 'Unread'})`)
        } else {
            seen.add(key)
        }
    }

    if (toDelete.length > 0) {
        await prisma.notification.deleteMany({
            where: { id: { in: toDelete } }
        })
        console.log(`Successfully deleted ${toDelete.length} duplicate notifications.`)
    } else {
        console.log('No duplicates found.')
    }
}

deduplicate().finally(() => prisma.$disconnect())
