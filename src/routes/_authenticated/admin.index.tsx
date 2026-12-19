import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Skeleton } from "@/components/ui/skeleton";
import { adminGetStats } from "@/lib/orders.functions";
import { formatDate, formatNumber, formatToman, orderStatusLabel, toFa } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/")({ component: Dashboard });

function Dashboard() {
  const fn = useServerFn(adminGetStats);
  const { data, isLoading, error } = useQuery({ queryKey: ["admin-stats"], queryFn: () => fn() });
  if (isLoading) return <Skeleton className="h-64" />;
  if (error || !data) return <p className="text-destructive">بارگذاری آمار ناموفق بود.</p>;
  const max = Math.max(1, ...data.daily.map((d) => d.total));
  const cards = [
    ["درآمد کل", formatToman(data.revenue)],
    ["سفارش پرداخت‌شده", formatNumber(data.paidOrders)],
    ["در انتظار پرداخت", formatNumber(data.pendingOrders)],
    ["کاربران", formatNumber(data.users)],
    ["محصولات منتشرشده", formatNumber(data.products)],
    ["پیام خوانده‌نشده", formatNumber(data.unreadMessages)],
  ];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">داشبورد</h1>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(([l, v]) => (
          <div key={l} className="card-tech p-4">
            <div className="text-xs text-muted-foreground">{l}</div>
            <div className="mt-1 text-lg font-bold">{v}</div>
          </div>
        ))}
      </div>
      <div className="card-tech p-4">
        <div className="mb-3 text-sm font-semibold">فروش ۳۰ روز اخیر</div>
        <div className="flex h-32 items-end gap-1">
          {data.daily.map((d) => (
            <div
              key={d.date}
              title={`${d.date}: ${formatToman(d.total)}`}
              className="flex-1 rounded-t bg-primary/70"
              style={{ height: `${(d.total / max) * 100}%`, minHeight: 2 }}
            />
          ))}
        </div>
      </div>
      <div className="card-tech overflow-x-auto p-4">
        <div className="mb-3 text-sm font-semibold">آخرین سفارش‌ها</div>
        <table className="w-full text-sm">
          <tbody>
            {data.recent.map((o) => (
              <tr key={o.id} className="border-t border-border">
                <td className="py-2">#{toFa(o.order_number)}</td>
                <td>{o.customer_name}</td>
                <td>{formatToman(o.total)}</td>
                <td>{orderStatusLabel[o.status]}</td>
                <td className="text-xs text-muted-foreground">{formatDate(o.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
