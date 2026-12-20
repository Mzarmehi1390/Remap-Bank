import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { Heart, Package, User } from "lucide-react";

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
  { to: "/account", label: "پروفایل", icon: User, num: "01" },
  { to: "/account/orders", label: "سفارش‌ها و دانلودها", icon: Package, num: "02" },
  { to: "/account/wishlist", label: "علاقه‌مندی‌ها", icon: Heart, num: "03" },
] as const;

function AccountLayout() {
  return (
    <div className="container-x py-8">
      <div className="mb-6 border-b-2 border-ink pb-4">
        <div className="eyebrow flex items-center gap-3">
          <span className="h-px w-8 bg-primary" /> MEMBER AREA
        </div>
        <h1 className="mt-2 font-display text-3xl font-bold">حساب کاربری</h1>
      </div>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[220px_1fr]">
        <aside className="min-w-0">
          <nav className="flex max-w-full min-w-0 gap-1 overflow-x-auto border border-ink bg-card p-1 lg:sticky lg:top-28 lg:flex-col lg:overflow-visible">
            {tabs.map((t) => (
              <Link
                key={t.to}
                to={t.to}
                activeOptions={{ exact: true }}
                className="flex shrink-0 items-center gap-2.5 px-3 py-2.5 text-sm text-muted-foreground transition hover:bg-background hover:text-ink"
                activeProps={{
                  className:
                    "flex shrink-0 items-center gap-2.5 px-3 py-2.5 text-sm bg-ink text-paper hover:bg-ink hover:text-paper",
                }}
              >
                {({ isActive }: { isActive: boolean }) => (
                  <>
                    <span
                      className={
                        "font-mono text-[10px] " +
                        (isActive ? "text-primary" : "text-muted-foreground/70")
                      }
                    >
                      {t.num}
                    </span>
                    <t.icon className="size-4" />
                    <span className="whitespace-nowrap">{t.label}</span>
                  </>
                )}
              </Link>
            ))}
          </nav>
        </aside>
        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
