import { createFileRoute } from "@tanstack/react-router";
import { buildSitemapXml } from "@/lib/cms.server";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
        const host =
          request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
        // PUBLIC_URL wins when set; the Host header is only a fallback behind a
        // reverse proxy that sets x-forwarded-* itself.
        const origin = process.env["PUBLIC_URL"]?.trim().replace(/\/+$/, "") || `${proto}://${host}`;
        let xml: string;
        try {
          // Generated from published products + published CMS pages and posts (noindex items excluded).
          xml = await buildSitemapXml(origin);
        } catch (error) {
          console.error("[sitemap] generation failed", error);
          xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>\n`;
        }
        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=300",
          },
        });
      },
    },
  },
});
