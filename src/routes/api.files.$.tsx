import { createFileRoute } from "@tanstack/react-router";
import { readFile } from "@/lib/storage.server";

const PUBLIC_PREFIX = "product-images/";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};

export const Route = createFileRoute("/api/files/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const p = params as { _splat?: string; "*"?: string };
        const rel = p._splat ?? p["*"] ?? "";
        // Only product images are public. Paid product files are served through /api/download.
        if (!rel.startsWith(PUBLIC_PREFIX) || rel.includes("..") || rel.includes("\\")) {
          return new Response("Not found", { status: 404 });
        }
        try {
          const buf = await readFile(rel);
          const ext = rel.split(".").pop()?.toLowerCase() ?? "";
          return new Response(new Uint8Array(buf), {
            headers: {
              "Content-Type": TYPES[ext] ?? "application/octet-stream",
              "Cache-Control": "public, max-age=31536000, immutable",
              "X-Content-Type-Options": "nosniff",
            },
          });
        } catch {
          return new Response("Not found", { status: 404 });
        }
      },
    },
  },
});
