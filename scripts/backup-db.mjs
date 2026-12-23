import pg from "pg";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const DATABASE_URL = process.env.DATABASE_URL || "postgres://remap:remap@127.0.0.1:55432/remapbank";
// Write backups inside the project directory (gitignored) instead of /tmp, which
// is wiped on reboot on most servers.
const BACKUP_DIR = process.env.BACKUP_DIR || "./backups";
const RETENTION_DAYS = Number(process.env.RETENTION_DAYS || 7);

async function main() {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  const tablesRes = await client.query(
    "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
  );
  const dump = {
    createdAt: new Date().toISOString(),
    database: new URL(DATABASE_URL).pathname.replace(/^\//, ""),
    tables: {},
  };
  for (const { tablename } of tablesRes.rows) {
    const colsRes = await client.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND is_generated = 'NEVER' ORDER BY ordinal_position",
      [tablename],
    );
    const columns = colsRes.rows.map((r) => r.column_name);
    const rowsRes = await client.query(`SELECT * FROM "${tablename}"`);
    dump.tables[tablename] = { columns, rows: rowsRes.rows };
  }
  await client.end();

  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(BACKUP_DIR, `remapbank_${ts}.json.gz`);
  const gz = zlib.gzipSync(JSON.stringify(dump));
  // The dump contains password hashes and session tokens: keep it private.
  fs.writeFileSync(file, gz, { mode: 0o600 });

  // retention
  const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  for (const name of fs.readdirSync(BACKUP_DIR)) {
    if (!/^remapbank_.*\.json\.gz$/.test(name)) continue;
    const full = path.join(BACKUP_DIR, name);
    const stat = fs.statSync(full);
    if (stat.mtimeMs < cutoff) fs.unlinkSync(full);
  }
  console.log(file);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
