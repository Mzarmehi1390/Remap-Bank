import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { adminUpdateOrder } from "@/lib/orders.functions";
import { apiAdminListOrders } from "@/lib/api";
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
    queryFn: () => apiAdminListOrders(status, q),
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
    <div className="space-y-5">
      <div className="border-b-2 border-ink pb-4">
        <div className="eyebrow flex items-center gap-3">
          <span className="h-px w-8 bg-primary" /> ORDERS / 03
        </div>
        <h1 className="mt-1.5 font-display text-3xl font-bold">سفارش‌ها</h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="جستجوی سفارش"
          placeholder="شماره سفارش، نام یا موبایل"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="max-w-xs rounded-none border-ink/40 bg-card"
        />
        {(["all", "pending_payment", "paid", "cancelled", "failed"] as Status[]).map((s) => (
          <Button
            key={s}
            size="sm"
            variant={status === s ? "default" : "outline"}
            className="rounded-none border-ink/40"
            onClick={() => setStatus(s)}
          >
            {s === "all" ? "همه" : orderStatusLabel[s]}
          </Button>
        ))}
      </div>
      {isLoading ? (
        <Skeleton className="h-64 rounded-none" />
      ) : !data?.length ? (
        <div className="card-tech p-8 text-center text-muted-foreground">سفارشی یافت نشد.</div>
      ) : (
        <div className="space-y-3">
          {data.map((o) => (
            <details key={o.id} className="card-tech group p-4 open:border-ink">
              <summary className="flex cursor-pointer flex-wrap items-center gap-3 text-sm [&::-webkit-details-marker]:hidden">
                <span className="grid size-7 place-items-center border border-ink font-mono text-xs group-open:bg-ink group-open:text-paper">
                  +
                </span>
                <b className="font-mono">#{toFa(o.order_number)}</b>
                <span>{o.customer_name}</span>
                <span dir="ltr" className="font-mono text-xs text-muted-foreground">
                  {o.customer_mobile}
                </span>
                <span className="num">{formatToman(o.total)}</span>
                <Badge
                  variant={o.status === "paid" ? "default" : "secondary"}
                  className="rounded-none"
                >
                  {orderStatusLabel[o.status]}
                </Badge>
                <span className="text-xs text-muted-foreground">{formatDate(o.created_at)}</span>
              </summary>
              <div className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
                {o.customer_email && (
                  <div>
                    <span className="eyebrow me-2">EMAIL</span>
                    <span dir="ltr">{o.customer_email}</span>
                  </div>
                )}
                {o.coupon_code && (
                  <div>
                    کد تخفیف: <span className="font-mono">{o.coupon_code}</span> (
                    {formatToman(o.discount)})
                  </div>
                )}
                {o.admin_note && <div>یادداشت: {o.admin_note}</div>}
                <ul className="mt-3 divide-y divide-border border-y border-border">
                  {o.items.map((i) => (
                    <li
                      key={i.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <span>{i.title}</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {formatToman(i.unit_price)} — دانلود {toFa(i.download_count)}/
                        {toFa(i.download_limit)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2 pt-2">
                  {o.status !== "paid" && (
                    <Button
                      size="sm"
                      className="rounded-none"
                      onClick={() => act(o.id, "mark_paid")}
                    >
                      ثبت پرداخت دستی
                    </Button>
                  )}
                  {o.status !== "paid" && o.status !== "cancelled" && (
                    <Button
                      size="sm"
                      variant="destructive"
                      className="rounded-none"
                      onClick={() => act(o.id, "cancel")}
                    >
                      لغو
                    </Button>
                  )}
                  {o.status === "paid" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-none border-ink"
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
