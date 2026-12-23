# بانک ریمپ (Remap Bank)

فروشگاه Full-Stack واقعی برای فایل‌های تخصصی ایسیو: کاتالوگ، سبد خرید، سفارش، پرداخت زرین‌پال، حساب کاربری، پنل مدیریت و CMS داخلی.

## Self-hosting (PostgreSQL backend)

The app uses its own PostgreSQL backend (plain PostgreSQL + local file storage + cookie
sessions). It reads all settings from environment variables (see `.env.example`). A complete
Persian deployment guide — server, database, HTTPS, Zarinpal, SMTP, backups and
troubleshooting — is in [DEPLOY.md](./DEPLOY.md).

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
   3 reset emails per hour, 5 contact-form messages per hour per IP/email/mobile.

### Deployment notes

- Serve the app behind a reverse proxy over HTTPS and set `PUBLIC_URL` to the public
  address. Links sent to users (payment callback, password reset) and `sitemap.xml` /
  `robots.txt` use `PUBLIC_URL` when it is set, so the request `Host`/
  `X-Forwarded-For` headers cannot spoof them. Make sure the proxy sets
  `X-Forwarded-Proto` so session cookies carry the `Secure` flag.
- Session tokens are stored as SHA-256 hashes in `sessions`; sessions created by
  older versions (raw tokens) keep working until they expire, then every session
  is hashed. Sessions expire after 30 days and expired ones are pruned on login.
- `docker-compose.yml` binds Postgres to `127.0.0.1:5432` with development
  credentials (`remap`/`remap`). For production change the password and keep the
  port bound to localhost; the app talks to the database over the Docker network.

### Backups

The database is plain PostgreSQL; uploaded images and paid product files live under
`STORAGE_DIR` (default `./storage`), so a backup has two parts:

```sh
# 1. Database (all tables, compressed JSON, keeps 7 days in ./backups)
BACKUP_DIR=./backups bun scripts/backup-db.mjs

# 2. Uploaded files
tar -czf ./backups/storage-$(date +%F).tar.gz -C . storage

# Restore (database must be reachable; an empty database is filled, existing rows
# are kept and sequences are resynchronised)
bun scripts/restore-db.mjs backups/remapbank_<timestamp>.json.gz "$DATABASE_URL"
```

Backups contain password hashes, session hashes and SMTP settings: keep them
private (the script writes files with mode `0600`) and store them off the server.
Schedule the database backup with cron, e.g.
`0 3 * * * cd /srv/remap && BACKUP_DIR=/srv/remap/backups bun scripts/backup-db.mjs`.

### Build configuration

`vite.config.ts` uses `@lovable.dev/vite-tanstack-config`, a public package on the
public npm registry (`https://registry.npmjs.org/`). It wires together TanStack Start,
React, Tailwind CSS, tsconfig paths, Nitro, and duplicate-plugin/monorepo handling.
No Lovable account, hosting, or private registry is required.

### Quality checks

```sh
bun install --frozen-lockfile
bun run format
bun run lint
bun run typecheck
bun run test
bun run build
```

The same checks run in GitHub Actions (`.github/workflows/ci.yml`), together with
everything needed to run the app itself:

- a PostgreSQL service with the schema applied by `scripts/apply-schema.mjs`;
- the unit tests plus the CMS role/review/scheduling tests, which run against
  that database (they are skipped automatically by `bun test` when no database
  is reachable);
- a production build, then the server is started and `scripts/e2e-smoke.mjs`
  checks every public route family, security headers, auth guards on the API
  routes, file-serving traversal protection, 404s, `robots.txt` and `sitemap.xml`;
- Lighthouse (mobile) on the main pages via `scripts/lighthouse-audit.mjs`, with
  minimum scores for performance (0.70), accessibility (0.95), best practices
  (0.95) and SEO (0.95); override them with `LH_MIN_*` environment variables;
- the results are written to the job summary and posted as a commit comment
  (`scripts/ci-report.mjs`).

### Performance and SEO notes

