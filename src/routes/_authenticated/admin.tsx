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
  { to: "/admin", label: "داشبورد" },
  { to: "/admin/products", label: "محصولات" },
  { to: "/admin/orders", label: "سفارش‌ها" },
  { to: "/admin/users", label: "کاربران" },
  { to: "/admin/coupons", label: "کدهای تخفیف" },
  { to: "/admin/messages", label: "پیام‌ها" },
  { to: "/admin/settings", label: "تنظیمات سایت" },
] as const;

function AdminLayout() {
  const { isAdmin, loading } = useAuth();
  if (loading)
    return (
      <div className="p-10">
        <Skeleton className="h-40" />
      </div>
    );
  if (!isAdmin)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <p>دسترسی به این بخش فقط برای مدیران مجاز است.</p>
        <Link to="/" className="text-primary">
          بازگشت به سایت
        </Link>
      </div>
    );
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="border-b border-border bg-card p-4 md:w-56 md:border-b-0 md:border-l">
        <Link to="/" className="mb-4 block font-bold text-gradient">
          بانک ریمپ
        </Link>
        <nav className="flex gap-1 overflow-x-auto md:flex-col">
          {nav.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              activeOptions={{ exact: n.to === "/admin" }}
              className="whitespace-nowrap rounded-lg px-3 py-2 text-sm hover:bg-muted"
              activeProps={{ className: "bg-primary text-primary-foreground hover:bg-primary" }}
            >
              {n.label}
            </Link>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <Outlet />
      </main>
    </div>
  );
}
