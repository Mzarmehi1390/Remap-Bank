import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
  Check,
  Cpu,
  Download,
  FileArchive,
  Heart,
  ShieldCheck,
  ShoppingCart,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { ProductCard } from "@/components/site/ProductCard";
import { getCatalogMeta, getProductBySlug } from "@/lib/catalog.functions";
import { useCart } from "@/lib/cart-context";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { formatBytes, formatToman, toFa } from "@/lib/format";
import { cn } from "@/lib/utils";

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
    return data;
  },
  head: ({ loaderData }) => {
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
      scripts: [{ type: "application/ld+json", children: jsonLd }],
    };
  },
  errorComponent: ({ error }) => (
    <div role="alert" className="container-x py-20 text-center text-destructive">
      {error.message}
    </div>
  ),
  notFoundComponent: () => (
    <div className="container-x py-24 text-center">
      <h1 className="text-2xl font-bold">محصول پیدا نشد</h1>
      <p className="mt-2 text-muted-foreground">ممکن است این محصول حذف یا غیرفعال شده باشد.</p>
      <Button asChild className="mt-6">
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
  const { data: meta } = useQuery(metaQuery);
  const productId = data?.product.id;
  const purchasedQuery = useQuery({
    queryKey: ["purchased", productId, user?.id],
    queryFn: async () => {
      const { data: rows } = await supabase
        .from("order_items")
        .select("id, orders!inner(status, user_id)")
        .eq("product_id", productId!)
        .eq("orders.user_id", user!.id)
        .filter("orders.status", "eq", "paid")
        .limit(1);
      return (rows?.length ?? 0) > 0;
    },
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
    <div className="container-x py-8">
      <Breadcrumb className="mb-6">
        <BreadcrumbList>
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
            <BreadcrumbPage className="line-clamp-1">{p.title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
        <div className="card-tech relative aspect-[4/3] overflow-hidden">
          {p.image_url ? (
            <img src={p.image_url} alt={p.title} className="size-full object-cover" />
          ) : (
            <div className="grid size-full place-items-center grid-bg">
              <Cpu className="size-28 text-primary/50" strokeWidth={1} />
            </div>
          )}
          <div className="absolute top-4 right-4 flex gap-2">
            {p.category && <Badge variant="secondary">{p.category.name}</Badge>}
            {discount > 0 && (
              <Badge className="bg-destructive text-destructive-foreground">
                ٪{toFa(discount)} تخفیف
              </Badge>
            )}
          </div>
        </div>

        <div className="flex flex-col">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            {p.brand && (
              <Link
                to="/shop"
                search={{ brand: p.brand.slug }}
                className="font-mono uppercase hover:text-primary"
              >
                {p.brand.name_en ?? p.brand.name}
              </Link>
            )}
            {p.vehicle && (
              <>
                <span>•</span>
                <span>{p.vehicle}</span>
              </>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-extrabold leading-9 md:text-3xl">{p.title}</h1>
          {p.model && (
            <p className="mt-2 font-mono text-sm text-muted-foreground" dir="ltr">
              {p.model}
            </p>
          )}

          <dl className="mt-6 grid grid-cols-2 gap-3 text-sm">
            <Spec
              icon={FileArchive}
              label="حجم فایل"
              value={p.file_size ? formatBytes(p.file_size) : "پس از خرید"}
            />
            <Spec
              icon={Download}
              label="تعداد دانلود مجاز"
              value={`${toFa(p.download_limit)} بار`}
            />
            <Spec icon={Timer} label="مهلت دانلود" value={`${toFa(p.download_days)} روز`} />
            <Spec
              icon={ShieldCheck}
              label="وضعیت"
              value={
                outOfStock ? "ناموجود" : p.stock != null ? `${toFa(p.stock)} عدد موجود` : "موجود"
              }
            />
          </dl>

          <div className="card-tech mt-6 p-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                {discount > 0 && (
                  <div className="text-sm text-muted-foreground line-through num">
                    {formatToman(p.compare_at_price)}
                  </div>
                )}
                <div className="text-3xl font-black text-primary num">{formatToman(p.price)}</div>
              </div>
              <button
                onClick={() => toggleWishlist(p.id)}
                className={cn(
                  "grid size-11 place-items-center rounded-xl border transition hover:border-destructive/50",
                  wished && "text-destructive border-destructive/50",
                )}
                aria-label="علاقه‌مندی"
              >
                <Heart className={cn("size-5", wished && "fill-current")} />
              </button>
            </div>
            <div className="mt-4 flex gap-2">
              {purchased ? (
                <Button size="lg" className="flex-1" asChild>
                  <Link to="/account/orders">
                    <Check /> خریداری شده — دانلود فایل
                  </Link>
                </Button>
              ) : inCart ? (
                <Button size="lg" variant="secondary" className="flex-1" asChild>
                  <Link to="/cart">
                    <Check /> در سبد خرید — مشاهده سبد
                  </Link>
                </Button>
              ) : (
                <Button
                  size="lg"
                  className="flex-1 shadow-glow"
                  disabled={outOfStock}
                  onClick={() => add(p.id)}
                >
                  <ShoppingCart /> {outOfStock ? "ناموجود" : "افزودن به سبد خرید"}
                </Button>
              )}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              پرداخت امن با زرین‌پال • لینک دانلود بلافاصله پس از پرداخت در حساب کاربری شما
            </p>
          </div>

          {p.group_slugs.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-2">
              {p.group_slugs.map((g) => (
                <Link
                  key={g}
                  to="/shop"
                  search={{ group: g }}
                  className="rounded-full border px-3 py-1 text-xs text-muted-foreground hover:border-primary/50 hover:text-foreground"
                >
                  {groupLabels.get(g) ?? g}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {p.description && (
        <section className="card-tech mt-10 p-6">
          <h2 className="text-lg font-bold">توضیحات محصول</h2>
          <p className="mt-3 whitespace-pre-line leading-8 text-muted-foreground">
            {p.description}
          </p>
        </section>
      )}

      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 text-xl font-extrabold">محصولات مرتبط</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((r) => (
              <ProductCard key={r.id} product={r} />
            ))}
          </div>
        </section>
      )}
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
    <div className="flex items-center gap-3 rounded-xl border bg-surface/60 p-3">
      <Icon className="size-5 text-primary" />
      <div>
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="font-semibold num">{value}</dd>
      </div>
    </div>
  );
}
