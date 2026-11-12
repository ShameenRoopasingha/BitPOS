require('dotenv').config();
const { Pool } = require('pg');

/** Creates a PostgreSQL connection pool using SUPABASE_DATABASE_URL. */
function createSupabasePool() {
    const connectionString = process.env.SUPABASE_DATABASE_URL;

    if (!connectionString) {
        console.error('SUPABASE_DATABASE_URL environment variable is missing.');
        process.exit(1);
    }

    return new Pool({
        connectionString,
        ssl: { rejectUnauthorized: false },
    });
}

module.exports = { createSupabasePool };

