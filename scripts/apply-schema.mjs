// Applies the database schema to the database in DATABASE_URL.
// Safe to re-run: the base schema (with seed data) is only applied once, and the
// CMS role migrations are idempotent.
import pg from "pg";
import fs from "node:fs";

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const client = new pg.Client({ connectionString: DATABASE_URL });
await client.connect();

async function hasTable(name) {
  const r = await client.query("SELECT to_regclass($1) AS t", [`public.${name}`]);
  return r.rows[0]?.t != null;
}
async function hasColumn(table, column) {
  const r = await client.query(
    "SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND column_name=$2",
    [table, column],
  );
  return r.rows.length > 0;
}
async function apply(file) {
  const sql = fs.readFileSync(file, "utf8");
  await client.query(sql);
  console.log(`[schema] applied ${file}`);
}

try {
  if (!(await hasTable("users"))) await apply("drizzle/custom-backend.sql");
  else console.log("[schema] base schema already present");

  if ((await hasTable("profiles")) && !(await hasColumn("profiles", "password_hash"))) {
    await apply("drizzle/migrations/0002_custom_backend_auth.sql");
  }
  if (!(await hasTable("auth_throttle")) || !(await hasTable("password_reset_tokens"))) {
    await apply("drizzle/migrations/0003_custom_backend_security.sql");
  }
  if (!(await hasTable("cms_media"))) await apply("drizzle/migrations/0004_cms.sql");
  else console.log("[schema] CMS tables already present");
  await apply("drizzle/migrations/0005_cms_roles_review.sql");
  await apply("drizzle/migrations/0006_cms_app_roles.sql");

  const products = await client.query("SELECT COUNT(*)::int AS c FROM products");
  console.log(`[schema] ready — ${products.rows[0].c} products in catalog`);
} finally {
  await client.end();
}
