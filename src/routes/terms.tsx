import { createFileRoute } from "@tanstack/react-router";
import { siteBaseUrlFromMatches } from "@/lib/seo";
import { toFa } from "@/lib/format";

export const Route = createFileRoute("/terms")({
  head: ({ matches }) => ({
    meta: [
      { title: "قوانین و مقررات | بانک ریمپ" },
      {
        name: "description",
        content: "قوانین خرید، دانلود و استفاده از فایل‌های دیجیتال بانک ریمپ.",
      },
      { property: "og:title", content: "قوانین و مقررات | بانک ریمپ" },
      { property: "og:description", content: "شرایط خرید و دانلود فایل‌ها." },
    ],
    links: [{ rel: "canonical", href: `${siteBaseUrlFromMatches(matches)}/terms` }],
  }),
  component: TermsPage,
});

const rules = [
  "تمام محصولات فروشگاه فایل دیجیتال هستند و ارسال فیزیکی ندارند.",
  "پس از پرداخت موفق، لینک دانلود در بخش «سفارش‌های من» فعال می‌شود.",
  "هر فایل تعداد دفعات و مهلت دانلود محدودی دارد که در صفحهٔ محصول ذکر شده است.",
  "مسئولیت نصب و استفادهٔ فنی از فایل‌ها بر عهدهٔ خریدار است؛ پیش از نصب از فایل اصلی ایسیو نسخهٔ پشتیبان تهیه کنید.",
  "به دلیل ماهیت دیجیتال، پس از دانلود امکان مرجوع کردن وجود ندارد مگر آنکه فایل معیوب باشد.",
  "انتشار یا فروش مجدد فایل‌ها بدون اجازه ممنوع است.",
];

function TermsPage() {
  return (
    <div className="container-x py-8 sm:py-10">
      <div className="mb-8 border-b-2 border-ink pb-5">
        <div className="eyebrow flex items-center gap-3">
          <span className="h-px w-8 bg-primary" /> TERMS OF SERVICE
        </div>
        <h1 className="mt-3 font-display text-4xl font-bold sm:text-5xl">قوانین و مقررات</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          شرایط خرید، دانلود و استفاده از فایل‌های دیجیتال بانک ریمپ.
        </p>
      </div>
      <ol className="max-w-3xl border-t border-ink">
        {rules.map((r, i) => (
          <li key={r} className="flex gap-5 border-b border-ink/20 py-5">
            <span className="font-mono text-sm font-semibold text-primary">
              {toFa(String(i + 1).padStart(2, "0"))}
            </span>
            <span className="leading-8">{r}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
