import { createFileRoute } from "@tanstack/react-router";
import { siteBaseUrlFromMatches } from "@/lib/seo";
import { getSiteSettings } from "@/lib/catalog.functions";

export const Route = createFileRoute("/about")({
  head: ({ matches }) => ({
    meta: [
      { title: "درباره ما | بانک ریمپ" },
      {
        name: "description",
        content: "آشنایی با بانک ریمپ، مرجع فایل‌های ریمپ، داموس و دامپ ایسیو خودرو.",
      },
      { property: "og:title", content: "درباره ما | بانک ریمپ" },
      { property: "og:description", content: "آشنایی با بانک ریمپ و سابقهٔ فعالیت ما." },
    ],
    links: [{ rel: "canonical", href: `${siteBaseUrlFromMatches(matches)}/about` }],
  }),
  loader: () => getSiteSettings(),
  errorComponent: () => (
    <div className="container-x py-20 text-center">بارگذاری اطلاعات ناموفق بود.</div>
  ),
  notFoundComponent: () => <div className="container-x py-20 text-center">یافت نشد</div>,
  component: AboutPage,
});

function AboutPage() {
  const { about, store } = Route.useLoaderData();
  return (
    <div>
      <section className="border-b-2 border-ink bg-card">
        <div className="container-x grid gap-8 py-12 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="eyebrow flex items-center gap-3">
              <span className="h-px w-8 bg-primary" /> ABOUT / شناسنامه
            </div>
            <h1 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl">
              {about.title || "درباره ما"}
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-8 text-muted-foreground">
              {store.tagline}
            </p>
          </div>
          <div className="flex items-end lg:col-span-4">
            <div className="w-full border border-ink bg-background p-4 font-mono text-[10px] tracking-widest text-muted-foreground">
              <div className="flex justify-between border-b border-ink/15 pb-2">
                <span>DOC</span>
                <span className="text-ink">RB-ABOUT</span>
              </div>
              <div className="flex justify-between border-b border-ink/15 py-2">
                <span>FIELD</span>
                <span className="text-ink">ECU CALIBRATION FILES</span>
              </div>
              <div className="flex justify-between pt-2">
                <span>STATUS</span>
                <span className="text-primary">● ACTIVE</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="container-x grid gap-10 py-12 lg:grid-cols-12">
        <div className="space-y-5 text-base leading-9 lg:col-span-7">
          {about.history.length ? (
            about.history.map((p, i) => (
              <p
                key={i}
                className={
                  i === 0
                    ? "first-letter:float-right first-letter:me-3 first-letter:font-display first-letter:text-6xl first-letter:font-bold first-letter:leading-[0.9] first-letter:text-primary"
                    : "text-muted-foreground"
                }
              >
                {p}
              </p>
            ))
          ) : (
            <p>بانک ریمپ فروشگاه تخصصی فایل‌های نرم‌افزاری ایسیو خودرو است.</p>
          )}
        </div>
        {about.customers.length > 0 && (
          <aside className="lg:col-span-5">
            <div className="border-t-2 border-ink pt-4">
              <div className="eyebrow text-ink">References / مشتریان ما</div>
              <ul className="mt-4 grid gap-px bg-border sm:grid-cols-2">
                {about.customers.map((c, i) => (
                  <li key={i} className="flex items-baseline gap-3 bg-card p-4 text-sm">
                    <span className="font-mono text-[10px] text-primary">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
