import pg from "pg";
import fs from "node:fs";
import zlib from "node:zlib";

const backupFile = process.argv[2];
const targetUrl = process.argv[3] || process.env.DATABASE_URL;
if (!backupFile || !targetUrl) {
  console.error("Usage: node scripts/restore-db.mjs <backup.json.gz> <target_database_url>");
  process.exit(1);
}

const raw = fs.readFileSync(backupFile);
const dump = JSON.parse(zlib.gunzipSync(raw).toString("utf8"));

const quoteIdent = (name) => `"${name.replace(/"/g, '""')}"`;

// Insert parent tables before the tables that reference them. This keeps the
// restore working for regular database owners (session_replication_role needs
// a superuser).
function topoOrder(tables, fkRows) {
  const set = new Set(tables);
  const parents = new Map(tables.map((t) => [t, new Set()]));
  for (const { child, parent } of fkRows) {
    if (child === parent || !set.has(child) || !set.has(parent)) continue;
    parents.get(child).add(parent);
  }
  const ordered = [];
  const placed = new Set();
  while (ordered.length < tables.length) {
    let progressed = false;
    for (const t of tables) {
      if (placed.has(t)) continue;
      let ready = true;
      for (const p of parents.get(t)) {
        if (!placed.has(p)) {
          ready = false;
          break;
        }
      }
      if (ready) {
        ordered.push(t);
        placed.add(t);
        progressed = true;
      }
    }
    if (!progressed) {
      // Cycle fallback (should not occur in this schema).
      for (const t of tables) if (!placed.has(t)) ordered.push(t);
      break;
    }
  }
  return ordered;
}

const client = new pg.Client({ connectionString: targetUrl });
await client.connect();

try {
  const tables = Object.keys(dump.tables);
  const fkRes = await client.query(
    "SELECT c.relname AS child, p.relname AS parent FROM pg_constraint con " +
      "JOIN pg_class c ON c.oid = con.conrelid JOIN pg_class p ON p.oid = con.confrelid " +
      "WHERE con.contype = 'f' AND con.connamespace = 'public'::regnamespace",
  );
  const ordered = topoOrder(tables, fkRes.rows);

  const jsonRes = await client.query(
    "SELECT table_name, column_name FROM information_schema.columns " +
      "WHERE table_schema = 'public' AND data_type IN ('json', 'jsonb')",
  );
  const jsonCols = new Map();
  for (const { table_name, column_name } of jsonRes.rows) {
    if (!jsonCols.has(table_name)) jsonCols.set(table_name, new Set());
    jsonCols.get(table_name).add(column_name);
  }

  if (tables.length) {
    await client.query(
      `TRUNCATE TABLE ${tables.map(quoteIdent).join(", ")} RESTART IDENTITY CASCADE`,
    );
  }

  for (const table of ordered) {
    const { columns, rows } = dump.tables[table];
    if (!rows.length) continue;
    const colList = columns.map(quoteIdent).join(", ");
    const placeholders = columns.map((_, i) => `$${i + 1}`).join(", ");
    const sql = `INSERT INTO ${quoteIdent(table)} (${colList}) VALUES (${placeholders})`;
    for (const row of rows) {
      try {
        const values = columns.map((c) => {
          const value = row[c];
          // node-postgres serializes JS arrays as Postgres array literals.
          // JSON/JSONB columns that hold arrays need an explicit JSON string.
          if (value != null && jsonCols.get(table)?.has(c)) return JSON.stringify(value);
          return value;
        });
        await client.query(sql, values);
      } catch (error) {
        error.message = `restore failed on table ${table}: ${error.message}`;
        throw error;
      }
    }
  }

  // Keep serial/identity sequences in sync with the restored rows.
  for (const table of tables) {
    const colsRes = await client.query(
      "SELECT column_name FROM information_schema.columns " +
        "WHERE table_schema = 'public' AND table_name = $1 " +
        "AND (is_identity = 'YES' OR column_default LIKE 'nextval%')",
      [table],
    );
    for (const { column_name: col } of colsRes.rows) {
      const seqRes = await client.query("SELECT pg_get_serial_sequence($1, $2) AS seq", [
        table,
        col,
      ]);
      const seq = seqRes.rows[0]?.seq;
      if (!seq) continue;
      await client.query(
        `SELECT setval($1, COALESCE((SELECT MAX(${quoteIdent(col)}) FROM ${quoteIdent(table)}), 1), ` +
          `(SELECT COUNT(*) > 0 FROM ${quoteIdent(table)}))`,
        [seq],
      );
    }
  }
} finally {
  await client.end();
}
console.log("Restore complete:", Object.keys(dump.tables).length, "tables");
