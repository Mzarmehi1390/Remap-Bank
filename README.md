# E-Commerce Engine

پروژه فعلی را به‌عنوان یک فروشگاه Full-Stack واقعی بررسی کن. ابتدا تمام کدهای موجود، صفحات، کامپوننت‌ها، APIها و ساختار پروژه را Audit کن. سپس تمام قابلیت‌هایی که برای یک فروشگاه Production-Ready لازم است را شناسایی و پیاده‌سازی کن. هیچ قابلیت یا دکمه‌ای نباید Mock، Fake یا صرفاً نمایشی باشد. تمام قابلیت‌ها باید به Backend و Database واقعی متصل باشند. Authentication، کاربران، محصولات، دسته‌بندی‌ها، جستجو، فیلتر، سبد خرید، Wishlist، Checkout، سفارش‌ها، پرداخت، موجودی، تخفیف‌ها، پنل مدیریت، مدیریت کاربران، مدیریت سفارش‌ها، مدیریت محصولات، امنیت، Validation، Error Handling، Loading States و Responsive بودن را کامل پیاده‌سازی کن. در پایان کل پروژه را تست کن، خطاها را برطرف کن و فقط زمانی پروژه را نهایی اعلام کن که قابلیت‌های اصلی واقعاً قابل استفاده باشند و پروژه برای Deployment آماده باشد.

## Self-hosting (independent backend)

The app reads all backend settings from environment variables (see `.env.example`).

### Option A — Supabase backend

1. Create a Supabase project and apply the SQL in `drizzle/migrations/` (0000, 0001, then
   0003_harden_products_columns.sql which hides internal file paths from public reads).
2. Create storage buckets `product-images` and `product-files`.
3. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and the `VITE_*` equivalents to your project.
4. Set `ZARINPAL_MERCHANT_ID` for real payments.
5. Set `CRON_SECRET` for cron auth.

### Option B — Self-owned backend (Postgres + local storage + cookie sessions)

1. Start Postgres: `docker compose up -d`, then apply the standalone schema:
   `psql "$DATABASE_URL" -f drizzle/custom-backend.sql` (plain PostgreSQL; no Supabase needed).
   If you applied an earlier version of this schema, also apply
   `drizzle/migrations/0003_custom_backend_security.sql`.
2. Set server env: `DATABASE_URL=postgres://remap:remap@localhost:5432/remap`, `PUBLIC_URL`
   (e.g. `https://remapbank.ir`; used in payment callback and email links), `STORAGE_DIR=./storage`
   (optional), and `ZARINPAL_MERCHANT_ID`.
3. Optional: set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`
   to enable the "forgot password" email link. Without SMTP, the login page tells the user to
   contact support; signed-in users can still change their password from the account page.
4. Set `VITE_CUSTOM_BACKEND=true` before building (`bun run build`).
5. The first account that signs up becomes the store admin.
6. Uploaded files are stored under `STORAGE_DIR` and served by the app itself.
7. Login, signup and password reset requests are rate-limited in the database
   (`auth_throttle` table): 8 failed logins per 15 minutes, 5 signups per hour per IP,
   3 reset emails per hour.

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

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
