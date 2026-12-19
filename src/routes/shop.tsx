import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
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
import { cn } from "@/lib/utils";

const searchSchema = z.object({
  q: z
    .union([z.string(), z.number()])
    .transform((v) => String(v))
    .optional()
    .catch(undefined),
  category: z.string().optional().catch(undefined),
  brand: z.string().optional().catch(undefined),
  group: z.string().optional().catch(undefined),
  sort: z.enum(["newest", "price_asc", "price_desc", "popular"]).optional().catch(undefined),
  page: z.number().int().min(1).optional().catch(undefined),
  minPrice: z.number().int().min(0).optional().catch(undefined),
  maxPrice: z.number().int().min(0).optional().catch(undefined),
});
type ShopSearch = z.infer<typeof searchSchema>;

const metaQuery = queryOptions({ queryKey: ["catalog-meta"], queryFn: () => getCatalogMeta() });
const productsQuery = (f: ListFilters) =>
  queryOptions({
    queryKey: ["products", "list", f],
    queryFn: () => listProducts({ data: f }),
    placeholderData: (prev) => prev,
  });

export const Route = createFileRoute("/shop")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(metaQuery),
      context.queryClient.ensureQueryData(productsQuery(deps)),
    ]),
  head: ({ match }) => {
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
    };
  },
  errorComponent: ({ error }) => (
    <div role="alert" className="container-x py-20 text-center text-destructive">
      {error.message}
    </div>
  ),
  notFoundComponent: () => <div className="container-x py-20 text-center">چیزی پیدا نشد.</div>,
  pendingComponent: () => (
    <div className="container-x grid gap-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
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
  const { data, isFetching } = useQuery(productsQuery(search));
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
    <div className="container-x py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold md:text-3xl">
            {activeCategory?.name ?? (search.q ? `نتایج جستجو` : "همه محصولات")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeCategory?.description ?? "فایل ریمپ، داموس و دامپ خام ایسیو"} — {toFa(total)}{" "}
            محصول
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" className="lg:hidden">
                <Filter /> فیلترها
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-80 overflow-y-auto">
              <SheetTitle>فیلترها</SheetTitle>
              <div className="mt-4">{filters}</div>
            </SheetContent>
          </Sheet>
          <Select
            value={search.sort ?? "newest"}
            onValueChange={(v) => set({ sort: v as ShopSearch["sort"] })}
          >
            <SelectTrigger className="w-40" aria-label="مرتب‌سازی">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">جدیدترین</SelectItem>
              <SelectItem value="popular">پرفروش‌ترین</SelectItem>
              <SelectItem value="price_asc">ارزان‌ترین</SelectItem>
              <SelectItem value="price_desc">گران‌ترین</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <button
              key={c.label}
              onClick={c.clear}
              className="inline-flex items-center gap-1 rounded-full border bg-surface px-3 py-1 text-xs hover:border-destructive/50"
            >
              {c.label} <X className="size-3" />
            </button>
          ))}
          <Button variant="link" size="sm" onClick={() => navigate({ search: {} })}>
            پاک کردن همه
          </Button>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside className="hidden lg:block">
          <div className="card-tech sticky top-24 p-4">{filters}</div>
        </aside>
        <div>
          {items.length === 0 && !isFetching ? (
            <div className="card-tech flex flex-col items-center justify-center gap-3 py-20 text-center">
              <SearchX className="size-10 text-muted-foreground" />
              <p className="font-semibold">محصولی با این مشخصات پیدا نشد</p>
              <p className="text-sm text-muted-foreground">
                فیلترها را تغییر دهید یا عبارت دیگری جستجو کنید.
              </p>
              <Button variant="outline" onClick={() => navigate({ search: {} })}>
                نمایش همه محصولات
              </Button>
            </div>
          ) : (
            <div
              className={cn(
                "grid gap-4 sm:grid-cols-2 xl:grid-cols-3 transition-opacity",
                isFetching && "opacity-60",
              )}
            >
              {items.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
          {pages > 1 && (
            <nav
              className="mt-8 flex flex-wrap items-center justify-center gap-1"
              aria-label="صفحه‌بندی"
            >
              <Button
                variant="outline"
                size="sm"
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
                      className="num min-w-9"
                      onClick={() => set({ page: p })}
                    >
                      {toFa(p)}
                    </Button>
                  </span>
                ))}
              <Button
                variant="outline"
                size="sm"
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
        "w-full rounded-lg px-3 py-1.5 text-right text-sm transition hover:bg-accent",
        active && "bg-primary/15 text-primary font-semibold",
      )}
    >
      {children}
    </button>
  );
  return (
    <div className="space-y-6">
      <div>
        <h3 className="mb-2 text-xs font-bold text-muted-foreground">دسته‌بندی</h3>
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
        <h3 className="mb-2 text-xs font-bold text-muted-foreground">برند ایسیو</h3>
        <div className="flex flex-wrap gap-1.5">
          {meta.brands.map((b) => (
            <button
              key={b.id}
              onClick={() => set({ brand: search.brand === b.slug ? undefined : b.slug })}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition hover:border-primary/50",
                search.brand === b.slug && "border-primary bg-primary/15 text-primary",
              )}
            >
              {b.name_en ?? b.name}
            </button>
          ))}
        </div>
      </div>
      <div>
        <h3 className="mb-2 text-xs font-bold text-muted-foreground">خودرو / خانواده ایسیو</h3>
        <Select
          value={search.group ?? "all"}
          onValueChange={(v) => set({ group: v === "all" ? undefined : v })}
        >
          <SelectTrigger aria-label="گروه">
            <SelectValue placeholder="همه" />
          </SelectTrigger>
          <SelectContent>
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
        <h3 className="mb-2 text-xs font-bold text-muted-foreground">بازه قیمت (تومان)</h3>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder="از"
            value={min}
            onChange={(e) => setMin(e.target.value)}
            className="num"
          />
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder="تا"
            value={max}
            onChange={(e) => setMax(e.target.value)}
            className="num"
          />
        </div>
        <Button type="submit" variant="secondary" size="sm" className="mt-2 w-full">
          اعمال
        </Button>
      </form>
      <Link
        to="/shop"
        search={{}}
        className="block text-center text-xs text-muted-foreground hover:text-foreground"
      >
        حذف همه فیلترها
      </Link>
    </div>
  );
}
