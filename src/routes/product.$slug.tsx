import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { siteBaseUrlFromMatches } from "@/lib/seo";
import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
  Check,
  Download,
  FileArchive,
  Heart,
  ShieldCheck,
  ShoppingCart,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { ProductCard } from "@/components/site/ProductCard";
import { EcuSchematic } from "@/components/site/EcuSchematic";
import { getCatalogMeta, getProductBySlug } from "@/lib/catalog.functions";
import { useCart } from "@/lib/cart-context";
import { useAuth } from "@/lib/auth-context";
import { apiIsPurchased } from "@/lib/api";
import { formatBytes, formatToman, toFa } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Hydrate } from "@tanstack/react-start";
import { idle } from "@tanstack/react-start/hydration";

const productQuery = (slug: string) =>
  queryOptions({
    queryKey: ["product", slug],
    queryFn: () => getProductBySlug({ data: { slug } }),
  });
const metaQuery = queryOptions({
  queryKey: ["catalog-meta"],
  queryFn: () => getCatalogMeta(),
  staleTime: 5 * 60_000,
});

export const Route = createFileRoute("/product/$slug")({
  loader: async ({ context, params }) => {
    const data = await context.queryClient.ensureQueryData(productQuery(params.slug));
    if (!data) throw notFound();
    await context.queryClient.ensureQueryData(metaQuery);
    return data;
  },
  head: ({ loaderData, matches }) => {
    if (!loaderData)
      return {
        meta: [{ title: "محصول یافت نشد — بانک ریمپ" }, { name: "robots", content: "noindex" }],
      };
    const p = loaderData.product;
    const desc = `${p.title} — ${p.brand?.name ?? ""} ${p.vehicle ?? ""}. دانلود فوری پس از پرداخت.`;
    const jsonLd = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Product",
      name: p.title,
      description: p.description || desc,
      sku: p.slug,
      brand: p.brand ? { "@type": "Brand", name: p.brand.name } : undefined,
      category: p.category?.name,
      ...(p.image_url ? { image: p.image_url } : {}),
      offers: {
        "@type": "Offer",
        priceCurrency: "IRR",
        price: p.price,
        availability:
          p.stock != null && p.stock <= 0
            ? "https://schema.org/OutOfStock"
            : "https://schema.org/InStock",
      },
    }).replace(/</g, "\\u003c");
    return {
      meta: [
        { title: `${p.title} — بانک ریمپ` },
        { name: "description", content: desc },
        { property: "og:title", content: p.title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "product" },
        ...(p.image_url
          ? [
              { property: "og:image", content: p.image_url },
              { name: "twitter:image", content: p.image_url },
            ]
          : []),
      ],
      links: [{ rel: "canonical", href: `${siteBaseUrlFromMatches(matches)}/product/${p.slug}` }],
      scripts: [{ type: "application/ld+json", children: jsonLd }],
    };
  },
  errorComponent: () => (
    <div role="alert" className="container-x py-20 text-center text-destructive">
      بارگذاری این بخش ناموفق بود. دوباره تلاش کنید.
    </div>
  ),
  notFoundComponent: () => (
    <div className="container-x py-24 text-center">
      <p className="eyebrow text-primary">404 / NOT FOUND</p>
      <h1 className="mt-2 font-display text-2xl font-bold">محصول پیدا نشد</h1>
      <p className="mt-2 text-muted-foreground">ممکن است این محصول حذف یا غیرفعال شده باشد.</p>
      <Button asChild className="mt-6 rounded-none">
        <Link to="/shop" search={{}}>
          بازگشت به فروشگاه
        </Link>
      </Button>
    </div>
  ),
  component: ProductPage,
});

