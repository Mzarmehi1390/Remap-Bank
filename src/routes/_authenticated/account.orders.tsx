import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiListMyOrders } from "@/lib/api";
import { getDownloadUrl, startPayment } from "@/lib/orders.functions";
import { formatDate, formatToman, orderStatusLabel, toFa } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/account/orders")({ component: OrdersPage });

function OrdersPage() {
  const qc = useQueryClient();
  const dl = useServerFn(getDownloadUrl);
  const pay = useServerFn(startPayment);
  const { data, isLoading, error } = useQuery({
    queryKey: ["my-orders"],
    queryFn: apiListMyOrders,
  });

  async function download(id: string) {
    try {
      const r = await dl({ data: { orderItemId: id } });
      window.location.href = r.url;
      toast.success(`دانلود آغاز شد. ${toFa(r.remaining)} دانلود باقی‌مانده`);
      qc.invalidateQueries({ queryKey: ["my-orders"] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function retry(orderId: string) {
    try {
      const r = await pay({ data: { orderId } });
      if (r.alreadyPaid) {
        toast.info("این سفارش قبلاً پرداخت شده است");
        qc.invalidateQueries({ queryKey: ["my-orders"] });
        return;
      }
      if (r.redirectUrl) window.location.href = r.redirectUrl;
      else toast.error("شروع پرداخت ناموفق بود. دوباره تلاش کنید.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (isLoading)
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-32 rounded-none" />
        ))}
      </div>
    );
  if (error) return <p className="text-destructive">بارگذاری سفارش‌ها ناموفق بود.</p>;
  if (!data?.length)
    return (
      <div className="card-tech flex flex-col items-center gap-3 p-12 text-center text-muted-foreground">
        <span className="eyebrow">ORDERS / 00</span>
        <p>هنوز سفارشی ثبت نکرده‌اید.</p>
        <Link to="/shop" search={{}} className="text-primary underline underline-offset-4">
          رفتن به فروشگاه
        </Link>
      </div>
    );

  return (
    <div className="space-y-4">
      {data.map((o) => (
        <div key={o.id} className="card-tech">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface/60 px-5 py-3">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[10px] tracking-widest text-muted-foreground">
                ORDER
              </span>
              <span className="font-display font-bold num">#{toFa(o.order_number)}</span>
            </div>
            <Badge variant={o.status === "paid" ? "default" : "secondary"} className="rounded-none">
              {orderStatusLabel[o.status]}
            </Badge>
          </div>
          <div className="px-5 py-3">
            <div className="font-mono text-[11px] text-muted-foreground">
              {formatDate(o.created_at)} — مبلغ:{" "}
              <span className="text-ink">{formatToman(o.total)}</span>
            </div>
            <ul className="mt-3 divide-y divide-border">
              {o.items.map((it) => {
                const expired =
                  it.download_expires_at && new Date(it.download_expires_at).getTime() < Date.now();
                const left = it.download_limit - it.download_count;
                return (
                  <li
                    key={it.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div>
                      <div className="font-semibold">{it.title}</div>
                      {o.status === "paid" && (
                        <div className="mt-1 font-mono text-[11px] text-muted-foreground">
                          {toFa(left)} دانلود باقی‌مانده — مهلت تا{" "}
                          {formatDate(it.download_expires_at, false)}
                        </div>
                      )}
                    </div>
                    {o.status === "paid" && (
                      <Button
                        size="sm"
                        className="rounded-none"
                        disabled={!!expired || left <= 0}
                        onClick={() => download(it.id)}
                      >
                        <Download className="size-4" /> دانلود
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
            {o.status === "pending_payment" && (
              <Button
                size="sm"
                variant="outline"
                className="mt-2 rounded-none border-ink"
                onClick={() => retry(o.id)}
              >
                پرداخت سفارش
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
