import { PrismaClient } from '@prisma/client'
import { InventoryService } from '../src/main/services/inventory.service'
import { getPrismaClient } from '../src/main/database'

const prisma = new PrismaClient()

async function testQuarantine() {
    console.log('--- Testing Inventory Quarantine ---')

    // 1. Create a dummy product
    const category = await prisma.category.findFirst() || await prisma.category.create({ data: { name: 'Test' } })
    const product = await prisma.product.create({
        data: {
            sku: 'TEST-QUAR-001',
            name: 'Quarantine Test Item',
            price: 10,
            cost: 5,
            isActive: true,
            categoryId: category.id
        }
    })

    console.log(`Created test product: ${product.name}`)

    // 2. Add GOOD stock (10 units)
    await InventoryService.updateStock(product.id, 10, {
        batchNo: 'B-GOOD',
        quantity: 10,
        status: 'GOOD'
    })

    let inv = await prisma.inventory.findUnique({ where: { productId: product.id } })
    console.log(`Initial GOOD stock: ${inv?.quantity} (Expected: 10)`)

    // 3. Add DEFECTIVE stock (5 units)
    await InventoryService.updateStock(product.id, 5, {
        batchNo: 'B-DEFECT',
        quantity: 5,
        status: 'DEFECTIVE'
    })

    inv = await prisma.inventory.findUnique({ where: { productId: product.id } })
    console.log(`Stock after adding DEFECTIVE: ${inv?.quantity} (Expected: 10)`)

    // 4. Update DEFECTIVE to GOOD
    const batch = await prisma.inventoryBatch.findFirst({
        where: { inventory: { productId: product.id }, batchNo: 'B-DEFECT' }
    })

    if (batch) {
        await InventoryService.updateBatch(batch.id, { status: 'GOOD' })
        inv = await prisma.inventory.findUnique({ where: { productId: product.id } })
        console.log(`Stock after marking DEFECTIVE as GOOD: ${inv?.quantity} (Expected: 15)`)
    }

    // 5. Cleanup
    await prisma.inventoryBatch.deleteMany({ where: { inventory: { productId: product.id } } })
    await prisma.inventory.delete({ where: { productId: product.id } })
    await prisma.product.delete({ where: { id: product.id } })

    console.log('--- Test Complete ---')
}

testQuarantine().finally(() => prisma.$disconnect())
