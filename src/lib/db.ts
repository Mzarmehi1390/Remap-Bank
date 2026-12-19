import { Pool } from "pg";

let pool: Pool | null = null;

export function getDb(): Pool {
  if (pool) return pool;
  const url = process.env["DATABASE_URL"];
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }
  pool = new Pool({ connectionString: url, max: 10 });
  return pool;
}

export async function dbQuery<T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
): Promise<T[]> {
  const res = await getDb().query(text, params);
  return res.rows as T[];
}

export async function dbOne<T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
): Promise<T | null> {
  const rows = await dbQuery<T>(text, params);
  return rows[0] ?? null;
}
