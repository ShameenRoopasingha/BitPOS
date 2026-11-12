const { createSupabasePool } = require('./scripts/supabase-pool');

const pool = createSupabasePool();

async function check() {
    const result = await pool.query('SELECT name, sku, price FROM "Product"');
    result.rows.forEach(row => {
        console.log(`Name: ${row.name}, SKU: ${row.sku}, Price: ${row.price}`);
    });
    await pool.end();
}

check();
