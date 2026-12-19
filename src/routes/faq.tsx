import { createFileRoute } from "@tanstack/react-router";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { getFaqs } from "@/lib/catalog.functions";

export const Route = createFileRoute("/faq")({
  head: () => ({
    meta: [
      { title: "سوالات متداول | بانک ریمپ" },
      {
        name: "description",
        content: "پاسخ پرسش‌های رایج دربارهٔ خرید، پرداخت و دانلود فایل‌های ایسیو.",
      },
      { property: "og:title", content: "سوالات متداول | بانک ریمپ" },
      { property: "og:description", content: "پاسخ پرسش‌های رایج خرید و دانلود." },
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
    <div className="container-x max-w-3xl py-12">
      <h1 className="text-3xl font-bold">سوالات متداول</h1>
      <Accordion type="single" collapsible className="mt-8">
        {faqs.map((f) => (
          <AccordionItem key={f.id} value={f.id}>
            <AccordionTrigger className="text-right">{f.question}</AccordionTrigger>
            <AccordionContent className="leading-7 text-muted-foreground">
              {f.answer}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
