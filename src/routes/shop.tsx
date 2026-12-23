import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { siteBaseUrlFromMatches } from "@/lib/seo";
import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Filter, SearchX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ProductCard, ProductCardSkeleton } from "@/components/site/ProductCard";
import { getCatalogMeta, listProducts, type ListFilters } from "@/lib/catalog.functions";
import { toFa } from "@/lib/format";
import { Hydrate } from "@tanstack/react-start";
import { idle } from "@tanstack/react-start/hydration";
import { cn } from "@/lib/utils";

const SHOP_SORTS = ["newest", "price_asc", "price_desc", "popular"] as const;
type ShopSort = (typeof SHOP_SORTS)[number];

type ShopSearch = {
  q?: string | undefined;
  category?: string | undefined;
  brand?: string | undefined;
  group?: string | undefined;
  sort?: ShopSort | undefined;
  page?: number | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
};

// Hand-written instead of a zod schema: this route config ships in the initial
// client chunk on every page, and a schema here pulled zod into that chunk.
function textParam(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  return typeof value === "number" ? String(value) : undefined;
}
function intParam(value: unknown, min: number): number | undefined {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isInteger(n) && n >= min ? n : undefined;
}
function validateShopSearch(input: Record<string, unknown>): ShopSearch {
  const sort = input["sort"];
  return {
    q: textParam(input["q"]),
    category: textParam(input["category"]),
    brand: textParam(input["brand"]),
    group: textParam(input["group"]),
    sort: SHOP_SORTS.includes(sort as ShopSort) ? (sort as ShopSort) : undefined,
    page: intParam(input["page"], 1),
    minPrice: intParam(input["minPrice"], 0),
    maxPrice: intParam(input["maxPrice"], 0),
  };
}

const metaQuery = queryOptions({ queryKey: ["catalog-meta"], queryFn: () => getCatalogMeta() });
const productsQuery = (f: ListFilters) =>
  queryOptions({
    queryKey: ["products", "list", f],
    queryFn: () => listProducts({ data: f }),
    placeholderData: (prev) => prev,
  });

export const Route = createFileRoute("/shop")({
  validateSearch: validateShopSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(metaQuery),
      context.queryClient.ensureQueryData(productsQuery(deps)),
    ]),
  head: ({ match, matches }) => {
    const s = match.search as ShopSearch;
    const title = s.q ? `جستجوی «${s.q}» — بانک ریمپ` : "فروشگاه فایل‌های ایسیو — بانک ریمپ";
    return {
      meta: [
        { title },
        {
          name: "description",
          content:
            "جستجو و فیلتر فایل‌های ریمپ، داموس و دامپ خام بر اساس برند ایسیو، خودرو و قیمت.",
        },
        { property: "og:title", content: title },
        { property: "og:description", content: "همه فایل‌های تخصصی ایسیو در یک‌جا." },
      ],
      links: [{ rel: "canonical", href: `${siteBaseUrlFromMatches(matches)}/shop` }],
    };
  },
  errorComponent: () => (
    <div role="alert" className="container-x py-20 text-center text-destructive">
      بارگذاری این بخش ناموفق بود. دوباره تلاش کنید.
    </div>
  ),
  notFoundComponent: () => <div className="container-x py-20 text-center">چیزی پیدا نشد.</div>,
  pendingComponent: () => (
    <div className="container-x grid gap-5 py-10 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  ),
  component: ShopPage,
});

function ShopPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/shop" });
  const { data: meta } = useSuspenseQuery(metaQuery);
  const [, loaderProducts] = Route.useLoaderData();
  const productsResult = useQuery(productsQuery(search));
  // Use the loader result on the first client render so hydration matches the SSR HTML.
  const data = productsResult.data ?? loaderProducts;
  const isFetching = productsResult.isFetching;
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const pageSize = data?.pageSize ?? 12;
  const page = search.page ?? 1;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  const set = (patch: Partial<ShopSearch>) =>
    navigate({
      search: (prev) => ({ ...prev, ...patch, page: patch.page ?? undefined }),
      resetScroll: false,
    });

  // If the requested page is past the last page (e.g. after a filter change), go back to the last valid page.
  useEffect(() => {
    if (data && total > 0 && page > pages) void set({ page: pages });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, total, page, pages]);

  const activeCategory = meta.categories.find((c) => c.slug === search.category);
  const activeBrand = meta.brands.find((b) => b.slug === search.brand);
  const chips = [
    search.q && { label: `جستجو: ${search.q}`, clear: () => set({ q: undefined }) },
    activeCategory && { label: activeCategory.name, clear: () => set({ category: undefined }) },
    activeBrand && {
      label: activeBrand.name_en ?? activeBrand.name,
      clear: () => set({ brand: undefined }),
    },
    search.group && {
      label: meta.groups.find((g) => g.slug === search.group)?.label ?? search.group,
      clear: () => set({ group: undefined }),
    },
    (search.minPrice || search.maxPrice) && {
      label: "بازه قیمت",
      clear: () => set({ minPrice: undefined, maxPrice: undefined }),
    },
  ].filter(Boolean) as { label: string; clear: () => void }[];

  const filters = <Filters meta={meta} search={search} set={set} />;

  return (
    <div>
      {/* Catalog masthead */}
      <section className="border-b-2 border-ink bg-card">
        <div className="container-x flex flex-col gap-5 py-8 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="eyebrow flex items-center gap-3">
              <span className="h-px w-8 bg-primary" />
              <span className="text-ink">CATALOG</span>
              <span>/</span>
              <span dir="ltr">ECU FILE INDEX</span>
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold leading-tight md:text-5xl">
              {activeCategory?.name ?? (search.q ? `نتایج جستجو` : "همه محصولات")}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {activeCategory?.description ?? "فایل ریمپ، داموس و دامپ خام ایسیو"} —{" "}
              <span className="num font-semibold text-ink">{toFa(total)}</span> محصول
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" className="rounded-none border-ink lg:hidden">
                  <Filter /> فیلترها
                </Button>
              </SheetTrigger>
              <SheetContent
                side="right"
                className="w-80 overflow-y-auto border-r-2 border-ink bg-card"
              >
                <SheetTitle className="font-display">فیلترها</SheetTitle>
                <div className="mt-4">{filters}</div>
              </SheetContent>
            </Sheet>
            <Select
              value={search.sort ?? "newest"}
              onValueChange={(v) => set({ sort: v as ShopSearch["sort"] })}
            >
              <SelectTrigger
                className="w-40 rounded-none border-ink bg-background"
                aria-label="مرتب‌سازی"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-none">
                <SelectItem value="newest">جدیدترین</SelectItem>
                <SelectItem value="popular">پرفروش‌ترین</SelectItem>
                <SelectItem value="price_asc">ارزان‌ترین</SelectItem>
                <SelectItem value="price_desc">گران‌ترین</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      <Hydrate when={idle()}>
        <div className="container-x py-8">
          {chips.length > 0 && (
            <div className="mb-6 flex flex-wrap items-center gap-2">
              <span className="eyebrow me-1">Active filters</span>
              {chips.map((c) => (
                <button
                  key={c.label}
                  onClick={c.clear}
                  className="inline-flex items-center gap-1.5 border border-ink bg-card px-2.5 py-1 text-xs transition hover:border-primary hover:text-primary"
                >
                  {c.label} <X className="size-3" />
                </button>
              ))}
              <Button variant="link" size="sm" onClick={() => navigate({ search: {} })}>
                پاک کردن همه
              </Button>
            </div>
          )}

          <div className="grid gap-8 lg:grid-cols-[248px_1fr]">
            <aside className="hidden lg:block">
              <div className="card-tech sticky top-24 p-5">
                <div className="mb-4 flex items-center justify-between border-b border-ink pb-3">
                  <span className="eyebrow text-ink">Filter / فیلتر</span>
                  <Filter className="size-3.5 text-primary" />
                </div>
                {filters}
              </div>
            </aside>
            <div>
              {items.length === 0 && !isFetching ? (
                <div className="card-tech flex flex-col items-center justify-center gap-3 px-6 py-24 text-center">
                  <SearchX className="size-10 text-primary" strokeWidth={1.4} />
                  <p className="font-display text-lg font-bold">محصولی با این مشخصات پیدا نشد</p>
                  <p className="text-sm text-muted-foreground">
                    فیلترها را تغییر دهید یا عبارت دیگری جستجو کنید.
                  </p>
                  <Button
                    variant="outline"
                    className="mt-2 rounded-none border-ink"
                    onClick={() => navigate({ search: {} })}
                  >
                    نمایش همه محصولات
                  </Button>
                </div>
              ) : (
                <div
                  className={cn(
                    "grid gap-5 transition-opacity sm:grid-cols-2 xl:grid-cols-3",
                    isFetching && "opacity-60",
                  )}
                >
                  {items.map((p, i) => (
                    <ProductCard key={p.id} product={p} index={i} priority={i < 3} />
                  ))}
                </div>
              )}
              {pages > 1 && (
                <nav
                  className="mt-10 flex flex-wrap items-center justify-center gap-1 border-t border-ink pt-6"
                  aria-label="صفحه‌بندی"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-none border-ink"
                    disabled={page <= 1}
                    onClick={() => set({ page: page - 1 })}
                  >
                    قبلی
                  </Button>
                  {Array.from({ length: pages }, (_, i) => i + 1)
                    .filter((p) => p === 1 || p === pages || Math.abs(p - page) <= 2)
                    .map((p, idx, arr) => (
                      <span key={p} className="flex items-center">
                        {idx > 0 && arr[idx - 1] !== p - 1 && (
                          <span className="px-1 text-muted-foreground">…</span>
                        )}
                        <Button
                          variant={p === page ? "default" : "ghost"}
                          size="sm"
                          className="num min-w-9 rounded-none"
                          onClick={() => set({ page: p })}
                        >
                          {toFa(p)}
                        </Button>
                      </span>
                    ))}
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-none border-ink"
                    disabled={page >= pages}
                    onClick={() => set({ page: page + 1 })}
                  >
                    بعدی
                  </Button>
                </nav>
              )}
            </div>
          </div>
        </div>
      </Hydrate>
    </div>
  );
}

