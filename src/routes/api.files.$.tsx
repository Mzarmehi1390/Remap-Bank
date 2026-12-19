import { createFileRoute } from "@tanstack/react-router";
import { readFile } from "@/lib/storage.server";

export const Route = createFileRoute("/api/files/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const p = params as { _splat?: string; "*"?: string };
        const rel = p._splat ?? p["*"] ?? "";
        try {
          const buf = await readFile(rel);
          const ext = rel.split(".").pop()?.toLowerCase() ?? "";
          const type =
            ext === "jpg" || ext === "jpeg"
              ? "image/jpeg"
              : ext === "png"
                ? "image/png"
                : ext === "webp"
                  ? "image/webp"
                  : ext === "svg"
                    ? "image/svg+xml"
                    : "application/octet-stream";
          return new Response(new Uint8Array(buf), {
            headers: {
              "Content-Type": type,
              "Cache-Control": "public, max-age=31536000, immutable",
            },
          });
        } catch {
          return new Response("Not found", { status: 404 });
        }
      },
    },
  },
});
