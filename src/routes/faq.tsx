import { createFileRoute } from "@tanstack/react-router";
import { siteBaseUrlFromMatches } from "@/lib/seo";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { getFaqs } from "@/lib/catalog.functions";

export const Route = createFileRoute("/faq")({
  head: ({ matches }) => ({
    meta: [
      { title: "سوالات متداول | بانک ریمپ" },
      {
        name: "description",
        content: "پاسخ پرسش‌های رایج دربارهٔ خرید، پرداخت و دانلود فایل‌های ایسیو.",
      },
      { property: "og:title", content: "سوالات متداول | بانک ریمپ" },
      { property: "og:description", content: "پاسخ پرسش‌های رایج خرید و دانلود." },
    ],
    links: [
      { rel: "canonical", href: `${siteBaseUrlFromMatches(matches)}/faq` },
      // The accordion questions use the semibold display font (Persian text plus
      // Latin punctuation like "!"); preload those two slices so the questions
      // are preloads instead of render-critical font requests.
      {
        rel: "preload",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
        href: "/fonts/plex-arabic-600.woff2",
      },
      {
        rel: "preload",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
        href: "/fonts/plex-latin-600.woff2",
      },
    ],
  }),
  loader: () => getFaqs(),
  errorComponent: () => (
    <div className="container-x py-20 text-center">بارگذاری سوالات ناموفق بود.</div>
  ),
  notFoundComponent: () => <div className="container-x py-20 text-center">یافت نشد</div>,
  component: FaqPage,
});

function FaqPage() {
  const faqs = Route.useLoaderData();
  return (
    <div className="container-x grid gap-10 py-10 lg:grid-cols-12">
      <div className="lg:col-span-4">
        <div className="eyebrow flex items-center gap-3">
          <span className="h-px w-8 bg-primary" /> KNOWLEDGE BASE
        </div>
        <h1 className="mt-3 font-display text-4xl font-bold sm:text-5xl">سوالات متداول</h1>
        <p className="mt-3 max-w-sm text-sm leading-7 text-muted-foreground">
          پاسخ پرسش‌های رایج دربارهٔ خرید، پرداخت و دانلود فایل‌های ایسیو.
        </p>
        <div className="mt-6 hidden border border-ink bg-card p-4 font-mono text-[10px] tracking-widest text-muted-foreground lg:block">
          <div className="text-primary">HELP DESK / 24×7</div>
          <p className="mt-2 font-sans text-xs leading-6 tracking-normal">
            اگر پاسخ سوال خود را پیدا نکردید، از صفحه «ارتباط با ما» پیام بفرستید.
          </p>
        </div>
      </div>
      <div className="lg:col-span-8">
        {/* Bold so this hidden heading uses the (preloaded) bold display font
            instead of pulling the regular 400 slices on first paint. */}
        <h2 className="sr-only font-bold">پرسش‌های متداول</h2>
        {faqs.length === 0 ? (
          <p className="text-sm text-muted-foreground">هنوز سوالی ثبت نشده است.</p>
        ) : (
          <Accordion type="single" collapsible className="border-t-2 border-ink">
            {faqs.map((f, i) => (
              <AccordionItem key={f.id} value={f.id} className="border-b border-ink/20">
                <AccordionTrigger className="gap-4 py-5 text-right font-display text-base font-semibold hover:no-underline hover:text-primary">
                  <span className="flex items-start gap-4">
                    <span className="mt-0.5 font-mono text-xs font-normal text-primary">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    {f.question}
                  </span>
                </AccordionTrigger>
                <AccordionContent className="pb-5 ps-8 leading-8 text-muted-foreground">
                  {f.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </div>
    </div>
  );
}
