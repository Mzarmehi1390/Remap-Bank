# E-Commerce Engine

پروژه فعلی را به‌عنوان یک فروشگاه Full-Stack واقعی بررسی کن. ابتدا تمام کدهای موجود، صفحات، کامپوننت‌ها، APIها و ساختار پروژه را Audit کن. سپس تمام قابلیت‌هایی که برای یک فروشگاه Production-Ready لازم است را شناسایی و پیاده‌سازی کن. هیچ قابلیت یا دکمه‌ای نباید Mock، Fake یا صرفاً نمایشی باشد. تمام قابلیت‌ها باید به Backend و Database واقعی متصل باشند. Authentication، کاربران، محصولات، دسته‌بندی‌ها، جستجو، فیلتر، سبد خرید، Wishlist، Checkout، سفارش‌ها، پرداخت، موجودی، تخفیف‌ها، پنل مدیریت، مدیریت کاربران، مدیریت سفارش‌ها، مدیریت محصولات، امنیت، Validation، Error Handling، Loading States و Responsive بودن را کامل پیاده‌سازی کن. در پایان کل پروژه را تست کن، خطاها را برطرف کن و فقط زمانی پروژه را نهایی اعلام کن که قابلیت‌های اصلی واقعاً قابل استفاده باشند و پروژه برای Deployment آماده باشد.

## Self-hosting (independent of Lovable)

The app reads all backend settings from environment variables (see `.env.example`).
To run on your own infrastructure:

1. Create a Supabase project and apply the SQL in `drizzle/migrations/` (0000 then 0001).
2. Create storage buckets `product-images` and `product-files`.
3. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and the `VITE_*` equivalents to your project.
4. Set `ZARINPAL_MERCHANT_ID` for real payments.
5. (Optional) Set `DATABASE_URL` for `drizzle-kit` and `CRON_SECRET` for cron auth.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