function Filters({
  meta,
  search,
  set,
}: {
  meta: Awaited<ReturnType<typeof getCatalogMeta>>;
  search: ShopSearch;
  set: (p: Partial<ShopSearch>) => void;
}) {
  const [min, setMin] = useState(search.minPrice?.toString() ?? "");
  const [max, setMax] = useState(search.maxPrice?.toString() ?? "");
  // Keep the inputs in sync when filters are cleared from the chips bar.
  useEffect(() => {
    setMin(search.minPrice?.toString() ?? "");
    setMax(search.maxPrice?.toString() ?? "");
  }, [search.minPrice, search.maxPrice]);
  function applyPrice(e: FormEvent) {
    e.preventDefault();
    const minNum = min ? Number(min) : undefined;
    const maxNum = max ? Number(max) : undefined;
    if (minNum != null && maxNum != null && minNum > maxNum) {
      set({ minPrice: maxNum, maxPrice: minNum });
      return;
    }
    set({ minPrice: minNum, maxPrice: maxNum });
  }
  const Item = ({
    active,
    onClick,
    children,
  }: {
    active: boolean;
    onClick: () => void;
    children: React.ReactNode;
  }) => (
    <button
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 border-b border-border px-1 py-2 text-right text-sm transition hover:text-primary",
        active && "font-semibold text-primary",
      )}
    >
      <span
        className={cn(
          "inline-block size-1.5 shrink-0 border border-ink/50",
          active ? "border-primary bg-primary" : "bg-transparent",
        )}
      />
      {children}
    </button>
  );
  return (
    <div className="space-y-7">
      <div>
        <h2 className="eyebrow mb-2 text-ink">01 / دسته‌بندی</h2>
        <Item active={!search.category} onClick={() => set({ category: undefined })}>
          همه
        </Item>
        {meta.categories.map((c) => (
          <Item
            key={c.id}
            active={search.category === c.slug}
            onClick={() => set({ category: c.slug })}
          >
            {c.name}
          </Item>
        ))}
      </div>
      <div>
        <h2 className="eyebrow mb-2 text-ink">02 / برند ایسیو</h2>
        <div className="flex flex-wrap gap-1.5">
          {meta.brands.map((b) => (
            <button
              key={b.id}
              onClick={() => set({ brand: search.brand === b.slug ? undefined : b.slug })}
              className={cn(
                "border border-ink/25 bg-background px-2.5 py-1 font-mono text-[11px] transition hover:border-primary hover:text-primary",
                search.brand === b.slug &&
                  "border-primary bg-primary text-primary-foreground hover:text-primary-foreground",
              )}
            >
              {b.name_en ?? b.name}
            </button>
          ))}
        </div>
      </div>
      <div>
        <h2 className="eyebrow mb-2 text-ink">03 / خودرو یا خانواده ایسیو</h2>
        <Select
          value={search.group ?? "all"}
          onValueChange={(v) => set({ group: v === "all" ? undefined : v })}
        >
          <SelectTrigger className="rounded-none border-ink/40 bg-background" aria-label="گروه">
            <SelectValue placeholder="همه" />
          </SelectTrigger>
          <SelectContent className="rounded-none">
            <SelectItem value="all">همه</SelectItem>
            {meta.groups.map((g) => (
              <SelectItem key={g.id} value={g.slug}>
                {g.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <form onSubmit={applyPrice}>
        <h2 className="eyebrow mb-2 text-ink">04 / بازه قیمت (تومان)</h2>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            aria-label="حداقل قیمت"
            placeholder="از"
            value={min}
            onChange={(e) => setMin(e.target.value)}
            className="num rounded-none border-ink/40 bg-background"
          />
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            aria-label="حداکثر قیمت"
            placeholder="تا"
            value={max}
            onChange={(e) => setMax(e.target.value)}
            className="num rounded-none border-ink/40 bg-background"
          />
        </div>
        <Button type="submit" variant="secondary" size="sm" className="mt-2 w-full rounded-none">
          اعمال
        </Button>
      </form>
      <Link
        to="/shop"
        search={{}}
        className="block border-t border-border pt-4 text-center font-mono text-[11px] text-muted-foreground hover:text-primary"
      >
        RESET ALL FILTERS / حذف همه
      </Link>
    </div>
  );
}
