import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { getDownloadUrl, startPayment } from "@/lib/orders.functions";
import { formatDate, formatToman, orderStatusLabel, toFa } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/account/orders")({ component: OrdersPage });

function OrdersPage() {
  const qc = useQueryClient();
  const dl = useServerFn(getDownloadUrl);
  const pay = useServerFn(startPayment);
  const { data, isLoading, error } = useQuery({
    queryKey: ["my-orders"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select(
          "id, order_number, status, total, discount, created_at, items:order_items(id, title, unit_price, download_count, download_limit, download_expires_at)",
        )
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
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
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
    );
  if (error) return <p className="text-destructive">بارگذاری سفارش‌ها ناموفق بود.</p>;
  if (!data?.length)
    return (
      <div className="py-12 text-center text-muted-foreground">
        هنوز سفارشی ثبت نکرده‌اید.{" "}
        <Link to="/shop" search={{}} className="text-primary">
          رفتن به فروشگاه
        </Link>
      </div>
    );

  return (
    <div className="space-y-4">
      {data.map((o) => (
        <div key={o.id} className="card-tech p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="font-bold">سفارش #{toFa(o.order_number)}</div>
            <Badge variant={o.status === "paid" ? "default" : "secondary"}>
              {orderStatusLabel[o.status]}
            </Badge>
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {formatDate(o.created_at)} — مبلغ: {formatToman(o.total)}
          </div>
          <ul className="mt-4 divide-y divide-border">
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
                    <div>{it.title}</div>
                    {o.status === "paid" && (
                      <div className="text-xs text-muted-foreground">
                        {toFa(left)} دانلود باقی‌مانده — مهلت تا{" "}
                        {formatDate(it.download_expires_at, false)}
                      </div>
                    )}
                  </div>
                  {o.status === "paid" && (
                    <Button
                      size="sm"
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
            <Button size="sm" variant="outline" className="mt-2" onClick={() => retry(o.id)}>
              پرداخت سفارش
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
