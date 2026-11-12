/**
 * Supabase Keep-Alive Ping Script
 * Pings the Supabase PostgreSQL database to keep the project active and prevent auto-pause.
 */
require('dotenv').config();
const { Pool } = require('pg');

async function keepAlive() {
    const connectionString = process.env.SUPABASE_DATABASE_URL;

    if (!connectionString) {
        console.error('[Keep-Alive] ❌ SUPABASE_DATABASE_URL environment variable is missing.');
        process.exit(1);
    }

    const pool = new Pool({
        connectionString,
        ssl: { rejectUnauthorized: false },
        connectionTimeoutMillis: 10000,
    });

    try {
        console.log(`[Keep-Alive] Pinging Supabase at ${new Date().toISOString()}...`);
        const res = await pool.query('SELECT NOW() as timestamp, current_database() as db;');
        console.log(`[Keep-Alive] ✅ Success! Connected to database '${res.rows[0].db}' at ${res.rows[0].timestamp}`);
    } catch (err) {
        console.error('[Keep-Alive] ❌ Connection failed:', err.message);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

keepAlive();
