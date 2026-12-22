# بانک ریمپ (Remap Bank)

فروشگاه Full-Stack واقعی برای فایل‌های تخصصی ایسیو: کاتالوگ، سبد خرید، سفارش، پرداخت زرین‌پال، حساب کاربری، پنل مدیریت و CMS داخلی.

## Self-hosting (PostgreSQL backend)

The app uses its own PostgreSQL backend (plain PostgreSQL + local file storage + cookie
sessions). It reads all settings from environment variables (see `.env.example`).

1. Start Postgres: `docker compose up -d`. On first start it applies
   `drizzle/custom-backend.sql` and the CMS migrations (`0004`–`0006`) automatically.
   For an existing database, apply them manually:
   ```sh
   psql "$DATABASE_URL" -f drizzle/custom-backend.sql
   psql "$DATABASE_URL" -f drizzle/migrations/0004_cms.sql
   psql "$DATABASE_URL" -f drizzle/migrations/0005_cms_roles_review.sql
   psql "$DATABASE_URL" -f drizzle/migrations/0006_cms_app_roles.sql
   ```
2. Set server env: `DATABASE_URL=postgres://remap:remap@localhost:5432/remap`, `PUBLIC_URL`
   (e.g. `https://remapbank.ir`; used in payment callback and email links), `STORAGE_DIR=./storage`
   (optional), and `ZARINPAL_MERCHANT_ID`.
3. Optional: set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`
   to enable the "forgot password" email link. Without SMTP, the login page tells the user to
   contact support; signed-in users can still change their password from the account page.
4. No client build flag is needed. Build with `bun run build` (for a local Node server:
   `NITRO_PRESET=node-server bun run build && node .output/server/index.mjs`).
5. The first account that signs up becomes the store admin.
6. Uploaded files are stored under `STORAGE_DIR` and served by the app itself.
7. Login, signup and password reset requests are rate-limited in the database
   (`auth_throttle` table): 8 failed logins per 15 minutes, 5 signups per hour per IP,
   3 reset emails per hour.

### Build configuration

`vite.config.ts` uses `@lovable.dev/vite-tanstack-config`, a public package on the
public npm registry (`https://registry.npmjs.org/`). It wires together TanStack Start,
React, Tailwind CSS, tsconfig paths, Nitro, and duplicate-plugin/monorepo handling.
No Lovable account, hosting, or private registry is required.

### Quality checks

```sh
bun install --frozen-lockfile
bun run lint
bun run typecheck
bun run test
bun run build
```

The same checks run in GitHub Actions (`.github/workflows/ci.yml`).

## Development

```sh
bun install
bun run dev
```
