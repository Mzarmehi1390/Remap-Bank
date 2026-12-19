import { createFileRoute } from "@tanstack/react-router";
import { getSiteSettings } from "@/lib/catalog.functions";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "درباره ما | بانک ریمپ" },
      {
        name: "description",
        content: "آشنایی با بانک ریمپ، مرجع فایل‌های ریمپ، داموس و دامپ ایسیو خودرو.",
      },
      { property: "og:title", content: "درباره ما | بانک ریمپ" },
      { property: "og:description", content: "آشنایی با بانک ریمپ و سابقهٔ فعالیت ما." },
    ],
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
    <div className="container-x max-w-3xl py-12">
      <h1 className="text-3xl font-bold">{about.title || "درباره ما"}</h1>
      <p className="mt-3 text-muted-foreground">{store.tagline}</p>
      <div className="mt-8 space-y-4 leading-8">
        {about.history.length ? (
          about.history.map((p, i) => <p key={i}>{p}</p>)
        ) : (
          <p>بانک ریمپ فروشگاه تخصصی فایل‌های نرم‌افزاری ایسیو خودرو است.</p>
        )}
      </div>
      {about.customers.length > 0 && (
        <>
          <h2 className="mt-10 text-xl font-bold">مشتریان ما</h2>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {about.customers.map((c, i) => (
              <li key={i} className="card-tech p-3 text-sm">
                {c}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
