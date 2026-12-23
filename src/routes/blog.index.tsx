import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, ChevronLeft, ChevronRight, Tag, User } from "lucide-react";
import { cmsGetBlogMeta, cmsListPosts } from "@/lib/cms.functions";
import { formatDate, toFa } from "@/lib/format";
import { Hydrate } from "@tanstack/react-start";
import { idle } from "@tanstack/react-start/hydration";

// Hand-written instead of a zod schema: this route config ships in the initial
// client chunk on every page, and a schema here pulled zod into that chunk.
type BlogSearch = {
  category?: string | undefined;
  tag?: string | undefined;
  page?: number | undefined;
};
function blogText(value: unknown): string | undefined {
  return typeof value === "string" && value.length <= 80 ? value : undefined;
}
function validateBlogSearch(input: Record<string, unknown>): BlogSearch {
  const page = typeof input["page"] === "number" ? input["page"] : Number(input["page"]);
  return {
    category: blogText(input["category"]),
    tag: blogText(input["tag"]),
    page: Number.isInteger(page) && page >= 1 && page <= 500 ? page : undefined,
  };
}

export const Route = createFileRoute("/blog/")({
  validateSearch: validateBlogSearch,
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [list, meta] = await Promise.all([cmsListPosts({ data: deps }), cmsGetBlogMeta()]);
    return { list, meta, search: deps };
  },
  head: ({ loaderData }) => {
    const meta = loaderData?.meta;
    const title = meta
      ? `${meta.blog.title} | ${meta.organization.name || "بانک ریمپ"}`
      : "مجله | بانک ریمپ";
    const description = meta?.blog.description || "مقالات فنی درباره ریمپ، داموس و ایسیو خودرو.";
    const canonical = `${meta?.baseUrl ?? ""}/blog`.replace(/([^:]\/)\/+/, "$1");
    const index = meta?.robots?.index !== false;
    const orgLd = {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: meta?.organization.name || "بانک ریمپ",
      url: meta?.baseUrl || "/",
    };
    const blogLd = {
      "@context": "https://schema.org",
      "@type": "Blog",
      name: meta?.blog.title || "مجله بانک ریمپ",
      description,
      url: canonical || "/blog",
      publisher: { "@type": "Organization", name: meta?.organization.name || "بانک ریمپ" },
    };
    const crumbLd = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "خانه", item: `${meta?.baseUrl ?? ""}/` },
        { "@type": "ListItem", position: 2, name: meta?.blog.title || "مجله" },
      ],
    };
    const safe = (o: unknown) => JSON.stringify(o).replace(/</g, "\\u003c");
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { name: "robots", content: index ? "index, follow" : "noindex, nofollow" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: canonical },
        ...(meta?.defaultOgImageUrl
          ? [
              { property: "og:image", content: `${meta.baseUrl ?? ""}${meta.defaultOgImageUrl}` },
              { name: "twitter:image", content: `${meta.baseUrl ?? ""}${meta.defaultOgImageUrl}` },
            ]
          : []),
        {
          name: "twitter:card",
          content: meta?.defaultOgImageUrl ? "summary_large_image" : "summary",
        },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
      ],
      links: canonical ? [{ rel: "canonical", href: canonical }] : [],
      scripts: [
        { type: "application/ld+json", children: safe(orgLd) },
        { type: "application/ld+json", children: safe(blogLd) },
        { type: "application/ld+json", children: safe(crumbLd) },
      ],
    };
  },
  errorComponent: () => (
    <div role="alert" className="container-x py-20 text-center text-destructive">
      بارگذاری این بخش ناموفق بود. دوباره تلاش کنید.
    </div>
  ),
  notFoundComponent: () => <div className="container-x py-20 text-center">یافت نشد</div>,
  component: BlogIndexPage,
});

