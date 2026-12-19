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
import { supabase } from "@/integrations/supabase/client";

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
type Faq = {
  id: string;
  question: string;
  answer: string;
  sort_order: number;
  is_published: boolean;
};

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
  const [saving, setSaving] = useState<"store" | "about" | "payment" | null>(null);
  const [faqForm, setFaqForm] = useState({ question: "", answer: "" });
  const [editingFaq, setEditingFaq] = useState<{
    id: string;
    question: string;
    answer: string;
  } | null>(null);

  const settings = useQuery({
    queryKey: ["admin-settings"],
    queryFn: async () => {
      const [s, f] = await Promise.all([
        supabase.from("site_settings").select("key,value").in("key", ["store", "about", "payment"]),
        supabase
          .from("faqs")
          .select("id,question,answer,sort_order,is_published")
          .order("sort_order")
          .order("created_at"),
      ]);
      if (s.error) throw s.error;
      if (f.error) throw f.error;
      return { settings: s.data, faqs: f.data as Faq[] };
    },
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
  }, [settings.data]);

  async function saveSetting(
    key: "store" | "about" | "payment",
    value: unknown,
    kind: "store" | "about" | "payment",
  ) {
    setSaving(kind);
    const { error } = await supabase
      .from("site_settings")
      .upsert(
        { key, value: value as never, updated_at: new Date().toISOString() },
        { onConflict: "key" },
      );
    setSaving(null);
    if (error) return void toast.error("ذخیره تنظیمات ناموفق بود");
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

  async function addFaq(e: FormEvent) {
    e.preventDefault();
    const question = faqForm.question.trim();
    const answer = faqForm.answer.trim();
    if (question.length < 3) return void toast.error("سوال را وارد کنید");
    if (answer.length < 3) return void toast.error("پاسخ را وارد کنید");
    const maxOrder = Math.max(0, ...(settings.data?.faqs ?? []).map((f) => f.sort_order));
    const { error } = await supabase
      .from("faqs")
      .insert({ question, answer, sort_order: maxOrder + 1, is_published: true });
    if (error) return void toast.error("ثبت سوال ناموفق بود");
    toast.success("سوال متداول اضافه شد");
    setFaqForm({ question: "", answer: "" });
    qc.invalidateQueries({ queryKey: ["admin-settings"] });
  }

  async function saveFaq(e: FormEvent) {
    e.preventDefault();
    if (!editingFaq) return;
    if (editingFaq.question.trim().length < 3 || editingFaq.answer.trim().length < 3)
      return void toast.error("سوال و پاسخ را کامل وارد کنید");
    const { error } = await supabase
      .from("faqs")
      .update({ question: editingFaq.question.trim(), answer: editingFaq.answer.trim() })
      .eq("id", editingFaq.id);
    if (error) return void toast.error("ذخیره ناموفق بود");
    toast.success("سوال متداول ذخیره شد");
    setEditingFaq(null);
    qc.invalidateQueries({ queryKey: ["admin-settings"] });
  }

  async function toggleFaq(id: string, is_published: boolean) {
    const { error } = await supabase.from("faqs").update({ is_published }).eq("id", id);
    if (error) return void toast.error("تغییر وضعیت ناموفق بود");
    qc.invalidateQueries({ queryKey: ["admin-settings"] });
  }

  async function deleteFaq(id: string) {
    if (!confirm("حذف این سوال؟")) return;
    const { error } = await supabase.from("faqs").delete().eq("id", id);
    if (error) return void toast.error("حذف ناموفق بود");
    toast.success("حذف شد");
    qc.invalidateQueries({ queryKey: ["admin-settings"] });
  }

  if (settings.isLoading) return <Skeleton className="h-96" />;
  if (settings.isError || !settings.data)
    return <p className="text-destructive">بارگذاری تنظیمات ناموفق بود.</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">تنظیمات سایت</h1>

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
        <Button disabled={saving !== null} className="sm:col-span-2">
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
        <Button disabled={saving !== null}>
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
          <p className="rounded-lg bg-destructive/10 p-3 text-xs text-destructive">
            فروشگاه در حالت آزمایشی است و پرداخت‌ها واقعی نیستند.
          </p>
        ) : (
          <p className="rounded-lg bg-success/10 p-3 text-xs text-success">
            درگاه در حالت واقعی است.
          </p>
        )}
      </div>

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
          <Button className="sm:col-span-2">افزودن سوال</Button>
        </form>
        <div className="space-y-2">
          {settings.data.faqs.map((f) =>
            editingFaq?.id === f.id ? (
              <form key={f.id} onSubmit={saveFaq} className="space-y-2 rounded-lg border p-3">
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
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border p-3"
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
