const { createSupabasePool } = require('./scripts/supabase-pool');

const pool = createSupabasePool();

async function checkCounts() {
    const tables = ['User', 'Category', 'Product', 'Inventory', 'Sale', 'Customer', 'Supplier', 'Notification'];

    console.log('Record counts in Supabase:\n');

    for (const table of tables) {
        try {
            const result = await pool.query(`SELECT COUNT(*) FROM "${table}"`);
            console.log(`${table}: ${result.rows[0].count} records`);
        } catch (err) {
            console.log(`${table}: Error - ${err.message}`);
        }
    }

    await pool.end();
}

checkCounts();
