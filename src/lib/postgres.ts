import { Pool, types, type QueryResultRow } from "pg";

// DATE (oid 1082) defaults to parsing into a JS Date at UTC midnight, which then
// shifts to the previous day once serialized through toISOString() in a negative
// UTC-offset timezone. Keep it as the raw 'YYYY-MM-DD' string instead.
types.setTypeParser(1082, (val: string) => val);

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

export function query<T extends QueryResultRow = any>(text: string, params?: unknown[]) {
    return pool.query<T>(text, params);
}

export function getClient() {
    return pool.connect();
}
