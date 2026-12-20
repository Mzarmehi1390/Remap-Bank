import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { couponSchema } from "@/lib/validation";
import {
  apiAdminCreateCoupon,
  apiAdminDeleteCoupon,
  apiAdminListCoupons,
  apiAdminToggleCoupon,
} from "@/lib/api";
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
    queryFn: apiAdminListCoupons,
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
    try {
      await apiAdminCreateCoupon({
        ...p.data,
        max_uses: p.data.max_uses ?? null,
        starts_at: p.data.starts_at ?? null,
        expires_at: p.data.expires_at ?? null,
      });
    } catch (e) {
      return void toast.error((e as Error).message || "ثبت ناموفق بود");
    }
    toast.success("کد تخفیف ایجاد شد");
    setF(empty);
    qc.invalidateQueries({ queryKey: ["admin-coupons"] });
  }
  async function toggle(id: string, is_active: boolean) {
    try {
      await apiAdminToggleCoupon(id, is_active);
    } catch {
      toast.error("تغییر وضعیت ناموفق بود");
    }
    qc.invalidateQueries({ queryKey: ["admin-coupons"] });
  }
  async function del(id: string): Promise<void> {
    if (!confirm("حذف کد؟")) return;
    try {
      await apiAdminDeleteCoupon(id);
    } catch (e) {
      return void toast.error((e as Error).message || "حذف ناموفق بود");
    }
    qc.invalidateQueries({ queryKey: ["admin-coupons"] });
  }

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-ink pb-4">
        <div className="eyebrow flex items-center gap-3">
          <span className="h-px w-8 bg-primary" /> COUPONS / 05
        </div>
        <h1 className="mt-1.5 font-display text-3xl font-bold">کدهای تخفیف</h1>
      </div>
      <form onSubmit={create} className="card-tech grid gap-3 p-4 sm:grid-cols-3 lg:grid-cols-6">
        <div>
          <Label htmlFor="cp-code">کد</Label>
          <Input
            id="cp-code"
            dir="ltr"
            className="rounded-none border-ink/40 bg-background font-mono"
            value={f.code}
            onChange={(e) => setF({ ...f, code: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="cp-type">نوع</Label>
          <select
            id="cp-type"
            className="h-9 w-full rounded-none border border-ink/40 bg-background px-2 text-sm"
            value={f.type}
            onChange={(e) => setF({ ...f, type: e.target.value })}
          >
            <option value="percent">درصدی</option>
            <option value="fixed">مبلغ ثابت (تومان)</option>
          </select>
        </div>
        <div>
          <Label htmlFor="cp-value">مقدار</Label>
          <Input
            id="cp-value"
            type="number"
            value={f.value}
            onChange={(e) => setF({ ...f, value: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="cp-min">حداقل خرید</Label>
          <Input
            id="cp-min"
            type="number"
            value={f.min_total}
            onChange={(e) => setF({ ...f, min_total: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="cp-max">سقف استفاده</Label>
          <Input
            id="cp-max"
            type="number"
            value={f.max_uses}
            onChange={(e) => setF({ ...f, max_uses: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="cp-exp">انقضا</Label>
          <Input
            id="cp-exp"
            type="date"
            value={f.expires_at}
            onChange={(e) => setF({ ...f, expires_at: e.target.value })}
          />
        </div>
        <Button className="rounded-none sm:col-span-3 lg:col-span-6">افزودن کد</Button>
      </form>
      {isLoading ? (
        <Skeleton className="h-40 rounded-none" />
      ) : (
        <div className="card-tech overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-ink/30 font-mono text-[11px] text-muted-foreground">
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
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-none text-destructive hover:text-destructive"
                      onClick={() => del(c.id)}
                    >
                      حذف
                    </Button>
                  </td>
                </tr>
              ))}
              {!data?.length && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-muted-foreground">
                    کد تخفیفی ثبت نشده است.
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
