import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { adminUpdateOrder } from "@/lib/orders.functions";
import { formatDate, formatToman, orderStatusLabel, toFa } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/orders")({ component: AdminOrders });

type Status = "all" | "pending_payment" | "paid" | "cancelled" | "failed";

function AdminOrders() {
  const qc = useQueryClient();
  const update = useServerFn(adminUpdateOrder);
  const [status, setStatus] = useState<Status>("all");
  const [q, setQ] = useState("");
  const { data, isLoading } = useQuery({
    queryKey: ["admin-orders", status, q],
    queryFn: async () => {
      let query = supabase
        .from("orders")
        .select(
          "id, order_number, status, total, discount, coupon_code, customer_name, customer_mobile, customer_email, created_at, admin_note, items:order_items(id, title, unit_price, download_count, download_limit)",
        )
        .order("created_at", { ascending: false })
        .limit(100);
      if (status !== "all") query = query.eq("status", status);
      const s = q.trim();
      const safe = s.replace(/[%_,()*\\]/g, " ").trim();
      if (safe)
        query = /^\d+$/.test(safe)
          ? query.eq("order_number", Number(safe))
          : query.or(`customer_name.ilike.%${safe}%,customer_mobile.ilike.%${safe}%`);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });

  async function act(orderId: string, action: "cancel" | "mark_paid" | "reset_downloads") {
    const labels = {
      cancel: "لغو سفارش",
      mark_paid: "ثبت پرداخت دستی",
      reset_downloads: "بازنشانی دانلودها",
    };
    if (!confirm(`${labels[action]}؟`)) return;
    try {
      await update({ data: { orderId, action } });
      toast.success("انجام شد");
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">سفارش‌ها</h1>
      <div className="flex flex-wrap gap-2">
        <Input
          placeholder="شماره سفارش، نام یا موبایل"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-xs"
        />
        {(["all", "pending_payment", "paid", "cancelled", "failed"] as Status[]).map((s) => (
          <Button
            key={s}
            size="sm"
            variant={status === s ? "default" : "outline"}
            onClick={() => setStatus(s)}
          >
            {s === "all" ? "همه" : orderStatusLabel[s]}
          </Button>
        ))}
      </div>
      {isLoading ? (
        <Skeleton className="h-64" />
      ) : !data?.length ? (
        <p className="text-muted-foreground">سفارشی یافت نشد.</p>
      ) : (
        <div className="space-y-3">
          {data.map((o) => (
            <details key={o.id} className="card-tech p-4">
              <summary className="flex cursor-pointer flex-wrap items-center gap-3 text-sm">
                <b>#{toFa(o.order_number)}</b>
                <span>{o.customer_name}</span>
                <span dir="ltr">{o.customer_mobile}</span>
                <span>{formatToman(o.total)}</span>
                <Badge variant={o.status === "paid" ? "default" : "secondary"}>
                  {orderStatusLabel[o.status]}
                </Badge>
                <span className="text-xs text-muted-foreground">{formatDate(o.created_at)}</span>
              </summary>
              <div className="mt-3 space-y-2 text-sm">
                {o.customer_email && <div>ایمیل: {o.customer_email}</div>}
                {o.coupon_code && (
                  <div>
                    کد تخفیف: {o.coupon_code} ({formatToman(o.discount)})
                  </div>
                )}
                {o.admin_note && <div>یادداشت: {o.admin_note}</div>}
                <ul className="list-disc pr-5">
                  {o.items.map((i) => (
                    <li key={i.id}>
                      {i.title} — {formatToman(i.unit_price)} — دانلود {toFa(i.download_count)}/
                      {toFa(i.download_limit)}
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2 pt-2">
                  {o.status !== "paid" && (
                    <Button size="sm" onClick={() => act(o.id, "mark_paid")}>
                      ثبت پرداخت دستی
                    </Button>
                  )}
                  {o.status !== "paid" && o.status !== "cancelled" && (
                    <Button size="sm" variant="destructive" onClick={() => act(o.id, "cancel")}>
                      لغو
                    </Button>
                  )}
                  {o.status === "paid" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => act(o.id, "reset_downloads")}
                    >
                      بازنشانی دانلودها
                    </Button>
                  )}
                </div>
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
