import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "قوانین و مقررات | بانک ریمپ" },
      {
        name: "description",
        content: "قوانین خرید، دانلود و استفاده از فایل‌های دیجیتال بانک ریمپ.",
      },
      { property: "og:title", content: "قوانین و مقررات | بانک ریمپ" },
      { property: "og:description", content: "شرایط خرید و دانلود فایل‌ها." },
    ],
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
    <div className="container-x max-w-3xl py-12">
      <h1 className="text-3xl font-bold">قوانین و مقررات</h1>
      <ol className="mt-8 list-decimal space-y-3 pr-5 leading-8">
        {rules.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ol>
    </div>
  );
}
