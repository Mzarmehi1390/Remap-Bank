import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Skeleton } from "@/components/ui/skeleton";
import { adminGetStats } from "@/lib/orders.functions";
import { formatDate, formatNumber, formatToman, orderStatusLabel, toFa } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/")({ component: Dashboard });

function Dashboard() {
  const fn = useServerFn(adminGetStats);
  const { data, isLoading, error } = useQuery({ queryKey: ["admin-stats"], queryFn: () => fn() });
  if (isLoading) return <Skeleton className="h-64 rounded-none" />;
  if (error || !data) return <p className="text-destructive">بارگذاری آمار ناموفق بود.</p>;
  const max = Math.max(1, ...data.daily.map((d) => d.total));
  const cards = [
    ["درآمد کل", formatToman(data.revenue), true],
    ["سفارش پرداخت‌شده", formatNumber(data.paidOrders), false],
    ["در انتظار پرداخت", formatNumber(data.pendingOrders), false],
    ["کاربران", formatNumber(data.users), false],
    ["محصولات منتشرشده", formatNumber(data.products), false],
    ["پیام خوانده‌نشده", formatNumber(data.unreadMessages), false],
  ] as const;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-ink pb-4">
        <div>
          <div className="eyebrow flex items-center gap-3">
            <span className="h-px w-8 bg-primary" /> OVERVIEW
          </div>
          <h1 className="mt-1.5 font-display text-3xl font-bold">داشبورد</h1>
        </div>
        <span className="font-mono text-[10px] tracking-widest text-muted-foreground" dir="ltr">
          LIVE DATA / POSTGRES
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(([l, v, hero], i) => (
          <div
            key={l}
            className={
              hero
                ? "ink-panel relative overflow-hidden p-4 shadow-[5px_5px_0_0_var(--ink)]"
                : "card-tech p-4"
            }
          >
            <div className="flex items-center justify-between">
              <div className={"eyebrow " + (hero ? "text-paper/55" : "")}>{l}</div>
              <span
                className={
                  "font-mono text-[10px] " + (hero ? "text-primary" : "text-muted-foreground/60")
                }
              >
                {String(i + 1).padStart(2, "0")}
              </span>
            </div>
            <div
              className={
                "mt-2 font-display text-2xl font-bold num " + (hero ? "text-paper" : "text-ink")
              }
            >
              {v}
            </div>
          </div>
        ))}
      </div>

      <div className="card-tech p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="font-display text-base font-bold">فروش ۳۰ روز اخیر</div>
          <span className="font-mono text-[10px] tracking-widest text-muted-foreground" dir="ltr">
            DAILY REVENUE / 30D
          </span>
        </div>
        <div className="flex h-36 items-end gap-[3px] border-b border-ink/40">
          {data.daily.map((d) => (
            <div
              key={d.date}
              title={`${d.date}: ${formatToman(d.total)}`}
              className="flex-1 bg-ink/80 transition-colors hover:bg-primary"
              style={{ height: `${(d.total / max) * 100}%`, minHeight: 2 }}
            />
          ))}
        </div>
        <div className="mt-2 flex justify-between font-mono text-[10px] text-muted-foreground">
          <span dir="ltr">-30D</span>
          <span dir="ltr">TODAY</span>
        </div>
      </div>

      <div className="card-tech overflow-x-auto">
        <div className="flex items-center justify-between border-b border-ink/20 px-4 py-3">
          <div className="font-display text-base font-bold">آخرین سفارش‌ها</div>
          <Link
            to="/admin/orders"
            className="font-mono text-[10px] tracking-wider text-primary hover:underline"
          >
            VIEW ALL →
          </Link>
        </div>
        <table className="w-full text-sm">
          <tbody>
            {data.recent.map((o) => (
              <tr key={o.id} className="border-t border-border first:border-t-0">
                <td className="px-4 py-2.5 font-mono text-xs num">#{toFa(o.order_number)}</td>
                <td className="px-2 py-2.5">{o.customer_name}</td>
                <td className="px-2 py-2.5 num">{formatToman(o.total)}</td>
                <td className="px-2 py-2.5 text-xs">{orderStatusLabel[o.status]}</td>
                <td className="px-4 py-2.5 text-xs text-muted-foreground">
                  {formatDate(o.created_at)}
                </td>
              </tr>
            ))}
            {data.recent.length === 0 && (
              <tr>
                <td className="px-4 py-6 text-center text-muted-foreground">
                  سفارشی ثبت نشده است.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
