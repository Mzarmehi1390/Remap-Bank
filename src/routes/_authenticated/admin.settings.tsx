import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  apiAdminAddFaq,
  apiAdminDeleteFaq,
  apiAdminGetSettings,
  apiAdminSaveSetting,
  apiAdminToggleFaq,
  apiAdminUpdateFaq,
  type AdminFaq,
} from "@/lib/api";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  component: AdminSettings,
});

type Store = {
  name: string;
  tagline: string;
  phone: string;
  email: string;
  telegram: string;
  instagram: string;
  address: string;
};
type About = { title: string; history: string[]; customers: string[] };
type Payment = { zarinpal_sandbox?: boolean; currency?: string };
type Smtp = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  from: string;
};
type Faq = AdminFaq;

const emptyStore: Store = {
  name: "",
  tagline: "",
  phone: "",
  email: "",
  telegram: "",
  instagram: "",
  address: "",
};
const emptyAbout: About = { title: "درباره ما", history: [], customers: [] };

const linesToArray = (s: string) =>
  s
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);

function AdminSettings() {
  const qc = useQueryClient();
  const [store, setStore] = useState<Store>(emptyStore);
  const [about, setAbout] = useState<About>(emptyAbout);
  const [historyText, setHistoryText] = useState("");
  const [customersText, setCustomersText] = useState("");
  const [payment, setPayment] = useState<Payment>({ zarinpal_sandbox: true });
  const [smtp, setSmtp] = useState<Smtp>({
    host: "",
    port: 587,
    secure: false,
    user: "",
    password: "",
    from: "",
  });
  const [savingSmtp, setSavingSmtp] = useState(false);
  const [saving, setSaving] = useState<"store" | "about" | "payment" | null>(null);
  const [faqForm, setFaqForm] = useState({ question: "", answer: "" });
  const [editingFaq, setEditingFaq] = useState<{
    id: string;
    question: string;
    answer: string;
  } | null>(null);

  const settings = useQuery({
    queryKey: ["admin-settings"],
    queryFn: apiAdminGetSettings,
  });

  useEffect(() => {
    const rows = settings.data?.settings ?? [];
    const map = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, unknown>;
    const st = { ...emptyStore, ...((map["store"] as Partial<Store> | undefined) ?? {}) };
    const ab = { ...emptyAbout, ...((map["about"] as Partial<About> | undefined) ?? {}) };
    setStore(st);
    setAbout(ab);
    setHistoryText((ab.history ?? []).join("\n"));
    setCustomersText((ab.customers ?? []).join("\n"));
    setPayment((map["payment"] as Payment | undefined) ?? { zarinpal_sandbox: true });
    const sm = (map["smtp"] as Partial<Smtp> | undefined) ?? {};
    setSmtp({
      host: sm.host ?? "",
      port: sm.port ?? 587,
      secure: sm.secure ?? false,
      user: sm.user ?? "",
      password: sm.password ?? "",
      from: sm.from ?? "",
    });
  }, [settings.data]);

  async function saveSetting(
    key: "store" | "about" | "payment",
    value: unknown,
    kind: "store" | "about" | "payment",
  ) {
    setSaving(kind);
    try {
      await apiAdminSaveSetting(key, value);
    } catch (e) {
      setSaving(null);
      return void toast.error((e as Error).message || "ذخیره تنظیمات ناموفق بود");
    }
    setSaving(null);
    toast.success("تنظیمات ذخیره شد");
    qc.invalidateQueries({ queryKey: ["admin-settings"] });
    qc.invalidateQueries({ queryKey: ["site-settings"] });
  }

  function submitStore(e: FormEvent) {
    e.preventDefault();
    if (store.name.trim().length < 2) return void toast.error("نام فروشگاه را وارد کنید");
    void saveSetting("store", { ...store, name: store.name.trim() }, "store");
  }

  function submitAbout(e: FormEvent) {
    e.preventDefault();
    void saveSetting(
      "about",
      {
        ...about,
        title: about.title.trim() || "درباره ما",
        history: linesToArray(historyText),
        customers: linesToArray(customersText),
      },
      "about",
    );
  }

  function savePayment(next: Payment) {
    setPayment(next);
    void saveSetting("payment", next, "payment");
  }

  async function saveSmtp(e: FormEvent) {
    e.preventDefault();
    setSavingSmtp(true);
    try {
      await apiAdminSaveSetting("smtp", {
        host: smtp.host.trim(),
        port: Number(smtp.port) || 587,
        secure: smtp.secure,
        user: smtp.user.trim(),
        password: smtp.password,
        from: smtp.from.trim(),
      });
    } catch (err) {
      setSavingSmtp(false);
      return void toast.error((err as Error).message || "ذخیره تنظیمات ایمیل ناموفق بود");
    }
    setSavingSmtp(false);
    toast.success("تنظیمات ایمیل ذخیره شد");
    qc.invalidateQueries({ queryKey: ["admin-settings"] });
  }

  async function addFaq(e: FormEvent) {
    e.preventDefault();
    const question = faqForm.question.trim();
    const answer = faqForm.answer.trim();
    if (question.length < 3) return void toast.error("سوال را وارد کنید");
    if (answer.length < 3) return void toast.error("پاسخ را وارد کنید");
    try {
      await apiAdminAddFaq(question, answer);
    } catch (e) {
      return void toast.error((e as Error).message || "ثبت سوال ناموفق بود");
    }
    toast.success("سوال متداول اضافه شد");
    setFaqForm({ question: "", answer: "" });
    qc.invalidateQueries({ queryKey: ["admin-settings"] });
  }

  async function saveFaq(e: FormEvent) {
    e.preventDefault();
    if (!editingFaq) return;
    if (editingFaq.question.trim().length < 3 || editingFaq.answer.trim().length < 3)
      return void toast.error("سوال و پاسخ را کامل وارد کنید");
    try {
      await apiAdminUpdateFaq(editingFaq.id, editingFaq.question.trim(), editingFaq.answer.trim());
    } catch (e) {
      return void toast.error((e as Error).message || "ذخیره ناموفق بود");
    }
    toast.success("سوال متداول ذخیره شد");
    setEditingFaq(null);
    qc.invalidateQueries({ queryKey: ["admin-settings"] });
  }

  async function toggleFaq(id: string, is_published: boolean) {
    try {
      await apiAdminToggleFaq(id, is_published);
    } catch (e) {
      return void toast.error((e as Error).message || "تغییر وضعیت ناموفق بود");
    }
    qc.invalidateQueries({ queryKey: ["admin-settings"] });
  }

  async function deleteFaq(id: string) {
    if (!confirm("حذف این سوال؟")) return;
    try {
      await apiAdminDeleteFaq(id);
    } catch (e) {
      return void toast.error((e as Error).message || "حذف ناموفق بود");
    }
    toast.success("حذف شد");
    qc.invalidateQueries({ queryKey: ["admin-settings"] });
  }

  if (settings.isLoading) return <Skeleton className="h-96" />;
  if (settings.isError || !settings.data)
    return <p className="text-destructive">بارگذاری تنظیمات ناموفق بود.</p>;

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-ink pb-4">
        <div className="eyebrow flex items-center gap-3">
          <span className="h-px w-8 bg-primary" /> SETTINGS / 07
        </div>
        <h1 className="mt-1.5 font-display text-3xl font-bold">تنظیمات سایت</h1>
      </div>

      <form onSubmit={submitStore} className="card-tech grid gap-3 p-4 sm:grid-cols-2">
        <h2 className="text-lg font-bold sm:col-span-2">اطلاعات فروشگاه</h2>
        <div>
          <Label htmlFor="st-name">نام فروشگاه</Label>
          <Input
            id="st-name"
            value={store.name}
            onChange={(e) => setStore({ ...store, name: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="st-tagline">شعار</Label>
          <Input
            id="st-tagline"
            value={store.tagline}
            onChange={(e) => setStore({ ...store, tagline: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="st-phone">تلفن</Label>
          <Input
            id="st-phone"
            dir="ltr"
            value={store.phone}
            onChange={(e) => setStore({ ...store, phone: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="st-email">ایمیل</Label>
          <Input
            id="st-email"
            dir="ltr"
            value={store.email}
            onChange={(e) => setStore({ ...store, email: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="st-tg">لینک تلگرام</Label>
          <Input
            id="st-tg"
            dir="ltr"
            value={store.telegram}
            onChange={(e) => setStore({ ...store, telegram: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="st-ig">لینک اینستاگرام</Label>
          <Input
            id="st-ig"
            dir="ltr"
            value={store.instagram}
            onChange={(e) => setStore({ ...store, instagram: e.target.value })}
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="st-addr">آدرس</Label>
          <Input
            id="st-addr"
            value={store.address}
            onChange={(e) => setStore({ ...store, address: e.target.value })}
          />
        </div>
        <Button disabled={saving !== null} className="rounded-none sm:col-span-2">
          {saving === "store" ? "در حال ذخیره…" : "ذخیره اطلاعات فروشگاه"}
        </Button>
      </form>

      <form onSubmit={submitAbout} className="card-tech grid gap-3 p-4">
        <h2 className="text-lg font-bold">صفحه درباره ما</h2>
        <div>
          <Label htmlFor="ab-title">عنوان</Label>
          <Input
            id="ab-title"
            value={about.title}
            onChange={(e) => setAbout({ ...about, title: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="ab-history">متن تاریخچه (هر خط یک پاراگراف)</Label>
          <Textarea
            id="ab-history"
            rows={4}
            value={historyText}
            onChange={(e) => setHistoryText(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="ab-customers">مشتریان ما (هر خط یک مورد)</Label>
          <Textarea
            id="ab-customers"
            rows={3}
            value={customersText}
            onChange={(e) => setCustomersText(e.target.value)}
          />
        </div>
        <Button disabled={saving !== null} className="rounded-none">
          {saving === "about" ? "در حال ذخیره…" : "ذخیره صفحه درباره ما"}
        </Button>
      </form>

      <div className="card-tech space-y-3 p-4">
        <h2 className="text-lg font-bold">درگاه پرداخت</h2>
        <label className="flex items-center justify-between gap-4 text-sm">
          <span>
            حالت آزمایشی زرین‌پال (Sandbox)
            <span className="block text-xs text-muted-foreground">
              برای دریافت پرداخت واقعی، این گزینه را خاموش کنید و شناسه پذیرنده را در تنظیمات سرور
              قرار دهید.
            </span>
          </span>
          <Switch
            checked={payment.zarinpal_sandbox !== false}
            disabled={saving !== null}
            onCheckedChange={(v) => savePayment({ ...payment, zarinpal_sandbox: v })}
          />
        </label>
        {payment.zarinpal_sandbox !== false ? (
          <p className="border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            فروشگاه در حالت آزمایشی است و پرداخت‌ها واقعی نیستند.
          </p>
        ) : (
          <p className="border border-success/30 bg-success/10 p-3 text-xs text-success">
            درگاه در حالت واقعی است.
          </p>
        )}
      </div>

      <form onSubmit={saveSmtp} className="card-tech grid gap-3 p-4 sm:grid-cols-2">
        <h2 className="text-lg font-bold sm:col-span-2">ایمیل (SMTP) برای بازیابی رمز</h2>
        <div>
          <Label htmlFor="smtp-host">سرور SMTP</Label>
          <Input
            id="smtp-host"
            dir="ltr"
            value={smtp.host}
            onChange={(e) => setSmtp({ ...smtp, host: e.target.value })}
            placeholder="smtp.example.com"
          />
        </div>
        <div>
          <Label htmlFor="smtp-port">پورت</Label>
          <Input
            id="smtp-port"
            dir="ltr"
            type="number"
            value={smtp.port}
            onChange={(e) => setSmtp({ ...smtp, port: Number(e.target.value) })}
          />
        </div>
        <div>
          <Label htmlFor="smtp-user">کاربر</Label>
          <Input
            id="smtp-user"
            dir="ltr"
            value={smtp.user}
            onChange={(e) => setSmtp({ ...smtp, user: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="smtp-pass">رمز عبور</Label>
          <Input
            id="smtp-pass"
            dir="ltr"
            type="password"
            value={smtp.password}
            onChange={(e) => setSmtp({ ...smtp, password: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="smtp-from">آدرس فرستنده</Label>
          <Input
            id="smtp-from"
            dir="ltr"
            value={smtp.from}
            onChange={(e) => setSmtp({ ...smtp, from: e.target.value })}
            placeholder="no-reply@example.com"
          />
        </div>
        <div className="flex items-center gap-2">
          <Switch checked={smtp.secure} onCheckedChange={(v) => setSmtp({ ...smtp, secure: v })} />
          <Label>SSL/TLS (secure)</Label>
        </div>
        <Button disabled={savingSmtp} className="rounded-none sm:col-span-2">
          {savingSmtp ? "در حال ذخیره…" : "ذخیره تنظیمات ایمیل"}
        </Button>
        <p className="text-xs text-muted-foreground sm:col-span-2">
          اگر تنظیمات ایمیل ذخیره نشده باشد، بازیابی رمز از طریق ایمیل غیرفعال است.
        </p>
      </form>

      <div className="card-tech space-y-4 p-4">
        <h2 className="text-lg font-bold">سوالات متداول</h2>
        <form onSubmit={addFaq} className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="faq-q">سوال جدید</Label>
            <Input
              id="faq-q"
              value={faqForm.question}
              onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="faq-a">پاسخ</Label>
            <Input
              id="faq-a"
              value={faqForm.answer}
              onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
            />
          </div>
          <Button className="rounded-none sm:col-span-2">افزودن سوال</Button>
        </form>
        <div className="space-y-2">
          {settings.data.faqs.map((f) =>
            editingFaq?.id === f.id ? (
              <form
                key={f.id}
                onSubmit={saveFaq}
                className="space-y-2 border border-ink/25 bg-background p-3"
              >
                <Input
                  aria-label="سوال"
                  value={editingFaq.question}
                  onChange={(e) => setEditingFaq({ ...editingFaq, question: e.target.value })}
                />
                <Textarea
                  aria-label="پاسخ"
                  rows={3}
                  value={editingFaq.answer}
                  onChange={(e) => setEditingFaq({ ...editingFaq, answer: e.target.value })}
                />
                <div className="flex gap-2">
                  <Button size="sm">ذخیره</Button>
                  <Button
                    size="sm"
                    type="button"
                    variant="ghost"
                    onClick={() => setEditingFaq(null)}
                  >
                    انصراف
                  </Button>
                </div>
              </form>
            ) : (
              <div
                key={f.id}
                className="flex flex-wrap items-start justify-between gap-3 border border-ink/20 bg-background p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">{f.question}</div>
                  <p className="mt-1 text-xs leading-6 text-muted-foreground">{f.answer}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    aria-label="نمایش در سایت"
                    checked={f.is_published}
                    onCheckedChange={(v) => toggleFaq(f.id, v)}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setEditingFaq({ id: f.id, question: f.question, answer: f.answer })
                    }
                  >
                    ویرایش
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => deleteFaq(f.id)}
                  >
                    حذف
                  </Button>
                </div>
              </div>
            ),
          )}
          {settings.data.faqs.length === 0 && (
            <p className="text-sm text-muted-foreground">سوالی ثبت نشده است.</p>
          )}
        </div>
      </div>
    </div>
  );
}
