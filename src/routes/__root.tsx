import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import appCss from "../styles.css?url";
import { AuthProvider } from "@/lib/auth-context";
import { Hydrate } from "@tanstack/react-start";
import { idle } from "@tanstack/react-start/hydration";
import { CartProvider } from "@/lib/cart-context";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { getCatalogMeta, getSiteSettings } from "@/lib/catalog.functions";
import { cmsGetBaseUrl, cmsGetNavigation } from "@/lib/cms.functions";
import { queryOptions } from "@tanstack/react-query";

function NotFoundComponent() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="card-tech max-w-md p-8 text-center">
        <p className="eyebrow">Error / 404</p>
        <p className="mt-2 font-mono text-7xl font-bold text-primary">404</p>
        <h1 className="mt-4 text-xl font-bold">صفحه پیدا نشد</h1>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          صفحه‌ای که دنبالش هستید وجود ندارد یا جابه‌جا شده است.
        </p>
        <Button asChild className="mt-6">
          <Link to="/">بازگشت به خانه</Link>
        </Button>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="card-tech max-w-md p-8 text-center">
        <p className="eyebrow">Fault / خطا</p>
        <h1 className="mt-2 text-xl font-bold">مشکلی پیش آمد</h1>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          خطای غیرمنتظره. دوباره تلاش کنید.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button
            onClick={() => {
              router.invalidate();
              reset();
            }}
          >
            تلاش مجدد
          </Button>
          <Button variant="outline" asChild>
            <a href="/">صفحه اصلی</a>
          </Button>
        </div>
      </div>
    </div>
  );
}

const rootMetaQuery = queryOptions({
  queryKey: ["catalog-meta"],
  queryFn: () => getCatalogMeta().catch(() => ({ categories: [], brands: [], groups: [] })),
  staleTime: 5 * 60_000,
});
const rootSettingsQuery = queryOptions({
  queryKey: ["site-settings"],
  queryFn: () => getSiteSettings().catch(() => ({ store: undefined }) as any), // eslint-disable-line @typescript-eslint/no-explicit-any
  staleTime: 10 * 60_000,
});
const rootNavQuery = queryOptions({
  queryKey: ["cms-navigation"],
  queryFn: () => cmsGetNavigation().catch(() => ({ header: [], footer: [] }) as any), // eslint-disable-line @typescript-eslint/no-explicit-any
  staleTime: 2 * 60_000,
});

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(rootMetaQuery),
      context.queryClient.ensureQueryData(rootSettingsQuery),
      context.queryClient.ensureQueryData(rootNavQuery),
      cmsGetBaseUrl(),
    ]),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "author", content: "بانک ریمپ" },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "بانک ریمپ" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#f2efe6" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      // Preload the few font files the site uses so the web-font swap does not move text (CLS).
      {
        rel: "preload",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
        href: "https://fonts.gstatic.com/s/vazirmatn/v16/Dxxo8j6PP2D_kU2muijlGMWWMmk.woff2",
      },
      {
        rel: "preload",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
        href: "https://fonts.gstatic.com/s/vazirmatn/v16/Dxxo8j6PP2D_kU2muijlHcWW.woff2",
      },
      {
        rel: "preload",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
        href: "https://fonts.gstatic.com/s/ibmplexsansarabic/v15/Qw3NZRtWPQCuHme67tEYUIx3Kh0PHR9N6YPi-OCRXMR5Kw.woff2",
      },
      {
        rel: "preload",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
        href: "https://fonts.gstatic.com/s/ibmplexsansarabic/v15/Qw3NZRtWPQCuHme67tEYUIx3Kh0PHR9N6YOG-eCRXMR5Kw.woff2",
      },
      {
        rel: "preload",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
        href: "https://fonts.gstatic.com/s/jetbrainsmono/v24/tDbv2o-flEEny0FZhsfKu5WU4zr3E_BX0PnT8RD8yKwBNntkaToggR7BYRbKPxDcwg.woff2",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Vazirmatn:wght@300;400;500;600;700;800;900&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=optional",
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/favicon.svg" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <head>
        <HeadContent />
      </head>
      <body className="min-h-screen antialiased">
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function SiteChrome() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const bare = pathname.startsWith("/admin");
  if (bare) return <Outlet />;
  return (
    <div className="flex min-h-screen flex-col">
      <Hydrate when={idle()}>
        <SiteHeader />
      </Hydrate>
      <main className="min-h-screen flex-1">
        <Outlet />
      </main>
      <Hydrate when={idle()}>
        <SiteFooter />
      </Hydrate>
    </div>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CartProvider>
          <SiteChrome />
          <Toaster position="bottom-left" dir="rtl" richColors closeButton />
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
