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

const client = new pg.Client({ connectionString: targetUrl });
await client.connect();
await client.query("SET session_replication_role = replica");

for (const table of Object.keys(dump.tables)) {
  const { columns, rows } = dump.tables[table];
  await client.query(`TRUNCATE TABLE "${table}" CASCADE`);
  if (!rows.length) continue;
  const colList = columns.map((c) => `"${c}"`).join(", ");
  const placeholders = columns.map((_, i) => `$${i + 1}`).join(", ");
  const sql = `INSERT INTO "${table}" (${colList}) VALUES (${placeholders})`;
  for (const row of rows) {
    await client.query(
      sql,
      columns.map((c) => row[c]),
    );
  }
}
await client.query("SET session_replication_role = DEFAULT");
await client.end();
console.log("Restore complete:", Object.keys(dump.tables).length, "tables");
