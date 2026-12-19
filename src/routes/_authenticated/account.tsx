import { createFileRoute, Link, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/account")({
  head: () => ({
    meta: [
      { title: "حساب کاربری | بانک ریمپ" },
      { name: "description", content: "مدیریت پروفایل، سفارش‌ها و علاقه‌مندی‌ها در بانک ریمپ." },
      { property: "og:title", content: "حساب کاربری | بانک ریمپ" },
      { property: "og:description", content: "پروفایل، سفارش‌ها و دانلودها." },
    ],
  }),
  component: AccountLayout,
});

const tabs = [
  { to: "/account", label: "پروفایل" },
  { to: "/account/orders", label: "سفارش‌ها و دانلودها" },
  { to: "/account/wishlist", label: "علاقه‌مندی‌ها" },
] as const;

function AccountLayout() {
  return (
    <div className="container-x py-10">
      <h1 className="text-2xl font-bold">حساب کاربری</h1>
      <nav className="mt-6 flex flex-wrap gap-2 border-b border-border pb-3">
        {tabs.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            activeOptions={{ exact: true }}
            className="rounded-lg px-3 py-1.5 text-sm hover:bg-muted"
            activeProps={{ className: "bg-primary text-primary-foreground hover:bg-primary" }}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <div className="mt-6">
        <Outlet />
      </div>
    </div>
  );
}
