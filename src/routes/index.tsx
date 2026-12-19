import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Download, FileCheck2, Headset, ShieldCheck, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductCard } from "@/components/site/ProductCard";
import { getCatalogMeta, listProducts } from "@/lib/catalog.functions";
import { toFa } from "@/lib/format";

// If the data server is briefly unreachable, show an empty home page instead of a blank error screen.
const emptyList = {
  items: [] as Awaited<ReturnType<typeof listProducts>>["items"],
  total: 0,
  page: 1,
  pageSize: 8,
};
const emptyMeta: Awaited<ReturnType<typeof getCatalogMeta>> = {
  categories: [],
  brands: [],
  groups: [],
};
const featuredQuery = queryOptions({
  queryKey: ["products", "featured"],
  queryFn: () => listProducts({ data: { featured: true, limit: 8 } }).catch(() => emptyList),
});
const newestQuery = queryOptions({
  queryKey: ["products", "newest"],
  queryFn: () => listProducts({ data: { sort: "newest", limit: 8 } }).catch(() => emptyList),
});
const metaQuery = queryOptions({
  queryKey: ["catalog-meta"],
  queryFn: () => getCatalogMeta().catch(() => emptyMeta),
});

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "بانک ریمپ — فروشگاه فایل ریمپ، داموس و دامپ ایسیو" },
      {
        name: "description",
        content:
          "دانلود فوری فایل‌های ریمپ تست‌شده، داموس/مپ‌پک و دامپ خام ایسیوهای بوش، زیمنس، والئو، ساژم و SSAT. پرداخت امن با زرین‌پال.",
      },
      { property: "og:title", content: "بانک ریمپ — مرجع فایل‌های تخصصی ایسیو" },
      {
        property: "og:description",
        content: "فایل ریمپ، داموس و دامپ خام ایسیو با دانلود فوری پس از پرداخت.",
      },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(featuredQuery),
      context.queryClient.ensureQueryData(newestQuery),
      context.queryClient.ensureQueryData(metaQuery),
    ]),
  errorComponent: ({ error }) => (
    <div role="alert" className="container-x py-20 text-center text-destructive">
      {error.message}
    </div>
  ),
  notFoundComponent: () => <div className="container-x py-20 text-center">چیزی پیدا نشد.</div>,
  component: HomePage,
});

const features = [
  {
    icon: Zap,
    title: "دانلود فوری",
    desc: "بلافاصله پس از پرداخت، لینک دانلود در حساب شما فعال می‌شود.",
  },
  {
    icon: FileCheck2,
    title: "فایل‌های تست‌شده",
    desc: "همهٔ فایل‌ها روی خودرو تست شده‌اند و چک‌سام آن‌ها ثبت می‌شود.",
  },
  {
    icon: ShieldCheck,
    title: "پرداخت امن",
    desc: "پرداخت از طریق درگاه زرین‌پال با کلیه کارت‌های شتاب.",
  },
  {
    icon: Headset,
    title: "پشتیبانی تخصصی",
    desc: "پاسخ‌گویی توسط تیم متخصص تعمیرات و ریمپ ایسیو.",
  },
];

function HomePage() {
  const { data: featured } = useSuspenseQuery(featuredQuery);
  const { data: newest } = useSuspenseQuery(newestQuery);
  const { data: meta } = useSuspenseQuery(metaQuery);

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/60">
        <div className="absolute inset-0 grid-bg" />
        <div className="container-x relative grid gap-10 py-16 md:py-24 lg:grid-cols-2 lg:items-center">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs text-primary">
              <span className="size-1.5 rounded-full bg-primary animate-pulse-soft" /> بیش از{" "}
              {toFa(meta.brands.length)} برند ایسیو
            </span>
            <h1 className="mt-5 text-4xl font-black leading-[1.2] md:text-6xl">
              فایل‌های تخصصی ایسیو، <span className="text-gradient">آماده دانلود</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-8 text-muted-foreground md:text-lg">
              فایل ریمپ، داموس/مپ‌پک و دامپ خام برای ایسیوهای رایج خودروهای ایرانی. تست‌شده، با
              پرداخت امن و دانلود فوری.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" asChild className="shadow-glow">
                <Link to="/shop" search={{}}>
                  مشاهده محصولات <ArrowLeft />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link to="/faq">راهنمای خرید</Link>
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {meta.categories.map((c, i) => (
              <Link
                key={c.id}
                to="/shop"
                search={{ category: c.slug }}
                className="card-tech group relative flex flex-col justify-between overflow-hidden p-5 transition hover:shadow-glow animate-fade-up"
                style={{ animationDelay: `${i * 90}ms` }}
              >
                <Download className="size-8 text-primary" strokeWidth={1.4} />
                <div className="mt-8">
                  <div className="font-bold">{c.name}</div>
                  <div className="mt-1 font-mono text-[11px] uppercase text-muted-foreground">
                    {c.subtitle}
                  </div>
                </div>
                <ArrowLeft className="absolute bottom-5 left-5 size-4 text-muted-foreground transition group-hover:-translate-x-1 group-hover:text-primary" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Brands */}
      <section className="container-x py-10">
        <div className="flex flex-wrap items-center justify-center gap-2">
          {meta.brands.map((b) => (
            <Link
              key={b.id}
              to="/shop"
              search={{ brand: b.slug }}
              className="rounded-full border bg-surface px-4 py-1.5 text-sm text-muted-foreground transition hover:border-primary/50 hover:text-foreground"
            >
              <span className="font-mono">{b.name_en}</span>{" "}
              <span className="opacity-70">{b.name}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured */}
      {featured.items.length > 0 && (
        <Section
          title="محصولات ویژه"
          desc="پرفروش‌ترین و پرکاربردترین فایل‌ها"
          link={{ label: "همه محصولات", search: {} }}
        >
          {featured.items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </Section>
      )}

      {/* Features */}
      <section className="container-x py-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div key={f.title} className="card-tech p-5">
              <f.icon className="size-7 text-primary" strokeWidth={1.6} />
              <h3 className="mt-4 font-bold">{f.title}</h3>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Newest */}
      <Section
        title="جدیدترین فایل‌ها"
        desc="آخرین فایل‌های اضافه‌شده به بانک"
        link={{ label: "مشاهده همه", search: { sort: "newest" as const } }}
      >
        {newest.items.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </Section>
    </div>
  );
}

function Section({
  title,
  desc,
  link,
  children,
}: {
  title: string;
  desc: string;
  link: { label: string; search: Record<string, unknown> };
  children: React.ReactNode;
}) {
  return (
    <section className="container-x py-12">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
        </div>
        <Button variant="ghost" asChild>
          <Link to="/shop" search={link.search}>
            {link.label} <ArrowLeft />
          </Link>
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
    </section>
  );
}
