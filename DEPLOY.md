# راهنمای کامل اجرا و انتشار — بانک ریمپ (Remap-Bank)

این سند همهٔ کارهایی است که برای اجرای واقعی سایت روی سرور (از صفر تا پرداخت واقعی و بکاپ) لازم است. سایت یک اپلیکیشن **TanStack Start + Nitro** است که با یک پروسهٔ Node اجرا می‌شود و برای داده‌ها به **PostgreSQL** و برای فایل‌های آپلودی به یک **پوشهٔ ماندگار روی دیسک** نیاز دارد.

> فایل‌های مربوط: `.env.example` (متغیرها)، `docker-compose.yml` (پستگرس)، `scripts/apply-schema.mjs` (ساخت/به‌روزرسانی دیتابیس)، `scripts/backup-db.mjs` و `scripts/restore-db.mjs` (بکاپ)، `.github/workflows/ci.yml` (تست خودکار).

## فهرست

1. [پیش‌نیازها](#۱-پیشنیازها)
2. [متغیرهای محیطی](#۲-متغیرهای-محیطی)
3. [دیتابیس PostgreSQL](#۳-دیتابیس-postgresql)
4. [بیلد و اجرا](#۴-بیلد-و-اجرا)
5. [اجرای دائمی با systemd](#۵-اجرای-دائمی-با-systemd)
6. [ریورس‌پروکسی و HTTPS](#۶-ریورسپروکسی-و-https)
7. [تنظیمات بعد از اولین اجرا](#۷-تنظیمات-بعد-از-اولین-اجرا)
8. [بکاپ و بازیابی](#۸-بکاپ-و-بازیابی)
9. [به‌روزرسانی نسخه](#۹-بهروزرسانی-نسخه)
10. [بررسی سلامت و تست‌ها](#۱۰-بررسی-سلامت-و-تستها)
11. [رفع اشکال](#۱۱-رفع-اشکال)
12. [پیوست: Dockerfile و docker-compose نمونه](#۱۲-پیوست-dockerfile-و-docker-compose-نمونه)

---

## ۱) پیش‌نیازها

- **سرور لینوکس** (Ubuntu/Debian یا هر توزیعی با systemd) — یک VPS ساده کافی است.
- **Node.js نسخهٔ ۲۰ یا بالاتر** (پیشنهاد: ۲۲).
- **Bun** (مدیر بسته و اجرای اسکریپت‌ها):
  ```sh
  curl -fsSL https://bun.sh/install | bash
  ```
- **PostgreSQL 16** — یا با `docker compose` روی همان سرور (فایل `docker-compose.yml` مخزن) یا یک PostgreSQL مدیریت‌شده.
- **دامنه** که به IP سرور اشاره کند (برای HTTPS و درگاه پرداخت لازم است).
- **دیسک ماندگار** برای فایل‌های آپلودی (تصاویر محصولات، فایل‌های خریداران، رسانهٔ CMS).
- **Docker** (اختیاری) اگر می‌خواهید پستگرس را با `docker compose` بالا بیاورید.

پورت‌های لازم: ۸۰ و ۴۴۳ برای وب (ریورس‌پروکسی)؛ پورت خود اپ (پیش‌فرض ۳۰۰۰) لازم نیست از بیرون باز باشد.

---

## ۲) متغیرهای محیطی

همهٔ تنظیمات سرور از محیط خوانده می‌شود. الگو در `.env.example` است:

```sh
# --- اجباری ---
DATABASE_URL="postgres://remap:رمز_قوی@127.0.0.1:5432/remapbank"
PUBLIC_URL="https://example.ir"          # آدرس عمومی سایت (بدون / انتهایی)
ZARINPAL_MERCHANT_ID="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"  # شناسهٔ پذیرندهٔ زرین‌پال (حداقل ۳۰ کاراکتر)

# --- پوشهٔ فایل‌های آپلودی (پیش‌فرض: ./storage) ---
STORAGE_DIR="/srv/remap/storage"

# --- ایمیل بازیابی رمز (اختیاری؛ در پنل ادمین هم قابل تنظیم است) ---
SMTP_HOST=""
SMTP_PORT="587"
SMTP_SECURE="false"
SMTP_USER=""
SMTP_PASS=""
MAIL_FROM="بانک ریمپ <no-reply@example.ir>"
```

| متغیر | اجباری | توضیح |
| --- | --- | --- |
| `DATABASE_URL` | ✅ | رشتهٔ اتصال PostgreSQL. بدون آن سرور بالا نمی‌آید. |
| `PUBLIC_URL` | ✅ (برای پرداخت/ایمیل) | آدرس عمومی سایت؛ در لینک پرداخت، لینک بازیابی رمز، `sitemap.xml` و `robots.txt` استفاده می‌شود. اگر خالی باشد از هدرهای درخواست (`Host` / `X-Forwarded-Proto`) حدس زده می‌شود که پشت پروکسی قابل اعتماد نیست. `APP_URL` هم به‌عنوان جایگزین پذیرفته می‌شود. |
| `ZARINPAL_MERCHANT_ID` | برای پرداخت واقعی | شناسهٔ پذیرندهٔ زرین‌پال از پنل زرین‌پال. اگر خالی باشد، شروع پرداخت خطای «درگاه پرداخت پیکربندی نشده» می‌دهد. |
| `STORAGE_DIR` | خیر | مسیر پوشهٔ ذخیرهٔ فایل‌ها (پیش‌فرض `./storage` نسبت به پوشهٔ اجرا). باید نوشتنی و ماندگار باشد. |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` / `MAIL_FROM` | خیر | برای ارسال ایمیل بازیابی رمز. اگر در پنل مدیریت تنظیمات SMTP ذخیره شده باشد، آن اولویت دارد؛ وگرنه این متغیرها استفاده می‌شوند. بدون SMTP، بازیابی رمز از طریق ایمیل غیرفعال است. |
| `PORT` / `HOST` | خیر | پورت و آدرس گوش‌دادن سرور (پیش‌فرض پورت ۳۰۰۰). |
| `BACKUP_DIR` / `RETENTION_DAYS` | خیر | برای اسکریپت بکاپ (پیش‌فرض `./backups` و ۷ روز نگهداری). |

> فایل `.env` را با دسترسی محدود نگه دارید: `chmod 600 .env`. این فایل رمز دیتابیس و درگاه را دارد.

---

## ۳) دیتابیس PostgreSQL

### گزینهٔ الف) با Docker Compose (ساده‌ترین)

فایل `docker-compose.yml` مخزن یک PostgreSQL 16 می‌سازد و در اولین اجرا اسکیمای پایه (`drizzle/custom-backend.sql`) و مهاجرت‌های CMS (`0004` تا `0006`) را اعمال می‌کند:

```sh
docker compose up -d
```

- پورت پستگرس فقط روی `127.0.0.1:5432` باز می‌شود (از بیرون در دسترس نیست).
- نام کاربری/رمز پیش‌فرض توسعه `remap` / `remap` است. **برای محیط واقعی** در `docker-compose.yml` مقدار `POSTGRES_PASSWORD` را عوض کنید و همان را در `DATABASE_URL` بگذارید.
- داده‌ها در volume به نام `pgdata` می‌مانند.

### گزینهٔ ب) PostgreSQL مدیریت‌شده

اگر دیتابیس ابری (مثلاً یک سرویس PostgreSQL مدیریت‌شده) دارید، فقط `DATABASE_URL` را به آن ست کنید و اسکیما را اعمال کنید.

### اعمال اسکیما (هر دو گزینه)

پس از نصب پکیج‌ها (`bun install --frozen-lockfile`)، این دستور اسکیما و مهاجرت‌ها را اعمال می‌کند. **تکرارش بی‌خطر است** (اسکیمای پایه را فقط یک بار می‌سازد و مهاجرت‌ها idempotent هستند):

```sh
DATABASE_URL="postgres://remap:رمز@127.0.0.1:5432/remapbank" node scripts/apply-schema.mjs
```

خروجی موفق چیزی شبیه این است: `[schema] ready — N products in catalog`.

اگر بخواهید دستی با `psql` اعمال کنید (فقط برای دیتابیس تازه):

```sh
psql "$DATABASE_URL" -f drizzle/custom-backend.sql
psql "$DATABASE_URL" -f drizzle/migrations/0004_cms.sql
psql "$DATABASE_URL" -f drizzle/migrations/0005_cms_roles_review.sql
psql "$DATABASE_URL" -f drizzle/migrations/0006_cms_app_roles.sql
```

> برای ارتقای دیتابیسی که نسخهٔ قدیمی دارد، به‌جای فایل‌های بالا همین `scripts/apply-schema.mjs` را اجرا کنید؛ مهاجرت‌های `0002` و `0003` را هم خودش تشخیص می‌دهد و اعمال می‌کند.

---

## ۴) بیلد و اجرا

```sh
git clone https://github.com/Mzarmehi1390/Remap-Bank.git /srv/remap
cd /srv/remap
bun install --frozen-lockfile
NITRO_PRESET=node-server bun run build
```

خروجی بیلد در `.output/` است: `.output/server/index.mjs` (سرور) و `.output/public/` (فایل‌های استاتیک؛ خود اپ آن‌ها را سرو می‌کند، پس هاست استاتیک جدا لازم نیست).

اجرای آزمایشی:

```sh
DATABASE_URL="postgres://..." PUBLIC_URL="https://example.ir" STORAGE_DIR="/srv/remap/storage" \
PORT=3000 HOST=127.0.0.1 node .output/server/index.mjs
```

سالم بودن سرور را با این آدرس بسنجید (اتصال دیتابیس را هم بررسی می‌کند و پاسخ `no-store` می‌دهد):

```sh
curl -fsS http://127.0.0.1:3000/api/health
```

> فایل‌های آپلودی (تصاویر محصولات، فایل‌های خریداری‌شده، رسانهٔ CMS) در `STORAGE_DIR` ذخیره می‌شوند و از طریق خود اپ سرو می‌شوند. فایل‌های محصول (`product-files/...`) فقط با ورود کاربر و از مسیر دانلود امن قابل دریافت‌اند و مسیر `/api/files` فقط پیشوندهای عمومی (`product-images/` و `media/`) را می‌دهد.

---

## ۵) اجرای دائمی با systemd

فایل `/etc/systemd/system/remap.service`:

```ini
[Unit]
Description=Remap Bank
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=remap
WorkingDirectory=/srv/remap
EnvironmentFile=/srv/remap/.env
ExecStart=/usr/bin/node .output/server/index.mjs
Restart=always
RestartSec=3
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
```

```sh
sudo useradd --system --home /srv/remap --shell /usr/sbin/nologin remap
sudo chown -R remap:remap /srv/remap
sudo systemctl daemon-reload
sudo systemctl enable --now remap
sudo systemctl status remap
journalctl -u remap -f        # لاگ‌ها
```

- مسیر `node` را با `which node` بررسی کنید و در صورت نیاز در `ExecStart` اصلاح کنید.
- `.env` باید متغیرهایی مثل `DATABASE_URL` و `PUBLIC_URL` و `STORAGE_DIR` را داشته باشد (بدون `export`). پوشهٔ `STORAGE_DIR` را بسازید و به کاربر `remap` بدهید: `mkdir -p /srv/remap/storage && chown remap:remap /srv/remap/storage`.
- بعد از هر بیلد جدید کافی است `sudo systemctl restart remap` بزنید.

---

## ۶) ریورس‌پروکسی و HTTPS

اپ روی `127.0.0.1:3000` گوش می‌دهد؛ یک ریورس‌پروکسی با HTTPS جلوی آن بگذارید تا کوکی ورود (`Secure`) و لینک‌های پرداخت/ایمیل درست کار کنند. هدر `X-Forwarded-Proto: https` مهم است.

### Caddy (ساده‌ترین؛ گواهی Let's Encrypt خودکار)

`/etc/caddy/Caddyfile`:

```caddy
example.ir, www.example.ir {
    reverse_proxy 127.0.0.1:3000
}
```

Caddy هدرهای `Host`، `X-Forwarded-Proto` و `X-Forwarded-For` را خودش درست می‌گذارد.

### Nginx

```nginx
server {
    listen 80;
    server_name example.ir www.example.ir;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name example.ir www.example.ir;

    ssl_certificate     /etc/letsencrypt/live/example.ir/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.ir/privkey.pem;

    # سقف حجم آپلود: تصویر محصول تا ۵ مگابایت و فایل محصول تا ۵۰ مگابایت
    client_max_body_size 60m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 120s;
    }
}
```

نکته‌ها:

- هدرهای امنیتی (`X-Content-Type-Options`، `X-Frame-Options`، `Referrer-Policy`، `Permissions-Policy`، `Cross-Origin-Opener-Policy` و در HTTPS، `Strict-Transport-Security`)، فشرده‌سازی brotli/gzip و کش دارایی‌های build را خود اپ ست می‌کند؛ نیازی به تنظیم تکراری در پروکسی نیست.
- `PUBLIC_URL` را دقیقاً همان دامنهٔ HTTPS بگذارید (`https://example.ir`).
- بازنویسی مسیر یا اسلش انتهایی را در پروکسی تغییر ندهید؛ مسیرها همان‌طور که هستند به اپ برسند.

---

## ۷) تنظیمات بعد از اولین اجرا

1. **ادمین اول:** اولین کسی که در سایت ثبت‌نام کند، خودکار نقش ادمین می‌گیرد. پس از آن پنل مدیریت در `/admin` است (سفارش‌ها، محصولات، کدهای تخفیف، کاربران، پیام‌ها، تنظیمات، و CMS).
2. **زرین‌پال (پرداخت واقعی):** در `/admin/settings` بخش پرداخت، سوییچ «حالت آزمایشی (Sandbox)» به‌صورت پیش‌فرض روشن است و پرداخت‌ها آزمایشی‌اند. برای فروش واقعی:
   - `ZARINPAL_MERCHANT_ID` را در محیط سرور ست کنید (حداقل ۳۰ کاراکتر) و سرور را ری‌استارت کنید؛
   - در تنظیمات ادمین سوییچ Sandbox را خاموش کنید.
   - آدرس برگشت درگاه خودکار `PUBLIC_URL + /payment/callback` است؛ نیازی به تنظیم جدا نیست.
3. **ایمیل بازیابی رمز:** یا متغیرهای `SMTP_*`/`MAIL_FROM` را در محیط بگذارید، یا در `/admin/settings` فرم SMTP را پر کنید (مقادیر پنل اولویت دارند). بدون آن، صفحهٔ ورود برای فراموشی رمز پیام «با پشتیبانی تماس بگیرید» می‌دهد؛ کاربران واردشده می‌توانند از صفحهٔ حساب، رمز را عوض کنند.
4. **محصولات و فایل‌ها:** اسکیمای پایه چند محصول نمونه دارد. از `/admin/products` محصولات واقعی را اضافه/ویرایش کنید (تصویر تا ۵ مگابایت، فایل محصول تا ۵۰ مگابایت).
5. **CMS و سئو:** `sitemap.xml` و `robots.txt` از `PUBLIC_URL` ساخته می‌شوند. `robots.txt` به‌صورت پیش‌فرض `/admin`، `/account` و `/preview` را می‌بندد و در بخش CMS → سئو می‌توانید مسیرهای بیشتری اضافه کنید. محتوای صفحه‌ها و بلاگ از `/admin/cms` منتشر می‌شود.
6. **محدودیت‌های ورود/فرم‌ها** در دیتابیس (`auth_throttle`) اعمال می‌شود: ۸ ورود ناموفق در ۱۵ دقیقه، ۵ ثبت‌نام در ساعت به ازای هر IP، ۳ ایمیل بازیابی در ساعت و ۵ پیام فرم تماس در ساعت.

---

## ۸) بکاپ و بازیابی

بکاپ دو بخش دارد: **دیتابیس** و **پوشهٔ `STORAGE_DIR`**.

```sh
# ۱) دیتابیس — خروجی فشردهٔ JSON؛ فایل با دسترسی 0600 نوشته می‌شود
DATABASE_URL="postgres://..." BACKUP_DIR=/srv/remap/backups bun scripts/backup-db.mjs

# ۲) فایل‌های آپلودی
tar -czf /srv/remap/backups/storage-$(date +%F).tar.gz -C /srv/remap storage
```

بازیابی دیتابیس (دیتابیس خالی پر می‌شود، ردیف‌های موجود حفظ می‌شوند و sequenceها اصلاح می‌شوند):

```sh
bun scripts/restore-db.mjs /srv/remap/backups/remapbank_<timestamp>.json.gz "$DATABASE_URL"
```

- بکاپ‌ها **رمزها (هش) و نشست‌ها و تنظیمات SMTP** را دارند؛ خصوصی نگه دارید و بیرون سرور (S3 یا دیسک دیگر) هم کپی بگذارید.
- برنامهٔ cron نمونه (هر شب ۳ بامداد، نگهداری پیش‌فرض ۷ روز):
  ```cron
  0 3 * * * cd /srv/remap && BACKUP_DIR=/srv/remap/backups bun scripts/backup-db.mjs >> /var/log/remap-backup.log 2>&1
  ```
  (بکاپ storage را هم می‌توانید در همین cron با `tar` اضافه کنید.)

---

## ۹) به‌روزرسانی نسخه

```sh
cd /srv/remap
git pull --ff-only
bun install --frozen-lockfile
DATABASE_URL="postgres://..." node scripts/apply-schema.mjs   # مهاجرت‌ها؛ تکرارش بی‌خطر است
NITRO_PRESET=node-server bun run build
sudo systemctl restart remap
curl -fsS http://127.0.0.1:3000/api/health
```

قبل از به‌روزرسانی، یک بکاپ بگیرید (`backup-db.mjs` + tar از storage).

---

## ۱۰) بررسی سلامت و تست‌ها

روی سرور (بعد از بیلد و اجرا) می‌توانید همان بررسی‌های CI را اجرا کنید:

```sh
bun run lint
bun run typecheck
bun run test           # تست‌های واحد + تست‌های دیتابیس CMS (اگر DATABASE_URL در دسترس باشد)
E2E_BASE=http://127.0.0.1:3000 node scripts/e2e-smoke.mjs   # ۱۷ بررسی HTTP روی سرور در حال اجرا
LH_BASE=http://127.0.0.1:3000 node scripts/lighthouse-audit.mjs  # نیاز به Chrome و lighthouse دارد
```

- `e2e-smoke.mjs` هدرهای امنیتی، رندر SSR همهٔ خانواده‌های صفحه، ۴۰۴، `robots.txt`، `sitemap.xml`، محافظت مسیرهای API، جلوگیری از traversal فایل‌ها و inline بودن CSS را بررسی می‌کند.
- همین بررسی‌ها به‌صورت خودکار در GitHub Actions (`.github/workflows/ci.yml`) روی هر پوش به `main` اجرا می‌شوند؛ نتیجه در job summary و کامنت همان کامیت است.
- آدرس `/api/health` برای مانیتورینگ مناسب است (کد ۲۰۰ وقتی دیتابیس در دسترس است).

---

## ۱۱) رفع اشکال

| نشانه | علت احتمالی | راه‌حل |
| --- | --- | --- |
| سایت باز نمی‌شود / ۵۰۲ از پروکسی | پروسهٔ Node بالا نیست یا روی پورت دیگری است | `systemctl status remap` و `journalctl -u remap -n 100`؛ مقدار `PORT` و `HOST` و آدرس `proxy_pass` را چک کنید |
| `/api/health` خطا می‌دهد یا `GET` ۵۰۰ می‌شود | `DATABASE_URL` غلط است یا اسکیما اعمال نشده | اتصال با `psql "$DATABASE_URL"` را تست کنید و `node scripts/apply-schema.mjs` را اجرا کنید |
| خطای «درگاه پرداخت پیکربندی نشده» | `ZARINPAL_MERCHANT_ID` خالی یا کوتاه است | متغیر را ست و سرور را ری‌استارت کنید |
| پرداخت‌ها آزمایشی‌اند | سوییچ Sandbox در تنظیمات ادمین روشن است | `/admin/settings` → حالت آزمایشی زرین‌پال را خاموش کنید |
| لینک پرداخت/ایمیل به دامنهٔ اشتباه یا `localhost` اشاره می‌کند | `PUBLIC_URL` ست نشده یا `X-Forwarded-Proto` به اپ نمی‌رسد | `PUBLIC_URL=https://example.ir` را ست کنید و هدرهای پروکسی را درست کنید |
| ایمیل بازیابی نمی‌آید | SMTP تنظیم نشده یا اشتباه است | تنظیمات SMTP در `/admin/settings` یا متغیرهای `SMTP_*`؛ لاگ سرور را ببینید |
| آپلود تصویر/فایل خطای ۴۱۳ می‌دهد | سقف حجم پروکسی | در Nginx مقدار `client_max_body_size 60m;` را ست کنید (سقف اپ: تصویر ۵، رسانه ۵، فایل محصول ۵۰ مگابایت) |
| فایل‌های آپلودی بعد از ری‌استارت/دیپلوی از بین رفته‌اند | `STORAGE_DIR` روی مسیر موقت یا داخل کانتینر بدون volume است | مسیر ماندگار (volume یا دیسک سرور) بدهید و از آن بکاپ بگیرید |
| کوکی ورود در HTTPS ست نمی‌شود | `PUBLIC_URL` با `https` نیست یا `X-Forwarded-Proto` نمی‌رسد | همان دو مورد بالا |
| تغییرات CSS/JS بعد از دیپلوی دیده نمی‌شود | پروسه ری‌استارت نشده یا کش CDN/مرورگر | `systemctl restart remap`؛ دارایی‌های build هش‌دار هستند و کش طولانی دارند |
| ثبت‌نام/ورود با پیام محدودیت رد می‌شود | محدودیت نرخ در جدول `auth_throttle` | چند دقیقه صبر کنید یا ردیف‌های مربوطه را در دیتابیس پاک کنید |

---

## ۱۲) پیوست: Dockerfile و docker-compose نمونه

اگر ترجیح می‌دهید اپ را در داکر اجرا کنید، این دو نمونه را در ریشهٔ مخزن بگذارید.

`Dockerfile`:

```dockerfile
FROM oven/bun:1 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN NITRO_PRESET=node-server bun run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0 STORAGE_DIR=/data/storage
COPY --from=build /app/.output ./.output
COPY --from=build /app/package.json ./package.json
EXPOSE 3000
VOLUME ["/data/storage"]
CMD ["node", ".output/server/index.mjs"]
```

ساخت و اجرا (اسکیما را یک بار روی دیتابیس اعمال کنید؛ مثلاً از روی خود سرور با `bun scripts/apply-schema.mjs`):

```sh
docker build -t remap-bank .
docker run -d --name remap-bank --restart unless-stopped \
  -p 127.0.0.1:3000:3000 \
  -v remap-storage:/data/storage \
  --env-file .env \
  remap-bank
```

`docker-compose` کامل (اپ + پستگرس) نمونه:

```yaml
services:
  db:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: remap
      POSTGRES_PASSWORD: change-me
      POSTGRES_DB: remapbank
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U remap -d remapbank"]
      interval: 5s
      timeout: 5s
      retries: 10

  app:
    build: .
    restart: unless-stopped
    depends_on:
      db:
        condition: service_healthy
    environment:
      DATABASE_URL: postgres://remap:change-me@db:5432/remapbank
      PUBLIC_URL: https://example.ir
      STORAGE_DIR: /data/storage
      ZARINPAL_MERCHANT_ID: ${ZARINPAL_MERCHANT_ID}
    ports:
      - "127.0.0.1:3000:3000"
    volumes:
      - storage:/data/storage

volumes:
  pgdata:
  storage:
```

نکته: در این حالت `DATABASE_URL` باید نام سرویس داکر (`db`) را داشته باشد، نه `127.0.0.1`؛ و اعمال اسکیما را یک بار با `docker compose run --rm app node -e "..."` یا از روی سرور با `bun scripts/apply-schema.mjs` انجام دهید (اسکریپت به پکیج `pg` نیاز دارد که در ریپوی روی سرور نصب است).
