import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { getSiteSettings, submitContact } from "@/lib/catalog.functions";
import { contactSchema } from "@/lib/validation";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "تماس با ما | بانک ریمپ" },
      { name: "description", content: "ارسال پیام و راه‌های ارتباط با پشتیبانی بانک ریمپ." },
      { property: "og:title", content: "تماس با ما | بانک ریمپ" },
      { property: "og:description", content: "ارتباط با پشتیبانی بانک ریمپ." },
    ],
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
    <div className="container-x grid gap-8 py-12 lg:grid-cols-[1fr_320px]">
      <form onSubmit={onSubmit} className="card-tech space-y-4 p-6">
        <h1 className="text-2xl font-bold">تماس با ما</h1>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ct-name">نام *</Label>
            <Input id="ct-name" value={f.name} onChange={set("name")} required />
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
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ct-email">ایمیل</Label>
            <Input id="ct-email" type="email" value={f.email} onChange={set("email")} dir="ltr" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ct-subject">موضوع</Label>
            <Input id="ct-subject" value={f.subject} onChange={set("subject")} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ct-message">پیام *</Label>
          <Textarea id="ct-message" rows={6} value={f.message} onChange={set("message")} required />
        </div>
        <Button disabled={busy}>{busy ? "در حال ارسال..." : "ارسال پیام"}</Button>
      </form>
      <aside className="card-tech space-y-3 p-6 text-sm">
        <h2 className="font-bold">راه‌های ارتباطی</h2>
        {store.phone && (
          <p>
            تلفن: <span dir="ltr">{store.phone}</span>
          </p>
        )}
        {store.email && (
          <p>
            ایمیل: <span dir="ltr">{store.email}</span>
          </p>
        )}
        {store.telegram && (
          <p>
            تلگرام: <span dir="ltr">{store.telegram}</span>
          </p>
        )}
        {store.instagram && (
          <p>
            اینستاگرام: <span dir="ltr">{store.instagram}</span>
          </p>
        )}
        {store.address && <p>آدرس: {store.address}</p>}
      </aside>
    </div>
  );
}
