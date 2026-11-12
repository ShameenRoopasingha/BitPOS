const { createSupabasePool } = require('./scripts/supabase-pool');

const pool = createSupabasePool();

const tables = [
    'User', 'Category', 'Product', 'Inventory', 'InventoryBatch',
    'Sale', 'SaleItem', 'Return', 'ReturnItem', 'Customer', 'Supplier',
    'SupplierReturn', 'SupplierReturnItem', 'Notification', 'SyncQueue', 'SyncStatus'
];

async function enableRLS() {
    console.log('Enabling RLS on all tables...\n');

    for (const table of tables) {
        try {
            // Enable RLS
            await pool.query(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
            console.log(`✓ Enabled RLS on: ${table}`);

            // Drop existing policy if exists
            try {
                await pool.query(`DROP POLICY IF EXISTS "allow_all_${table}" ON "${table}"`);
            } catch (e) { }

            // Create permissive policy
            await pool.query(`CREATE POLICY "allow_all_${table}" ON "${table}" FOR ALL USING (true) WITH CHECK (true)`);
            console.log(`  ✓ Created policy for: ${table}`);
        } catch (err) {
            console.log(`✗ Error with ${table}: ${err.message}`);
        }
    }

    await pool.end();
    console.log('\nDone! RLS enabled on all tables.');
}

enableRLS();