- Text responses (HTML, JSON, JS, CSS, XML) are compressed with brotli or gzip in
  `src/server.ts`; hashed build assets under `/assets/` and `/_build/` are served
  with `Cache-Control: public, max-age=31536000, immutable`. Nitro serves the
  build output itself, so `vite.config.ts` carries a small Nitro module that
  enables `compressPublicAssets` (precompressed `.gz`/`.br` variants served by
  Nitro's static handler) and adds a 30-day cache to `/fonts/`, the hero images
  and the favicon (Lighthouse ignores cache lifetimes of 30 days or more).
- The storefront CSS is imported by the client entry (`src/client.tsx`), so the
  entry chunk carries it and the client manifest gives it to the root route.
  `tanstackStart.server.build.inlineCss` (enabled in `vite.config.ts`) inlines
  it into the SSR HTML (`<style data-tsr-inline-css>`) instead of a
  render-blocking `<link rel="stylesheet">`; the client manifest carries a
  placeholder and reads the CSS back from the DOM, so hydration does not
  download it a second time.
- Labels stay legible on phones: the `eyebrow` utility is 0.75rem and an
  unlayered rule in `src/styles.css` lifts the `text-[9px]`/`text-[10px]`/
  `text-[11px]` labels (and the hero schematic's SVG text) to 12px, which keeps
  Lighthouse's `font-size` audit (best practices) passing.
- The hero image asks for the 400w file on phones (`sizes` starts with
  `220px`), so a ~360px wide column does not download the 800w file.
- `scrollRestoration` in `src/router.tsx` only resets the scroll after a
  client-side navigation; a fresh page load is already at the top and skipping
  that `scrollTo(0, 0)` avoids a forced reflow right after hydration.
- `src/client.tsx` is TanStack Start's client entry (it picks `src/client.tsx`
  before its bundled default entry). It waits for the first contentful paint
  (a `PerformanceObserver` on the `paint` entries; two animation frames when
  paint timing is missing, and a 1 s timeout for background tabs where neither
  fires) before importing React, react-dom and `StartClient` and calling
  `hydrateRoot`, so the server HTML is on screen and no framework chunk is
  requested or evaluated before the first paint. Its only static import is the
  stylesheet, which keeps the CSS in the entry chunk so `inlineCss` still
  finds it.
- `/cart` renders its page header and — when the `br_cart` cookie (mirrored by
  `CartProvider` from the cart's line count, read by `getCartHint`) says the
  cart is empty — the empty-cart card in the server HTML. The rest of the body
  waits for the localStorage/account read, so without this the largest
  contentful paint was content that only appears after hydration.
- `vite.config.ts` groups the modules the client entry loads statically into a
  single `initial` chunk (`rolldownOptions.output.codeSplitting.groups` with the
  `$initial` tag); the entry imports one chunk instead of ~20 small ones, which
  removed ~25 requests and lifted Performance from 79–87 to 85–92. Lazy route
  chunks keep their own chunks. Client source maps are emitted too, because the
  merged chunk is above Lighthouse's 500 KiB `valid-source-maps` threshold and
  the maps name the original sources in unused-JavaScript reports.
- The home page preloads its hero image (`links` in `src/routes/index.tsx`), so
  the LCP request starts as soon as the head is read instead of after the
  inlined stylesheet has been scanned and the body parsed.
- `validateSearch` in `shop`, `blog`, `auth`, `payment/callback` and
  `reset-password` (and the server-fn schemas in the eager `*.functions.ts`
  modules) are hand-written or built inside `.validator(...)`. The client build
  strips every validator call, so zod is no longer part of the initial chunk;
  it loads only with the lazy route chunks whose forms import `validation.ts`.
- Fonts are self-hosted: the woff2 files in `public/fonts/` (Arabic and Latin
  subsets of Vazirmatn, IBM Plex Sans Arabic and JetBrains Mono) come from
  Google Fonts under the SIL Open Font License, and `src/styles.css` declares
  them with `@font-face`. No request is made to `fonts.googleapis.com` or
  `fonts.gstatic.com` when rendering a page.
- `/cart` stays indexable; `robots.txt` only closes `/admin`, `/account` and
  `/preview` (plus any paths added in the CMS SEO settings).

## Development

```sh
bun install
bun run dev
```
