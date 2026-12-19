import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { couponSchema } from "@/lib/validation";
import { formatDate, formatNumber, formatToman, toFa } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/coupons")({ component: AdminCoupons });

const empty = {
  code: "",
  type: "percent",
  value: "",
  min_total: "0",
  max_uses: "",
  expires_at: "",
  is_active: true,
};

function AdminCoupons() {
  const qc = useQueryClient();
  const [f, setF] = useState<typeof empty>(empty);
  const { data, isLoading } = useQuery({
    queryKey: ["admin-coupons"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("coupons")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  async function create(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const p = couponSchema.safeParse({
      ...f,
      max_uses: f.max_uses || null,
      expires_at: f.expires_at ? new Date(f.expires_at).toISOString() : null,
    });
    if (!p.success) return void toast.error(p.error.issues[0]?.message ?? "نامعتبر");
    if (p.data.type === "percent" && p.data.value > 100)
      return void toast.error("درصد حداکثر ۱۰۰ است");
    const { error } = await supabase.from("coupons").insert({
      ...p.data,
      max_uses: p.data.max_uses ?? null,
      starts_at: p.data.starts_at ?? null,
      expires_at: p.data.expires_at ?? null,
    });
    if (error)
      return void toast.error(error.code === "23505" ? "این کد قبلاً وجود دارد" : "ثبت ناموفق بود");
    toast.success("کد تخفیف ایجاد شد");
    setF(empty);
    qc.invalidateQueries({ queryKey: ["admin-coupons"] });
  }
  async function toggle(id: string, is_active: boolean) {
    await supabase.from("coupons").update({ is_active }).eq("id", id);
    qc.invalidateQueries({ queryKey: ["admin-coupons"] });
  }
  async function del(id: string): Promise<void> {
    if (!confirm("حذف کد؟")) return;
    const { error } = await supabase.from("coupons").delete().eq("id", id);
    if (error) return void toast.error("کدی که در سفارش استفاده شده قابل حذف نیست؛ غیرفعالش کنید.");
    qc.invalidateQueries({ queryKey: ["admin-coupons"] });
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">کدهای تخفیف</h1>
      <form onSubmit={create} className="card-tech grid gap-3 p-4 sm:grid-cols-3 lg:grid-cols-6">
        <div>
          <Label>کد</Label>
          <Input dir="ltr" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
        </div>
        <div>
          <Label>نوع</Label>
          <select
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
            value={f.type}
            onChange={(e) => setF({ ...f, type: e.target.value })}
          >
            <option value="percent">درصدی</option>
            <option value="fixed">مبلغ ثابت (تومان)</option>
          </select>
        </div>
        <div>
          <Label>مقدار</Label>
          <Input
            type="number"
            value={f.value}
            onChange={(e) => setF({ ...f, value: e.target.value })}
          />
        </div>
        <div>
          <Label>حداقل خرید</Label>
          <Input
            type="number"
            value={f.min_total}
            onChange={(e) => setF({ ...f, min_total: e.target.value })}
          />
        </div>
        <div>
          <Label>سقف استفاده</Label>
          <Input
            type="number"
            value={f.max_uses}
            onChange={(e) => setF({ ...f, max_uses: e.target.value })}
          />
        </div>
        <div>
          <Label>انقضا</Label>
          <Input
            type="date"
            value={f.expires_at}
            onChange={(e) => setF({ ...f, expires_at: e.target.value })}
          />
        </div>
        <Button className="sm:col-span-3 lg:col-span-6">افزودن کد</Button>
      </form>
      {isLoading ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="card-tech overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground">
              <tr>
                <th className="p-3 text-right">کد</th>
                <th className="text-right">تخفیف</th>
                <th className="text-right">حداقل</th>
                <th className="text-right">استفاده</th>
                <th className="text-right">انقضا</th>
                <th className="text-right">فعال</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data?.map((c) => (
                <tr key={c.id} className="border-t border-border">
                  <td className="p-3 font-mono">{c.code}</td>
                  <td>{c.type === "percent" ? `${toFa(c.value)}٪` : formatToman(c.value)}</td>
                  <td>{formatToman(c.min_total)}</td>
                  <td>
                    {formatNumber(c.used_count)}
                    {c.max_uses ? ` / ${formatNumber(c.max_uses)}` : ""}
                  </td>
                  <td className="text-xs">{formatDate(c.expires_at, false)}</td>
                  <td>
                    <Switch checked={c.is_active} onCheckedChange={(v) => toggle(c.id, v)} />
                  </td>
                  <td>
                    <Button size="sm" variant="ghost" onClick={() => del(c.id)}>
                      حذف
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