function BlogIndexPage() {
  const { list, search } = Route.useLoaderData();
  const blog = list.blog;
  const posts = list.items;
  return (
    <div>
      <section className="border-b-2 border-ink bg-card">
        <div className="container-x grid gap-8 py-10 lg:grid-cols-12 lg:py-12">
          <div className="lg:col-span-8">
            <div className="eyebrow flex items-center gap-3">
              <span className="h-px w-8 bg-primary" /> JOURNAL / مجله فنی
            </div>
            <h1 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">
              {blog.title}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-8 text-muted-foreground">
              {blog.description}
            </p>
          </div>
          <div className="flex items-end lg:col-span-4">
            <div className="w-full border border-ink bg-background p-4 font-mono text-[10px] tracking-widest text-muted-foreground">
              <div className="flex justify-between border-b border-ink/15 pb-2">
                <span>DOC</span>
                <span className="text-ink">RB-JOURNAL</span>
              </div>
              <div className="flex justify-between border-b border-ink/15 py-2">
                <span>POSTS</span>
                <span className="text-ink num">{toFa(list.total)}</span>
              </div>
              <div className="flex justify-between pt-2">
                <span>STATUS</span>
                <span className="text-primary">● LIVE</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Hydrate when={idle()}>
        <div className="container-x py-8 sm:py-10">
          {(list.categories.length > 0 || list.tags.length > 0) && (
            <div className="mb-8 flex flex-wrap items-center gap-2">
              <Link
                to="/blog"
                search={{}}
                className={`border px-3 py-1 text-xs transition ${
                  !search.category && !search.tag
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-ink/30 bg-card hover:border-primary hover:text-primary"
                }`}
              >
                همه نوشته‌ها
              </Link>
              {list.categories.map((c) => (
                <Link
                  key={c.id}
                  to="/blog"
                  search={{ category: c.slug }}
                  className={`border px-3 py-1 text-xs transition ${
                    search.category === c.slug
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-ink/30 bg-card hover:border-primary hover:text-primary"
                  }`}
                >
                  {c.name}
                </Link>
              ))}
              {search.tag && (
                <span className="inline-flex items-center gap-1.5 border border-primary bg-primary px-3 py-1 text-xs text-primary-foreground">
                  <Tag className="size-3" /> {search.tag}
                  <Link
                    to="/blog"
                    search={{ category: search.category }}
                    className="ms-1"
                    aria-label="حذف فیلتر برچسب"
                  >
                    ×
                  </Link>
                </span>
              )}
            </div>
          )}

          {posts.length === 0 ? (
            <div className="card-tech flex flex-col items-center justify-center gap-2 px-6 py-20 text-center">
              <p className="font-display text-lg font-bold">هنوز نوشته‌ای منتشر نشده است</p>
              <p className="text-sm text-muted-foreground">
                به‌زودی مقالات فنی درباره ریمپ، داموس و ایسیو در این بخش منتشر می‌شود.
              </p>
              <Link
                to="/shop"
                search={{}}
                className="mt-3 text-sm font-medium text-primary hover:underline"
              >
                مشاهده فروشگاه
              </Link>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {posts.map((p) => (
                <article key={p.slug} className="card-tech flex flex-col overflow-hidden">
                  <Link to="/blog/$slug" params={{ slug: p.slug }} className="block">
                    {p.featured ? (
                      <img
                        src={p.featured.src}
                        srcSet={p.featured.srcSet || undefined}
                        sizes={p.featured.srcSet ? "(max-width: 640px) 100vw, 33vw" : undefined}
                        alt={p.featured.alt}
                        width={p.featured.width ?? undefined}
                        height={p.featured.height ?? undefined}
                        loading="lazy"
                        decoding="async"
                        className="block aspect-[16/9] h-auto w-full border-b border-ink/15 bg-surface object-cover"
                      />
                    ) : (
                      <div className="grid aspect-[16/9] w-full place-items-center border-b border-ink/15 bg-surface font-mono text-[10px] tracking-[0.2em] text-muted-foreground">
                        RB / JOURNAL
                      </div>
                    )}
                  </Link>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      {p.category && (
                        <span className="font-medium text-primary">{p.category.name}</span>
                      )}
                      {p.publishedAt && (
                        <span className="flex items-center gap-1 num">
                          <CalendarDays className="size-3" />
                          {formatDate(p.publishedAt, false)}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 break-words font-display text-lg font-bold leading-snug [overflow-wrap:anywhere]">
                      <Link
                        to="/blog/$slug"
                        params={{ slug: p.slug }}
                        className="transition hover:text-primary"
                      >
                        {p.title}
                      </Link>
                    </h2>
                    {p.excerpt && (
                      <p className="mt-2 line-clamp-3 text-sm leading-7 text-muted-foreground">
                        {p.excerpt}
                      </p>
                    )}
                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-ink/10 pt-3 text-xs">
                      <span className="flex items-center gap-1.5 text-muted-foreground">
                        <User className="size-3 text-primary" />
                        {p.author}
                      </span>
                      <Link
                        to="/blog/$slug"
                        params={{ slug: p.slug }}
                        className="font-medium text-primary hover:underline"
                      >
                        ادامه مطلب
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {list.pages > 1 && (
            <nav
              className="mt-10 flex items-center justify-center gap-2"
              aria-label="صفحه‌بندی مجله"
            >
              {list.page > 1 && (
                <Link
                  to="/blog"
                  search={{ ...search, page: list.page - 1 }}
                  className="inline-flex items-center gap-1 border border-ink bg-card px-3 py-1.5 text-xs hover:border-primary"
                >
                  <ChevronRight className="size-3.5" /> قبلی
                </Link>
              )}
              <span className="font-mono text-xs text-muted-foreground num">
                {toFa(list.page)} / {toFa(list.pages)}
              </span>
              {list.page < list.pages && (
                <Link
                  to="/blog"
                  search={{ ...search, page: list.page + 1 }}
                  className="inline-flex items-center gap-1 border border-ink bg-card px-3 py-1.5 text-xs hover:border-primary"
                >
                  بعدی <ChevronLeft className="size-3.5" />
                </Link>
              )}
            </nav>
          )}
        </div>
      </Hydrate>
    </div>
  );
}
