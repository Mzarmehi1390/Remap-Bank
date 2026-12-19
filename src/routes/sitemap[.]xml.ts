import { createFileRoute } from "@tanstack/react-router";
import { CUSTOM_BACKEND } from "@/lib/backend";

const STATIC_PATHS = ["/", "/shop", "/about", "/faq", "/contact", "/terms"];

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
        const host =
          request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
        const origin = `${proto}://${host}`;
        let productPaths: string[] = [];
        try {
          if (CUSTOM_BACKEND) {
            const { dbQuery } = await import("@/lib/db");
            const rows = await dbQuery<{ slug: string }>(
              "SELECT slug FROM products WHERE status = 'published' ORDER BY created_at DESC LIMIT 1000",
            );
            productPaths = rows.map((r) => `/product/${encodeURIComponent(r.slug)}`);
          } else {
            const { createPublicClient } = await import("@/lib/supabase-public.server");
            const sb = createPublicClient();
            const { data } = await sb
              .from("products_public")
              .select("slug")
              .eq("status", "published")
              .order("created_at", { ascending: false })
              .limit(1000);
            productPaths = (data ?? [])
              .map((r) => r.slug)
              .filter((s): s is string => !!s)
              .map((s) => `/product/${encodeURIComponent(s)}`);
          }
        } catch (error) {
          console.error("[sitemap] product lookup failed", error);
        }
        const urls = [...STATIC_PATHS, ...productPaths]
          .map((p) => `  <url><loc>${origin}${p}</loc></url>`)
          .join("\n");
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
