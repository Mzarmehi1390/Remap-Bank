import { createFileRoute } from "@tanstack/react-router";
import { getRobotsTxt } from "@/lib/cms.server";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
        const host =
          request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
        let body: string;
        try {
          body = await getRobotsTxt(`${proto}://${host}`);
        } catch (error) {
          console.error("[robots] generation failed", error);
          body = "User-agent: *\nDisallow: /admin\n";
        }
        return new Response(body, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=300",
          },
        });
      },
    },
  },
});
