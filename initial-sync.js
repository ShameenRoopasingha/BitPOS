const { PrismaClient } = require('@prisma/client');
const { createSupabasePool } = require('./scripts/supabase-pool');

const pool = createSupabasePool();

const prisma = new PrismaClient();

const tables = [
    { name: 'Category', prisma: 'category' },
    { name: 'Supplier', prisma: 'supplier' },
    { name: 'Customer', prisma: 'customer' },
    { name: 'User', prisma: 'user' },
    { name: 'Product', prisma: 'product' },
    { name: 'Inventory', prisma: 'inventory' },
    { name: 'InventoryBatch', prisma: 'inventoryBatch' },
    { name: 'Sale', prisma: 'sale' },
    { name: 'SaleItem', prisma: 'saleItem' },
    { name: 'Return', prisma: 'return' },
    { name: 'ReturnItem', prisma: 'returnItem' },
    { name: 'SupplierReturn', prisma: 'supplierReturn' },
    { name: 'SupplierReturnItem', prisma: 'supplierReturnItem' },
    { name: 'Notification', prisma: 'notification' },
];

// Relation fields to exclude when syncing
const excludeFields = ['category', 'product', 'user', 'customer', 'supplier', 'inventory',
    'sale', 'items', 'batches', 'sales', 'products', 'supplierReturns', 'returns',
    'returnItems', 'saleItems', 'supplierReturnItems', 'return'];

async function syncData() {
    console.log('Starting initial sync to Supabase...\n');

    let totalSynced = 0;

    for (const table of tables) {
        try {
            // Get all local records
            const records = await prisma[table.prisma].findMany();
            console.log(`${table.name}: Found ${records.length} records`);

            for (const record of records) {
                try {
                    // Filter out relation fields
                    const columns = Object.keys(record).filter(k => !excludeFields.includes(k));
                    const values = columns.map(k => {
                        const val = record[k];
                        if (val instanceof Date) return val.toISOString();
                        return val;
                    });

                    const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
                    const updateSet = columns.map((col, i) => `"${col}" = $${i + 1}`).join(', ');

                    const query = `
            INSERT INTO "${table.name}" (${columns.map(c => `"${c}"`).join(', ')})
            VALUES (${placeholders})
            ON CONFLICT ("id") DO UPDATE SET ${updateSet}
          `;

                    await pool.query(query, values);
                    totalSynced++;
                } catch (err) {
                    console.log(`  Error syncing ${table.name} record ${record.id}: ${err.message}`);
                }
            }

            console.log(`  ✓ Synced ${records.length} ${table.name} records`);
        } catch (err) {
            console.log(`✗ Error with ${table.name}: ${err.message}`);
        }
    }

    await pool.end();
    await prisma.$disconnect();

    console.log(`\nDone! Synced ${totalSynced} total records to Supabase.`);
}

syncData();
