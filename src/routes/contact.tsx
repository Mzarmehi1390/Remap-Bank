import { createFileRoute } from "@tanstack/react-router";
import { siteBaseUrlFromMatches } from "@/lib/seo";
import { useState } from "react";
import { toast } from "sonner";
import { Mail, MapPin, Phone, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { getSiteSettings, submitContact } from "@/lib/catalog.functions";
import { contactSchema } from "@/lib/validation";

export const Route = createFileRoute("/contact")({
  head: ({ matches }) => ({
    meta: [
      { title: "تماس با ما | بانک ریمپ" },
      { name: "description", content: "ارسال پیام و راه‌های ارتباط با پشتیبانی بانک ریمپ." },
      { property: "og:title", content: "تماس با ما | بانک ریمپ" },
      { property: "og:description", content: "ارتباط با پشتیبانی بانک ریمپ." },
    ],
    links: [{ rel: "canonical", href: `${siteBaseUrlFromMatches(matches)}/contact` }],
  }),
  loader: () => getSiteSettings(),
  errorComponent: () => <div className="container-x py-20 text-center">بارگذاری ناموفق بود.</div>,
  notFoundComponent: () => <div className="container-x py-20 text-center">یافت نشد</div>,
  component: ContactPage,
});

function ContactPage() {
  const { store } = Route.useLoaderData();
  const [f, setF] = useState({ name: "", email: "", mobile: "", subject: "", message: "" });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: e.target.value });

  async function onSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const parsed = contactSchema.safeParse(f);
    if (!parsed.success)
      return void toast.error(parsed.error.issues[0]?.message ?? "اطلاعات نامعتبر");
    setBusy(true);
    try {
      const r = await submitContact({ data: parsed.data });
      if (!r.ok) toast.error(r.error);
      else {
        toast.success("پیام شما ثبت شد");
        setF({ name: "", email: "", mobile: "", subject: "", message: "" });
      }
    } catch {
      toast.error("ارسال پیام ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container-x py-8 sm:py-10">
      <div className="mb-8 border-b-2 border-ink pb-5">
        <div className="eyebrow flex items-center gap-3">
          <span className="h-px w-8 bg-primary" /> CONTACT / پشتیبانی
        </div>
        <h1 className="mt-3 font-display text-4xl font-bold sm:text-5xl">تماس با ما</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          سوال فنی یا مشکل در خرید دارید؟ پیام خود را بفرستید.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={onSubmit} className="card-tech space-y-4 p-6 lg:col-span-7">
          <div className="flex items-center gap-3 border-b border-border pb-3">
            <span className="font-mono text-xs font-semibold text-primary">01</span>
            <h2 className="font-display text-lg font-bold">فرم پیام</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ct-name">نام *</Label>
              <Input
                id="ct-name"
                value={f.name}
                onChange={set("name")}
                className="rounded-none border-ink/40 bg-background"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ct-mobile">موبایل</Label>
              <Input
                id="ct-mobile"
                value={f.mobile}
                onChange={set("mobile")}
                dir="ltr"
                inputMode="numeric"
                placeholder="09121234567"
                className="rounded-none border-ink/40 bg-background"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ct-email">ایمیل</Label>
              <Input
                id="ct-email"
                type="email"
                value={f.email}
                onChange={set("email")}
                dir="ltr"
                className="rounded-none border-ink/40 bg-background"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ct-subject">موضوع</Label>
              <Input
                id="ct-subject"
                value={f.subject}
                onChange={set("subject")}
                className="rounded-none border-ink/40 bg-background"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ct-message">پیام *</Label>
            <Textarea
              id="ct-message"
              rows={6}
              value={f.message}
              onChange={set("message")}
              className="rounded-none border-ink/40 bg-background"
              required
            />
          </div>
          <Button disabled={busy} className="rounded-none">
            {busy ? "در حال ارسال..." : "ارسال پیام"}
          </Button>
        </form>

        <aside className="ink-panel h-fit p-6 lg:col-span-5">
          <div className="flex items-center gap-3 border-b border-paper/15 pb-3">
            <span className="font-mono text-xs font-semibold text-primary">02</span>
            <h2 className="font-display text-lg font-bold">راه‌های ارتباطی</h2>
          </div>
          <ul className="mt-5 space-y-4 text-sm">
            {store.phone && (
              <li className="flex items-center gap-3 border-b border-paper/10 pb-4">
                <Phone className="size-4 shrink-0 text-primary" />
                <span className="text-paper/60">تلفن</span>
                <span dir="ltr" className="ms-auto font-mono num">
                  {store.phone}
                </span>
              </li>
            )}
            {store.email && (
              <li className="flex items-center gap-3 border-b border-paper/10 pb-4">
                <Mail className="size-4 shrink-0 text-primary" />
                <span className="text-paper/60">ایمیل</span>
                <span dir="ltr" className="ms-auto font-mono text-xs">
                  {store.email}
                </span>
              </li>
            )}
            {store.telegram && (
              <li className="flex items-center gap-3 border-b border-paper/10 pb-4">
                <Send className="size-4 shrink-0 text-primary" />
                <span className="text-paper/60">تلگرام</span>
                <span dir="ltr" className="ms-auto truncate font-mono text-xs">
                  {store.telegram}
                </span>
              </li>
            )}
            {store.instagram && (
              <li className="flex items-center gap-3 border-b border-paper/10 pb-4">
                <span className="grid size-4 place-items-center font-mono text-xs text-primary">
                  IG
                </span>
                <span className="text-paper/60">اینستاگرام</span>
                <span dir="ltr" className="ms-auto truncate font-mono text-xs">
                  {store.instagram}
                </span>
              </li>
            )}
            {store.address && (
              <li className="flex items-start gap-3">
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="leading-7 text-paper/80">{store.address}</span>
              </li>
            )}
          </ul>
        </aside>
      </div>
    </div>
  );
}
