import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
    console.log('Starting seed...')

    // 1. Clean Data (Optional - use cautiously)
    // await prisma.saleItem.deleteMany()
    // await prisma.sale.deleteMany()
    // await prisma.inventoryBatch.deleteMany()
    // await prisma.inventory.deleteMany()
    // await prisma.product.deleteMany()
    // await prisma.supplier.deleteMany()
    // await prisma.category.deleteMany()
    // await prisma.customer.deleteMany()

    // 2. Create Users
    const hashedPassword = await bcrypt.hash('password123', 10)

    const users = [
        { email: 'shop@example.com', name: 'John Owner', role: 'SHOP_OWNER' },
        { email: 'admin@example.com', name: 'Sara Admin', role: 'SALES_ADMIN' },
        { email: 'cashier1@example.com', name: 'Mike Cashier', role: 'CASHIER' },
        { email: 'seller1@example.com', name: 'Alex Seller', role: 'SELLER' },
    ]

    for (const u of users) {
        await prisma.user.upsert({
            where: { email: u.email },
            update: {},
            create: {
                ...u,
                password: hashedPassword,
            },
        })
    }
    console.log('Users seeded.')

    // 3. Create Categories
    const categoriesData = [
        'Beverages',
        'Dairy & Eggs',
        'Pantry',
        'Fresh Produce',
        'Household',
        'Pharmacy',
        'Electronics'
    ]

    const categories = []
    for (const name of categoriesData) {
        const cat = await prisma.category.upsert({
            where: { name },
            update: {},
            create: { name }
        })
        categories.push(cat)
    }
    console.log('Categories seeded.')

    // 4. Create Suppliers
    const suppliersData = [
        { name: 'Global Foods Inc', company: 'Global Foods', email: 'sales@globalfoods.com', phone: '1234567890' },
        { name: 'Daily Fresh Co', company: 'Daily Fresh', email: 'contact@dailyfresh.com', phone: '0987654321' },
        { name: 'PharmaPure', company: 'PharmaPure Ltd', email: 'info@pharmapure.com', phone: '555666777' },
        { name: 'TechOne', company: 'TechOne Systems', email: 'support@techone.com', phone: '111222333' },
    ]

    const suppliers = []
    for (const s of suppliersData) {
        const sup = await prisma.supplier.upsert({
            where: { email: s.email ?? '' },
            update: {},
            create: s
        })
        suppliers.push(sup)
    }
    console.log('Suppliers seeded.')

    // 5. Create Products & Inventory
    const productsData = [
        { sku: 'P001', name: 'Coca Cola 500ml', price: 1.5, cost: 0.8, categoryName: 'Beverages', supplierEmail: 'sales@globalfoods.com' },
        { sku: 'P002', name: 'Milk 1L', price: 2.0, cost: 1.2, categoryName: 'Dairy & Eggs', supplierEmail: 'contact@dailyfresh.com' },
        { sku: 'P003', name: 'Bread White', price: 1.2, cost: 0.6, categoryName: 'Pantry', supplierEmail: 'contact@dailyfresh.com' },
        { sku: 'P004', name: 'Apples 1kg', price: 3.5, cost: 2.0, categoryName: 'Fresh Produce', supplierEmail: 'contact@dailyfresh.com' },
        { sku: 'P005', name: 'Detergent 2L', price: 8.0, cost: 4.5, categoryName: 'Household', supplierEmail: 'sales@globalfoods.com' },
        { sku: 'P006', name: 'Paracetamol 500mg', price: 5.0, cost: 2.5, categoryName: 'Pharmacy', supplierEmail: 'info@pharmapure.com' },
        { sku: 'P007', name: 'USB-C Cable 2m', price: 12.0, cost: 5.0, categoryName: 'Electronics', supplierEmail: 'support@techone.com' },
        { sku: 'P008', name: 'Greek Yogurt 500g', price: 4.0, cost: 2.5, categoryName: 'Dairy & Eggs', supplierEmail: 'contact@dailyfresh.com' },
        { sku: 'P009', name: 'Basmati Rice 5kg', price: 15.0, cost: 10.0, categoryName: 'Pantry', supplierEmail: 'sales@globalfoods.com' },
        { sku: 'P010', name: 'Vitamin C 1000mg', price: 18.0, cost: 12.0, categoryName: 'Pharmacy', supplierEmail: 'info@pharmapure.com' },
    ]

    for (const p of productsData) {
        const cat = categories.find(c => c.name === p.categoryName)
        const sup = suppliers.find(s => s.email === p.supplierEmail)

        const product = await prisma.product.upsert({
            where: { sku: p.sku },
            update: {},
            create: {
                sku: p.sku,
                name: p.name,
                price: p.price,
                cost: p.cost,
                categoryId: cat!.id,
                supplierId: sup!.id,
                inventory: {
                    create: {
                        quantity: 0, // Will be updated by batches
                        minStock: 10,
                    }
                }
            }
        })

        // Create initial batches
        const inv = await prisma.inventory.findUnique({ where: { productId: product.id } })
        if (inv) {
            const batchNo = `BN-${p.sku}-001`
            const qty = 50
            await prisma.inventoryBatch.create({
                data: {
                    inventoryId: inv.id,
                    batchNo: batchNo,
                    quantity: qty,
                    expiryDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365), // 1 year from now
                    status: 'GOOD'
                }
            })

            // Update inventory total
            await prisma.inventory.update({
                where: { id: inv.id },
                data: { quantity: qty }
            })
        }
    }
    console.log('Products and Inventory seeded.')

    // 6. Create Customers
    const customersData = [
        { name: 'Alice Regular', email: 'alice@gmail.com', phone: '123-456-7890', address: '123 Main St' },
        { name: 'Bob Friend', email: 'bob@yahoo.com', phone: '987-654-3210', address: '456 Side St' },
        { name: 'Charlie Occasional', phone: '55667788', address: '789 Oak Ave' }
    ]

    const customers = []
    for (const c of customersData) {
        const cust = await prisma.customer.upsert({
            where: { email: c.email ?? 'no-email@example.com' },
            update: {},
            create: c
        })
        customers.push(cust)
    }
    console.log('Customers seeded.')

    // 7. Create Some Sales
    const dummyUser = await prisma.user.findFirst({ where: { role: 'SELLER' } })
    const dummyProduct = await prisma.product.findFirst({ where: { sku: 'P001' } })

    if (dummyUser && dummyProduct) {
        await prisma.sale.create({
            data: {
                saleNumber: `SALE-${Date.now()}`,
                userId: dummyUser.id,
                customerId: customers[0].id,
                subtotal: 3.0,
                tax: 0.3,
                total: 3.3,
                paymentType: 'CASH',
                items: {
                    create: [
                        {
                            productId: dummyProduct.id,
                            quantity: 2,
                            price: dummyProduct.price,
                            total: 3.0,
                        }
                    ]
                }
            }
        })
    }
    console.log('Sample Sales seeded.')

    // 8. Create Notifications
    const milk = await prisma.product.findUnique({ where: { sku: 'P002' }, include: { inventory: true } })
    const yogurt = await prisma.product.findUnique({ where: { sku: 'P008' }, include: { inventory: true } })

    const notifications = []

    // Only create "Low Stock" if it's actually low (matching the 50 qty we seed)
    if (milk && milk.inventory && milk.inventory.quantity <= milk.inventory.minStock) {
        notifications.push({
            type: 'LOW_STOCK',
            title: 'Low Stock Alert',
            message: `${milk.name} is running low (${milk.inventory.quantity} units remaining)`,
            isRead: false,
            data: JSON.stringify({ productId: milk.id })
        })
    }

    // Create an expiry warning only if product exists
    if (yogurt) {
        notifications.push({
            type: 'EXPIRING_SOON',
            title: 'Expiry Warning',
            message: `${yogurt.name} batch BN-P008-001 expires in 5 days`,
            isRead: false,
            data: JSON.stringify({ productId: yogurt.id })
        })
    }

    if (notifications.length > 0) {
        await prisma.notification.createMany({
            data: notifications as any
        })
    }
    console.log('Notifications seeded.')

    console.log('Seeding completed successfully!')
}

main()
    .catch((e) => {
        console.error(e)
        process.exit(1)
    })
    .finally(async () => {
        await prisma.$disconnect()
    })
