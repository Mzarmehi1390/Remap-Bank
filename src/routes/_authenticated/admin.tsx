import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "پنل مدیریت | بانک ریمپ" },
      { name: "description", content: "مدیریت محصولات، سفارش‌ها، کاربران و تخفیف‌های بانک ریمپ." },
      { property: "og:title", content: "پنل مدیریت | بانک ریمپ" },
      { property: "og:description", content: "پنل مدیریت فروشگاه." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminLayout,
});

const nav = [
  { to: "/admin", label: "داشبورد", code: "01" },
  { to: "/admin/products", label: "محصولات", code: "02" },
  { to: "/admin/orders", label: "سفارش‌ها", code: "03" },
  { to: "/admin/users", label: "کاربران", code: "04" },
  { to: "/admin/coupons", label: "کدهای تخفیف", code: "05" },
  { to: "/admin/messages", label: "پیام‌ها", code: "06" },
  { to: "/admin/settings", label: "تنظیمات سایت", code: "07" },
  { to: "/admin/cms", label: "مدیریت محتوا", code: "08" },
] as const;

function AdminLayout() {
  const { isAdmin, cmsRole, loading } = useAuth();
  if (loading)
    return (
      <div className="p-10">
        <Skeleton className="h-40 rounded-none" />
      </div>
    );
  if (!isAdmin && !cmsRole)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
        <span className="eyebrow text-primary">ACCESS DENIED / 403</span>
        <p className="font-display text-lg font-bold">
          دسترسی به این بخش فقط برای مدیران مجاز است.
        </p>
        <Link to="/" className="text-primary underline underline-offset-4">
          بازگشت به سایت
        </Link>
      </div>
    );
  return (
    <div className="flex min-h-screen flex-col bg-background md:flex-row">
      <aside className="ink-panel shrink-0 border-b-2 border-primary md:sticky md:top-0 md:flex md:h-screen md:w-60 md:flex-col md:border-b-0 md:border-l-2 md:border-l-primary">
        <Link to="/" className="flex items-center gap-2.5 px-5 py-5">
          <span className="grid size-8 place-items-center bg-primary font-mono text-xs font-bold text-primary-foreground">
            RB
          </span>
          <span className="leading-none">
            <span className="block font-display text-base font-bold">بانک ریمپ</span>
            <span className="mt-0.5 block font-mono text-[9px] tracking-[0.2em] text-primary">
              ADMIN CONSOLE
            </span>
          </span>
        </Link>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:mt-2 md:flex-1 md:flex-col md:overflow-visible">
          {nav.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              activeOptions={{ exact: n.to === "/admin" }}
              className="flex shrink-0 items-center gap-3 border-b border-paper/10 px-2 py-2.5 text-sm text-paper/65 transition hover:border-primary hover:text-paper md:border-b-0 md:border-s-2 md:border-s-transparent"
              activeProps={{
                className:
                  "flex shrink-0 items-center gap-3 border-b border-primary px-2 py-2.5 text-sm text-paper font-semibold md:border-b-0 md:border-s-2 md:border-s-primary",
              }}
            >
              <span className="font-mono text-[10px] text-primary">{n.code}</span>
              <span className="whitespace-nowrap">{n.label}</span>
            </Link>
          ))}
        </nav>
        <div
          className="hidden px-5 py-4 font-mono text-[10px] tracking-widest text-paper/40 md:block"
          dir="ltr"
        >
          ● SYSTEM ONLINE
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <Outlet />
      </main>
    </div>
  );
}
