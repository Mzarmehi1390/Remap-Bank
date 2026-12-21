import { createFileRoute, Link, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/admin/cms")({
  head: () => ({
    meta: [
      { title: "مدیریت محتوا | بانک ریمپ" },
      { name: "description", content: "مدیریت صفحه‌ها، بلاگ، رسانه‌ها، منوها و سئوی بانک ریمپ." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CmsAdminLayout,
});

const tabs = [
  { to: "/admin/cms", label: "پیشخوان", exact: true },
  { to: "/admin/cms/pages", label: "صفحه‌ها" },
  { to: "/admin/cms/posts", label: "بلاگ" },
  { to: "/admin/cms/media", label: "کتابخانه رسانه" },
  { to: "/admin/cms/menus", label: "منوها" },
  { to: "/admin/cms/seo", label: "سئو" },
  { to: "/admin/cms/settings", label: "تنظیمات" },
] as const;

function CmsAdminLayout() {
  return (
    <div className="space-y-4">
      <div className="border-b border-ink/15 pb-2">
        <nav aria-label="بخش‌های مدیریت محتوا" className="flex gap-1 overflow-x-auto pb-1">
          {tabs.map((t) => (
            <Link
              key={t.to}
              to={t.to}
              activeOptions={{ exact: "exact" in t ? t.exact : false }}
              className="shrink-0 border border-transparent px-3 py-1.5 text-sm text-muted-foreground transition hover:border-ink/25 hover:text-ink"
              activeProps={{
                className:
                  "shrink-0 border border-primary bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground",
              }}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </div>
      <Outlet />
    </div>
  );
}
