import { createFileRoute } from "@tanstack/react-router";

// Browsers request /favicon.ico by default. Send them to the SVG favicon
// instead of returning 404 (for example on text/plain responses like robots.txt).
export const Route = createFileRoute("/favicon.ico")({
  server: {
    handlers: {
      GET: async () =>
        new Response(null, {
          status: 302,
          headers: { Location: "/favicon.svg", "Cache-Control": "public, max-age=86400" },
        }),
    },
  },
});
