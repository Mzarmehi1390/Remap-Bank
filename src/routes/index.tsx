import { createFileRoute, Link } from "@tanstack/react-router";
import { siteBaseUrlFromMatches } from "@/lib/seo";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowUpRight,
  Download,
  FileCheck2,
  Headset,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductCard } from "@/components/site/ProductCard";
import { getCatalogMeta, listProducts } from "@/lib/catalog.functions";
import { toFa } from "@/lib/format";
import { Hydrate } from "@tanstack/react-start";
import { idle } from "@tanstack/react-start/hydration";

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
  queryFn: () => listProducts({ data: { featured: true, limit: 2 } }).catch(() => emptyList),
});
const newestQuery = queryOptions({
  queryKey: ["products", "newest"],
  queryFn: () => listProducts({ data: { sort: "newest", limit: 2 } }).catch(() => emptyList),
});
const metaQuery = queryOptions({
  queryKey: ["catalog-meta"],
  queryFn: () => getCatalogMeta().catch(() => emptyMeta),
});

export const Route = createFileRoute("/")({
  head: ({ matches }) => ({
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
    links: [
      { rel: "canonical", href: `${siteBaseUrlFromMatches(matches)}/` },
      // The hero image is the LCP element on phones; preloading it in the head
      // starts the request as soon as the head is read, before the inlined
      // stylesheet has been scanned and the body has been parsed.
      {
        rel: "preload",
        as: "image",
        href: "/hero-ecu-400w.webp",
        imageSrcSet:
          "/hero-ecu-400w.webp 400w, /hero-ecu-800w.webp 800w, /hero-ecu-1248w.webp 1248w",
        imageSizes: "(max-width: 640px) 220px, (max-width: 1024px) 80vw, 40vw",
      },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(featuredQuery),
      context.queryClient.ensureQueryData(newestQuery),
      context.queryClient.ensureQueryData(metaQuery),
    ]),
  errorComponent: () => (
    <div role="alert" className="container-x py-20 text-center text-destructive">
      بارگذاری این بخش ناموفق بود. دوباره تلاش کنید.
    </div>
  ),
  notFoundComponent: () => <div className="container-x py-20 text-center">چیزی پیدا نشد.</div>,
  component: HomePage,
});

const features = [
  {
    num: "01",
    icon: Zap,
    title: "دانلود فوری",
    desc: "بلافاصله پس از پرداخت، لینک دانلود در حساب شما فعال می‌شود.",
  },
  {
    num: "02",
    icon: FileCheck2,
    title: "فایل‌های تست‌شده",
    desc: "همهٔ فایل‌ها روی خودرو تست شده‌اند و چک‌سام آن‌ها ثبت می‌شود.",
  },
  {
    num: "03",
    icon: ShieldCheck,
    title: "پرداخت امن",
    desc: "پرداخت از طریق درگاه زرین‌پال با کلیه کارت‌های شتاب.",
  },
  {
    num: "04",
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
      {/* ── Hero ─────────────────────────────────────────────── */}
      <Hydrate when={idle()}>
        <section className="relative overflow-hidden border-b-2 border-ink">
          <div className="container-x grid gap-10 py-10 lg:grid-cols-12 lg:gap-8 lg:py-16">
            <div className="flex flex-col justify-center lg:col-span-6 xl:col-span-7">
              <div className="eyebrow flex items-center gap-3">
                <span className="h-px w-10 bg-primary" />
                <span className="text-ink">INDEX 01</span>
                <span>/</span>
                <span dir="ltr">ECU FILE ARCHIVE</span>
              </div>
              <h1 className="mt-6 font-display text-[2.6rem] font-bold leading-[1.15] tracking-tight sm:text-6xl xl:text-7xl">
                فایل ایسیو،
                <br />
                <span className="relative inline-block text-primary">دقیق و تست‌شده.</span>
              </h1>
              <p className="mt-6 max-w-xl text-base leading-8 text-muted-foreground md:text-lg">
                فایل ریمپ، داموس/مپ‌پک و دامپ خام برای ایسیوهای رایج خودروهای ایرانی. تست‌شده، با
                پرداخت امن و دانلود فوری پس از خرید.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button size="lg" asChild className="rounded-none shadow-glow">
                  <Link to="/shop" search={{}}>
                    مشاهده محصولات <ArrowLeft />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild className="rounded-none border-ink">
                  <Link to="/faq">راهنمای خرید</Link>
                </Button>
              </div>

              {/* Live counters from the catalog */}
              <dl className="mt-10 grid max-w-lg grid-cols-3 border-t border-ink">
                <div className="border-s border-ink py-3 pl-4">
                  <dt className="eyebrow">برند ایسیو</dt>
                  <dd className="mt-1 font-display text-3xl font-bold num">
                    {toFa(meta.brands.length)}
                  </dd>
                </div>
                <div className="border-s border-ink px-4 py-3">
                  <dt className="eyebrow">دسته‌بندی</dt>
                  <dd className="mt-1 font-display text-3xl font-bold num">
                    {toFa(meta.categories.length)}
                  </dd>
                </div>
                <div className="px-4 py-3">
                  <dt className="eyebrow">خانواده خودرو</dt>
                  <dd className="mt-1 font-display text-3xl font-bold num">
                    {toFa(meta.groups.length)}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Visual panel */}
            <div className="relative lg:col-span-6 xl:col-span-5">
              <div className="relative border-2 border-ink bg-ink">
                <img
                  src="/hero-ecu-800w.webp"
                  srcSet="/hero-ecu-400w.webp 400w, /hero-ecu-800w.webp 800w, /hero-ecu-1248w.webp 1248w"
                  sizes="(max-width: 640px) 220px, (max-width: 1024px) 80vw, 40vw"
                  alt="برد الکترونیکی ایسیو خودرو"
                  width={1248}
                  height={832}
                  fetchPriority="high"
                  loading="eager"
                  decoding="async"
                  className="block aspect-[4/3] w-full object-cover"
                />
                {/* registration marks */}
                <span className="pointer-events-none absolute right-2 top-2 size-4 border-r-2 border-t-2 border-paper" />
                <span className="pointer-events-none absolute bottom-2 left-2 size-4 border-b-2 border-l-2 border-paper" />
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-ink/90 px-3 py-2 font-mono text-[10px] tracking-widest text-paper">
                  <span dir="ltr">FIG. 01 — ECU BOARD / BENCH VIEW</span>
                  <span className="hidden text-primary sm:inline" dir="ltr">
                    ● READY
                  </span>
                </div>
              </div>
              <div
                className="absolute -bottom-4 right-4 hidden -rotate-1 border border-ink bg-primary px-3 py-2 font-mono text-[10px] tracking-widest text-primary-foreground shadow-glow sm:block"
                dir="ltr"
              >
                RMP · DAMOS · DUMP
              </div>
            </div>
          </div>
        </section>
      </Hydrate>

      <Hydrate when={idle()}>
        <>
          {/* ── Category index (dark band) ───────────────────────── */}
          {meta.categories.length > 0 && (
            <section className="ink-panel border-b-2 border-ink">
              <div className="container-x flex items-center justify-between py-4">
                <span className="eyebrow text-paper/50">Categories / دسته‌بندی فایل‌ها</span>
                <Link
                  to="/shop"
                  search={{}}
                  className="font-mono text-[11px] tracking-wider text-paper/70 transition hover:text-primary"
                >
                  ALL FILES →
                </Link>
              </div>
              <div className="container-x grid border-t border-paper/15 sm:grid-cols-2 lg:grid-cols-4">
                {meta.categories.map((c, i) => (
                  <Link
                    key={c.id}
                    to="/shop"
                    search={{ category: c.slug }}
                    className="group relative flex flex-col justify-between gap-8 border-paper/15 p-5 transition-colors hover:bg-primary sm:border-s sm:first:border-s-0 max-sm:border-t max-sm:first:border-t-0"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] text-paper/50 group-hover:text-primary-foreground/80">
                        {toFa(String(i + 1).padStart(2, "0"))}
                      </span>
                      <ArrowUpRight className="size-5 text-paper/40 transition group-hover:text-primary-foreground" />
                    </div>
                    <div>
                      <div className="font-display text-xl font-bold">{c.name}</div>
                      <div
                        className="mt-1 font-mono text-[10px] uppercase tracking-wider text-paper/50 group-hover:text-primary-foreground/80"
                        dir="ltr"
                      >
                        {c.subtitle || "ECU FILES"}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* ── Brands ───────────────────────────────────────────── */}
          {meta.brands.length > 0 && (
            <section className="border-b border-border bg-card">
              <div className="container-x flex flex-col gap-3 py-5 sm:flex-row sm:items-center">
                <span className="eyebrow shrink-0 text-ink">Brands / برندها</span>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 sm:border-s sm:border-border sm:ps-5">
                  {meta.brands.map((b) => (
                    <Link
                      key={b.id}
                      to="/shop"
                      search={{ brand: b.slug }}
                      className="group flex items-baseline gap-1.5 text-sm text-muted-foreground transition hover:text-primary"
                    >
                      <span
                        className="font-mono font-semibold text-ink transition group-hover:text-primary"
                        dir="ltr"
                      >
                        {b.name_en}
                      </span>
                      <span className="text-xs">{b.name}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* ── Featured ─────────────────────────────────────────── */}
          {featured.items.length > 0 && (
            <Section
              index="02"
              title="محصولات ویژه"
              desc="پرفروش‌ترین و پرکاربردترین فایل‌ها"
              link={{ label: "همه محصولات", search: {} }}
            >
              {featured.items.map((p, i) => (
                <ProductCard key={p.id} product={p} index={i} />
              ))}
            </Section>
          )}

          {/* ── Service ledger ───────────────────────────────────── */}
          <section className="border-y-2 border-ink bg-card">
            <div className="container-x py-12">
              <div className="grid gap-10 lg:grid-cols-12">
                <div className="lg:col-span-4">
                  <div className="eyebrow flex items-center gap-3">
                    <span className="h-px w-10 bg-primary" />
                    SERVICE PROTOCOL
                  </div>
                  <h2 className="mt-4 font-display text-3xl font-bold leading-tight">
                    روش کار ما،
                    <br />
                    ساده و شفاف.
                  </h2>
                  <p className="mt-4 max-w-sm text-sm leading-7 text-muted-foreground">
                    هر فایل پیش از انتشار بررسی می‌شود. خرید کنید، بلافاصله دانلود کنید و در صورت
                    نیاز، از پشتیبانی تخصصی کمک بگیرید.
                  </p>
                </div>
                <div className="grid sm:grid-cols-2 lg:col-span-8">
                  {features.map((f, i) => (
                    <div
                      key={f.title}
                      className={
                        "group relative border-t border-ink p-5 transition-colors hover:bg-background " +
                        (i % 2 === 0 ? "sm:border-s sm:border-s-ink" : "")
                      }
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold text-primary">
                          {f.num}
                        </span>
                        <f.icon
                          className="size-5 text-ink/70 transition group-hover:text-primary"
                          strokeWidth={1.6}
                        />
                      </div>
                      <h3 className="mt-6 font-display text-lg font-bold">{f.title}</h3>
                      <p className="mt-2 text-sm leading-7 text-muted-foreground">{f.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* ── Newest ───────────────────────────────────────────── */}
          <Section
            index="03"
            title="جدیدترین فایل‌ها"
            desc="آخرین فایل‌های اضافه‌شده به بانک"
            link={{ label: "مشاهده همه", search: { sort: "newest" as const } }}
          >
            {newest.items.map((p, i) => (
              <ProductCard key={p.id} product={p} index={i} />
            ))}
          </Section>

          {/* ── Closing band ─────────────────────────────────────── */}
          <section className="border-t-2 border-ink bg-primary text-primary-foreground">
            <div className="container-x flex flex-col items-start justify-between gap-6 py-10 md:flex-row md:items-center">
              <div>
                <div className="font-mono text-[10px] tracking-[0.24em] opacity-90" dir="ltr">
                  NEXT STEP / FIND YOUR ECU
                </div>
                <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
                  فایل مناسب ایسیو خودروی خود را پیدا کنید.
                </h2>
              </div>
              <Button
                size="lg"
                variant="secondary"
                asChild
                className="rounded-none shadow-[5px_5px_0_0_var(--paper)]"
              >
                <Link to="/shop" search={{}}>
                  ورود به فروشگاه <ArrowLeft />
                </Link>
              </Button>
            </div>
          </section>
        </>
      </Hydrate>
    </div>
  );
}

function Section({
  index,
  title,
  desc,
  link,
  children,
}: {
  index: string;
  title: string;
  desc: string;
  link: { label: string; search: Record<string, unknown> };
  children: React.ReactNode;
}) {
  return (
    <section className="container-x py-14">
      <div className="mb-8 flex flex-col gap-4 border-b border-ink pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-4">
          <span className="font-mono text-xs font-semibold text-primary">{index}</span>
          <div>
            <h2 className="font-display text-2xl font-bold sm:text-3xl">{title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
          </div>
        </div>
        <Button variant="ghost" asChild className="self-start rounded-none sm:self-auto">
          <Link to="/shop" search={link.search}>
            {link.label} <ArrowLeft />
          </Link>
        </Button>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
    </section>
  );
}
