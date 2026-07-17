import { Pool, type QueryResultRow } from "pg";

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

export function query<T extends QueryResultRow = any>(text: string, params?: unknown[]) {
    return pool.query<T>(text, params);
}
