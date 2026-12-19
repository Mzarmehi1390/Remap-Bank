import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { productSchema } from "@/lib/validation";
import { formatNumber, formatToman } from "@/lib/format";
import { adminDeleteProductFile } from "@/lib/orders.functions";

export const Route = createFileRoute("/_authenticated/admin/products")({
  component: AdminProducts,
});

type Form = {
  id?: string;
  title: string;
  slug: string;
  description: string;
  category_id: string;
  brand_id: string;
  model: string;
  vehicle: string;
  group_slugs: string[];
  price: string;
  compare_at_price: string;
  stock: string;
  status: "draft" | "published" | "archived";
  is_featured: boolean;
  download_limit: string;
  download_days: string;
  image_path?: string | null;
  file_path?: string | null;
  file_name?: string | null;
};
const empty: Form = {
  title: "",
  slug: "",
  description: "",
  category_id: "",
  brand_id: "",
  model: "",
  vehicle: "",
  group_slugs: [],
  price: "",
  compare_at_price: "",
  stock: "",
  status: "draft",
  is_featured: false,
  download_limit: "5",
  download_days: "30",
};
const sel = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";
const statusFa = { draft: "پیش‌نویس", published: "منتشر شده", archived: "بایگانی" } as const;

function AdminProducts() {
  const qc = useQueryClient();
  const delFile = useServerFn(adminDeleteProductFile);
  const [q, setQ] = useState("");
  const [f, setF] = useState<Form | null>(null);
  const [imgFile, setImgFile] = useState<File | null>(null);
  const [dataFile, setDataFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const meta = useQuery({
    queryKey: ["admin-meta"],
    queryFn: async () => {
      const [c, b, g] = await Promise.all([
        supabase.from("categories").select("id,name").order("sort_order"),
        supabase.from("brands").select("id,name").order("sort_order"),
        supabase.from("product_groups").select("slug,label").order("sort_order"),
      ]);
      return { cats: c.data ?? [], brands: b.data ?? [], groups: g.data ?? [] };
    },
  });
  const list = useQuery({
    queryKey: ["admin-products", q],
    queryFn: async () => {
      let r = supabase
        .from("products")
        .select("id,title,slug,price,status,stock,sold_count,is_featured,file_path")
        .order("created_at", { ascending: false })
        .limit(200);
      const safe = q
        .trim()
        .replace(/[%_,()*\\]/g, " ")
        .trim();
      if (safe) r = r.ilike("title", `%${safe}%`);
      const { data, error } = await r;
      if (error) throw error;
      return data;
    },
  });

  async function edit(id: string): Promise<void> {
    const { data, error } = await supabase.from("products").select("*").eq("id", id).single();
    if (error || !data) return void toast.error("بارگذاری محصول ناموفق بود");
    setImgFile(null);
    setDataFile(null);
    setF({
      id: data.id,
      title: data.title,
      slug: data.slug,
      description: data.description ?? "",
      category_id: data.category_id,
      brand_id: data.brand_id,
      model: data.model ?? "",
      vehicle: data.vehicle ?? "",
      group_slugs: data.group_slugs ?? [],
      price: String(data.price),
      compare_at_price: data.compare_at_price != null ? String(data.compare_at_price) : "",
      stock: data.stock != null ? String(data.stock) : "",
      status: data.status,
      is_featured: data.is_featured,
      download_limit: String(data.download_limit),
      download_days: String(data.download_days),
      image_path: data.image_path,
      file_path: data.file_path,
      file_name: data.file_name,
    });
  }

  async function save(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!f) return;
    const p = productSchema.safeParse({
      ...f,
      compare_at_price: f.compare_at_price || null,
      stock: f.stock || null,
    });
    if (!p.success) return void toast.error(p.error.issues[0]?.message ?? "اطلاعات نامعتبر");
    if (imgFile && imgFile.size > 5 * 1024 * 1024)
      return void toast.error("حجم تصویر حداکثر ۵ مگابایت");
    if (dataFile && dataFile.size > 50 * 1024 * 1024)
      return void toast.error("حجم فایل حداکثر ۵۰ مگابایت");
    setSaving(true);
    try {
      const row = {
        ...p.data,
        description: p.data.description || null,
        model: p.data.model || null,
        vehicle: p.data.vehicle || null,
        compare_at_price: p.data.compare_at_price ?? null,
        stock: p.data.stock ?? null,
      };
      let id = f.id;
      if (id) {
        const { error } = await supabase.from("products").update(row).eq("id", id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("products").insert(row).select("id").single();
        if (error) throw error;
        id = data.id;
      }
      const upd: {
        image_path?: string;
        file_path?: string;
        file_name?: string;
        file_size?: number;
      } = {};
      if (imgFile) {
        const path = `${id}/${Date.now()}.${imgFile.name.split(".").pop()?.toLowerCase() || "jpg"}`;
        const { error } = await supabase.storage
          .from("product-images")
          .upload(path, imgFile, { upsert: true, contentType: imgFile.type });
        if (error) throw error;
        if (f.image_path) await supabase.storage.from("product-images").remove([f.image_path]);
        upd.image_path = path;
      }
      if (dataFile) {
        const safe = dataFile.name.replace(/[^\w.-]/g, "_");
        const path = `${id}/${Date.now()}-${safe}`;
        const { error } = await supabase.storage
          .from("product-files")
          .upload(path, dataFile, { upsert: true });
        if (error) throw error;
        if (f.file_path) await supabase.storage.from("product-files").remove([f.file_path]);
        Object.assign(upd, { file_path: path, file_name: dataFile.name, file_size: dataFile.size });
      }
      if (Object.keys(upd).length) {
        const { error } = await supabase.from("products").update(upd).eq("id", id!);
        if (error) throw error;
      }
      toast.success("محصول ذخیره شد");
      setF(null);
      qc.invalidateQueries({ queryKey: ["admin-products"] });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      toast.error(code === "23505" ? "این اسلاگ قبلاً استفاده شده" : "ذخیره ناموفق بود");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("حذف محصول؟ اگر در سفارشی استفاده شده باشد، بایگانی می‌شود.")) return;
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) {
      await supabase.from("products").update({ status: "archived" }).eq("id", id);
      toast.info("محصول در سفارش‌ها استفاده شده و بایگانی شد");
    } else toast.success("حذف شد");
    qc.invalidateQueries({ queryKey: ["admin-products"] });
  }

  async function removeAsset(kind: "file" | "image") {
    if (!f?.id) return;
    try {
      await delFile({ data: { productId: f.id, kind } });
      setF({
        ...f,
        ...(kind === "file" ? { file_path: null, file_name: null } : { image_path: null }),
      });
      toast.success("حذف شد");
    } catch {
      toast.error("حذف ناموفق بود");
    }
  }

  if (f) {
    const set = (k: keyof Form, v: unknown) => setF({ ...f, [k]: v } as Form);
    return (
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">{f.id ? "ویرایش محصول" : "محصول جدید"}</h1>
          <Button type="button" variant="ghost" onClick={() => setF(null)}>
            انصراف
          </Button>
        </div>
        <div className="card-tech grid gap-3 p-4 sm:grid-cols-2">
          <div>
            <Label>عنوان</Label>
            <Input value={f.title} onChange={(e) => set("title", e.target.value)} />
          </div>
          <div>
            <Label>اسلاگ (آدرس)</Label>
            <Input
              dir="ltr"
              value={f.slug}
              onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"))}
            />
          </div>
          <div className="sm:col-span-2">
            <Label>توضیحات</Label>
            <Textarea
              rows={4}
              value={f.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </div>
          <div>
            <Label>دسته‌بندی</Label>
            <select
              className={sel}
              value={f.category_id}
              onChange={(e) => set("category_id", e.target.value)}
            >
              <option value="">انتخاب…</option>
              {meta.data?.cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label>برند ECU</Label>
            <select
              className={sel}
              value={f.brand_id}
              onChange={(e) => set("brand_id", e.target.value)}
            >
              <option value="">انتخاب…</option>
              {meta.data?.brands.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label>مدل ECU</Label>
            <Input dir="ltr" value={f.model} onChange={(e) => set("model", e.target.value)} />
          </div>
          <div>
            <Label>خودرو</Label>
            <Input value={f.vehicle} onChange={(e) => set("vehicle", e.target.value)} />
          </div>
          <div>
            <Label>قیمت (تومان)</Label>
            <Input type="number" value={f.price} onChange={(e) => set("price", e.target.value)} />
          </div>
          <div>
            <Label>قیمت قبل از تخفیف</Label>
            <Input
              type="number"
              value={f.compare_at_price}
              onChange={(e) => set("compare_at_price", e.target.value)}
            />
          </div>
          <div>
            <Label>موجودی (خالی = نامحدود)</Label>
            <Input type="number" value={f.stock} onChange={(e) => set("stock", e.target.value)} />
          </div>
          <div>
            <Label>وضعیت</Label>
            <select
              className={sel}
              value={f.status}
              onChange={(e) => set("status", e.target.value)}
            >
              {Object.entries(statusFa).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label>سقف دفعات دانلود</Label>
            <Input
              type="number"
              value={f.download_limit}
              onChange={(e) => set("download_limit", e.target.value)}
            />
          </div>
          <div>
            <Label>مهلت دانلود (روز)</Label>
            <Input
              type="number"
              value={f.download_days}
              onChange={(e) => set("download_days", e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={f.is_featured} onCheckedChange={(v) => set("is_featured", v)} /> محصول
            ویژه
          </label>
          <div className="sm:col-span-2">
            <Label>گروه‌های خودرو</Label>
            <div className="mt-2 flex flex-wrap gap-2">
              {meta.data?.groups.map((g) => {
                const on = f.group_slugs.includes(g.slug);
                return (
                  <button
                    type="button"
                    key={g.slug}
                    onClick={() =>
                      set(
                        "group_slugs",
                        on ? f.group_slugs.filter((s) => s !== g.slug) : [...f.group_slugs, g.slug],
                      )
                    }
                    className={`rounded-full border px-3 py-1 text-xs ${on ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <Label>تصویر (حداکثر ۵MB)</Label>
            <Input
              type="file"
              accept="image/*"
              onChange={(e) => setImgFile(e.target.files?.[0] ?? null)}
            />
            {f.image_path && (
              <p className="mt-1 text-xs text-muted-foreground">
                تصویر فعلی موجود است{" "}
                <button
                  type="button"
                  className="text-destructive"
                  onClick={() => removeAsset("image")}
                >
                  حذف
                </button>
              </p>
            )}
          </div>
          <div>
            <Label>فایل محصول (حداکثر ۵۰MB)</Label>
            <Input type="file" onChange={(e) => setDataFile(e.target.files?.[0] ?? null)} />
            {f.file_path && (
              <p className="mt-1 text-xs text-muted-foreground" dir="ltr">
                {f.file_name}{" "}
                <button
                  type="button"
                  className="text-destructive"
                  onClick={() => removeAsset("file")}
                >
                  حذف
                </button>
              </p>
            )}
          </div>
        </div>
        <Button disabled={saving} className="w-full">
          {saving ? "در حال ذخیره…" : "ذخیره محصول"}
        </Button>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">محصولات</h1>
        <div className="flex gap-2">
          <Input
            placeholder="جستجوی عنوان…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-56"
          />
          <Button
            onClick={() => {
              setImgFile(null);
              setDataFile(null);
              setF({ ...empty });
            }}
          >
            محصول جدید
          </Button>
        </div>
      </div>
      {list.isLoading ? (
        <Skeleton className="h-60" />
      ) : list.error ? (
        <p className="text-destructive">خطا در بارگذاری</p>
      ) : (
        <div className="card-tech overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground">
              <tr>
                <th className="p-3 text-right">عنوان</th>
                <th className="text-right">قیمت</th>
                <th className="text-right">وضعیت</th>
                <th className="text-right">موجودی</th>
                <th className="text-right">فروش</th>
                <th className="text-right">فایل</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.data?.map((p) => (
                <tr key={p.id} className="border-t border-border">
                  <td className="p-3">
                    {p.title}
                    {p.is_featured && <span className="mr-2 text-xs text-primary">★</span>}
                  </td>
                  <td>{formatToman(p.price)}</td>
                  <td>{statusFa[p.status]}</td>
                  <td>{p.stock == null ? "∞" : formatNumber(p.stock)}</td>
                  <td>{formatNumber(p.sold_count)}</td>
                  <td>{p.file_path ? "✓" : <span className="text-destructive">ندارد</span>}</td>
                  <td className="whitespace-nowrap">
                    <Button size="sm" variant="ghost" onClick={() => edit(p.id)}>
                      ویرایش
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => remove(p.id)}>
                      حذف
                    </Button>
                  </td>
                </tr>
              ))}
              {!list.data?.length && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-muted-foreground">
                    محصولی یافت نشد
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