function ProductPage() {
  const { slug } = Route.useParams();
  const { data } = useSuspenseQuery(productQuery(slug));
  const { add, has, wishlist, toggleWishlist } = useCart();
  const { user } = useAuth();
  const { data: meta } = useSuspenseQuery(metaQuery);
  const productId = data?.product.id;
  const purchasedQuery = useQuery({
    queryKey: ["purchased", productId, user?.id],
    queryFn: () => apiIsPurchased(productId!),
    enabled: !!user && !!productId,
    staleTime: 60_000,
  });
  if (!data) return null;
  const { product: p, related } = data;
  const inCart = has(p.id);
  const wished = wishlist.has(p.id);
  const purchased = purchasedQuery.data === true;
  const groupLabels = new Map((meta?.groups ?? []).map((g) => [g.slug, g.label]));
  const outOfStock = p.stock != null && p.stock <= 0;
  const discount =
    p.compare_at_price && p.compare_at_price > p.price
      ? Math.round(100 - (p.price / p.compare_at_price) * 100)
      : 0;

  return (
    <div className="container-x py-6">
      <Breadcrumb className="mb-6">
        <BreadcrumbList className="font-mono text-[11px] tracking-wide">
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link to="/">خانه</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link to="/shop" search={{}}>
                فروشگاه
              </Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          {p.category && (
            <>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link to="/shop" search={{ category: p.category.slug }}>
                    {p.category.name}
                  </Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
            </>
          )}
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="line-clamp-1 max-w-56">{p.title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Visual sheet */}
        <div className="min-w-0 lg:col-span-7">
          <div className="relative aspect-[4/3] overflow-hidden border-2 border-ink bg-surface">
            {p.image_url ? (
              <img
                src={p.image_url}
                alt={p.title}
                width={800}
                height={600}
                loading="eager"
                fetchPriority="high"
                decoding="async"
                className="size-full object-cover"
              />
            ) : (
              <div className="grid-bg grid size-full place-items-center p-10 text-ink/80">
                <EcuSchematic className="max-w-xl" />
              </div>
            )}
            <span className="absolute right-0 top-0 bg-ink px-3 py-1.5 font-mono text-[10px] tracking-widest text-paper">
              {p.category?.name ?? "ECU FILE"} / DATASHEET
            </span>
            {discount > 0 && (
              <span className="absolute bottom-0 left-0 bg-primary px-3 py-1.5 font-mono text-xs font-semibold text-primary-foreground">
                ٪{toFa(discount)} تخفیف
              </span>
            )}
            <span className="pointer-events-none absolute right-2 bottom-2 size-3 border-b-2 border-r-2 border-ink/50" />
          </div>

          {/* Identity strip under visual */}
          <div className="grid grid-cols-2 border-x border-b border-border bg-card sm:grid-cols-4">
            <Spec
              icon={FileArchive}
              label="حجم فایل"
              value={p.file_size ? formatBytes(p.file_size) : "پس از خرید"}
            />
            <Spec icon={Download} label="دانلود مجاز" value={`${toFa(p.download_limit)} بار`} />
            <Spec icon={Timer} label="مهلت دانلود" value={`${toFa(p.download_days)} روز`} />
            <Spec
              icon={ShieldCheck}
              label="وضعیت"
              value={
                outOfStock ? "ناموجود" : p.stock != null ? `${toFa(p.stock)} عدد موجود` : "موجود"
              }
            />
          </div>
        </div>

        {/* Detail column */}
        <div className="flex min-w-0 flex-col lg:col-span-5">
          <div className="eyebrow flex flex-wrap items-center gap-2">
            {p.brand && (
              <Link
                to="/shop"
                search={{ brand: p.brand.slug }}
                className="text-ink underline decoration-primary decoration-2 underline-offset-4 hover:text-primary"
              >
                {p.brand.name_en ?? p.brand.name}
              </Link>
            )}
            {p.vehicle && (
              <>
                <span className="text-primary">/</span>
                <span>{p.vehicle}</span>
              </>
            )}
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold leading-tight break-words [overflow-wrap:anywhere] md:text-4xl">
            {p.title}
          </h1>
          {p.model && (
            <div className="mt-4 inline-flex w-fit max-w-full items-center gap-2 border border-ink bg-background px-3 py-1.5">
              <span className="shrink-0 font-mono text-[10px] tracking-widest text-muted-foreground">
                MODEL
              </span>
              <span
                className="min-w-0 font-mono text-sm font-semibold [overflow-wrap:anywhere]"
                dir="ltr"
              >
                {p.model}
              </span>
            </div>
          )}

          {p.group_slugs.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-1.5">
              {p.group_slugs.map((g) => (
                <Link
                  key={g}
                  to="/shop"
                  search={{ group: g }}
                  className="border border-border bg-card px-2.5 py-1 text-xs text-muted-foreground transition hover:border-primary hover:text-primary"
                >
                  {groupLabels.get(g) ?? g}
                </Link>
              ))}
            </div>
          )}

          {/* Purchase block */}
          <div className="ink-panel mt-7 border-2 border-ink p-5 shadow-glow">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="font-mono text-[10px] tracking-widest text-paper/50">
                  PRICE / قیمت نهایی
                </div>
                <div className="mt-1 flex flex-wrap items-baseline gap-3">
                  {discount > 0 && (
                    <span className="font-mono text-sm text-paper/50 line-through num">
                      {formatToman(p.compare_at_price)}
                    </span>
                  )}
                  <span className="font-display text-3xl font-bold text-paper num">
                    {formatToman(p.price)}
                  </span>
                </div>
              </div>
              <button
                onClick={() => toggleWishlist(p.id)}
                className={cn(
                  "grid size-11 place-items-center border border-paper/30 transition hover:border-primary",
                  wished && "border-primary bg-primary text-primary-foreground",
                )}
                aria-label="علاقه‌مندی"
              >
                <Heart className={cn("size-5", wished && "fill-current")} />
              </button>
            </div>
            <div className="mt-5 flex gap-2">
              {purchased ? (
                <Button
                  size="lg"
                  className="flex-1 rounded-none bg-primary shadow-none hover:bg-primary/90"
                  asChild
                >
                  <Link to="/account/orders">
                    <Check /> خریداری شده — دانلود فایل
                  </Link>
                </Button>
              ) : inCart ? (
                <Button
                  size="lg"
                  variant="secondary"
                  className="flex-1 rounded-none bg-paper text-ink hover:bg-paper/90"
                  asChild
                >
                  <Link to="/cart">
                    <Check /> در سبد خرید — مشاهده سبد
                  </Link>
                </Button>
              ) : (
                <Button
                  size="lg"
                  className="flex-1 rounded-none"
                  disabled={outOfStock}
                  onClick={() => add(p.id)}
                >
                  <ShoppingCart /> {outOfStock ? "ناموجود" : "افزودن به سبد خرید"}
                </Button>
              )}
            </div>
            <p className="mt-3 flex items-center gap-1.5 font-mono text-[10px] tracking-wide text-paper/60">
              <ShieldCheck className="size-3.5 text-primary" />
              پرداخت امن زرین‌پال · لینک دانلود بلافاصله پس از پرداخت
            </p>
          </div>
        </div>
      </div>

      <Hydrate when={idle()}>
        <>
          {p.description && (
            <section className="mt-12 border-t-2 border-ink pt-6">
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="lg:col-span-3">
                  <div className="eyebrow text-ink">Notes / توضیحات محصول</div>
                  <h2 className="mt-2 font-display text-2xl font-bold">درباره این فایل</h2>
                </div>
                <p className="whitespace-pre-line text-[15px] leading-8 text-muted-foreground lg:col-span-9">
                  {p.description}
                </p>
              </div>
            </section>
          )}

          {related.length > 0 && (
            <section className="mt-14">
              <div className="mb-6 flex items-end justify-between border-b border-ink pb-4">
                <div>
                  <div className="eyebrow flex items-center gap-3">
                    <span className="h-px w-8 bg-primary" />
                    RELATED FILES
                  </div>
                  <h2 className="mt-2 font-display text-2xl font-bold">فایل‌های مرتبط</h2>
                </div>
                <Link
                  to="/shop"
                  search={p.brand ? { brand: p.brand.slug } : {}}
                  className="font-mono text-[11px] tracking-wider text-muted-foreground hover:text-primary"
                >
                  VIEW BRAND →
                </Link>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {related.map((r, i) => (
                  <ProductCard key={r.id} product={r} index={i} />
                ))}
              </div>
            </section>
          )}
        </>
      </Hydrate>
    </div>
  );
}

function Spec({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Download;
  label: string;
  value: string;
}) {
  return (
    <dl className="flex items-center gap-3 border-s border-border p-4 first:border-s-0 max-sm:[&:nth-child(3)]:border-s-0 max-sm:[&:nth-child(n+3)]:border-t max-sm:[&:nth-child(n+3)]:border-border">
      <Icon className="size-5 shrink-0 text-primary" strokeWidth={1.6} />
      <div className="min-w-0">
        <dt className="eyebrow">{label}</dt>
        <dd className="mt-0.5 truncate text-sm font-semibold num">{value}</dd>
      </div>
    </dl>
  );
}
