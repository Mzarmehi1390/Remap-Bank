import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  FileText,
  Image as ImageIcon,
  Menu as MenuIcon,
  Newspaper,
  ShieldCheck,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { apiCmsOverview } from "@/lib/cms-api";
import { toFa } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/cms/")({
  component: CmsOverview,
});

const links = [
  {
    to: "/admin/cms/pages",
    label: "صفحه‌ها",
    desc: "ساخت، ویرایش، انتشار و زمان‌بندی صفحه‌های سایت",
    icon: FileText,
  },
  {
    to: "/admin/cms/posts",
    label: "بلاگ",
    desc: "نوشته‌ها، دسته‌بندی، برچسب و تصویر شاخص",
    icon: Newspaper,
  },
  {
    to: "/admin/cms/media",
    label: "کتابخانه رسانه",
    desc: "بارگذاری، جستجو، جایگزینی و حذف فایل‌ها",
    icon: ImageIcon,
  },
  {
    to: "/admin/cms/menus",
    label: "منوها",
    desc: "منوی سربرگ و پابرگ با جایگزینی خودکار منوی ثابت",
    icon: MenuIcon,
  },
  {
    to: "/admin/cms/seo",
    label: "سئو",
    desc: "نقشه سایت، robots.txt، داده ساختاریافته و Open Graph",
    icon: ShieldCheck,
  },
] as const;

function CmsOverview() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["cms-overview"],
    queryFn: apiCmsOverview,
  });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-ink pb-4">
        <div>
          <div className="eyebrow flex items-center gap-3">
            <span className="h-px w-8 bg-primary" /> CMS / CONTENT STUDIO
          </div>
          <h1 className="mt-1.5 font-display text-3xl font-bold">مدیریت محتوا</h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
            سیستم مدیریت محتوای داخلی بانک ریمپ. همه تغییرات روی پایگاه‌داده PostgreSQL خودمان ذخیره
            می‌شود و پیش از انتشار از خط اعتبارسنجی سئو، سرعت، دسترس‌پذیری و یکپارچگی محتوا عبور
            می‌کند.
          </p>
        </div>
        <span className="font-mono text-[10px] tracking-widest text-muted-foreground" dir="ltr">
          BUILT-IN CMS / POSTGRES
        </span>
      </div>

      {error ? (
        <p className="text-destructive">بارگذاری اطلاعات ناموفق بود.</p>
      ) : isLoading || !data ? (
        <Skeleton className="h-40 rounded-none" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["صفحه‌ها", data.pages, `${toFa(data.livePages)} منتشرشده`],
            ["نوشته‌ها", data.posts, `${toFa(data.livePosts)} منتشرشده`],
            ["فایل‌های رسانه", data.media, "در کتابخانه"],
            ["منوها", data.menus, "سربرگ / پابرگ"],
          ].map(([label, value, hint], i) => (
            <div key={String(label)} className="card-tech p-4">
              <div className="flex items-center justify-between">
                <span className="eyebrow">{label}</span>
                <span className="font-mono text-[10px] text-muted-foreground/60">
                  {String(i + 1).padStart(2, "0")}
                </span>
              </div>
              <div className="mt-2 font-display text-2xl font-bold num">{toFa(Number(value))}</div>
              <div className="mt-1 text-xs text-muted-foreground">{hint}</div>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((l) => (
          <Link
            key={l.to}
            to={l.to}
            className="card-tech group flex items-start gap-3 p-4 transition hover:border-primary"
          >
            <span className="grid size-9 shrink-0 place-items-center border border-ink/20 bg-background text-primary">
              <l.icon className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-base font-bold group-hover:text-primary">
                {l.label}
              </span>
              <span className="mt-1 block text-xs leading-6 text-muted-foreground">{l.desc}</span>
            </span>
          </Link>
        ))}
      </div>

      <div className="ink-panel p-5">
        <div className="eyebrow text-paper/55">Guardrails / محدودیت‌های عمدی</div>
        <ul className="mt-3 grid gap-2 text-sm leading-7 text-paper/80 sm:grid-cols-2">
          <li>
            • قالب‌ها فقط از فهرست تأییدشده انتخاب می‌شوند؛ ساختار قالب و طراحی سایت قابل تغییر
            نیست.
          </li>
          <li>• CSS سراسری، فونت و متغیرهای ظاهری از CMS قابل ویرایش نیستند.</li>
          <li>• HTML خام، اسکریپت، استایل دلخواه و iframe در محتوا مجاز نیست.</li>
          <li>• انتشار بدون عبور از بررسی‌های سئو، سرعت و دسترس‌پذیری مسدود است.</li>
          <li>• حذف محتوای دارای ارجاع فقط با گزارش استفاده و تأیید صریح انجام می‌شود.</li>
          <li>• اگر انتشار ناموفق باشد، نسخه منتشرشده قبلی روی سایت باقی می‌ماند.</li>
        </ul>
      </div>
    </div>
  );
}
