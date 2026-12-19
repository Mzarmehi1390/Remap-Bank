/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";
import { readFile } from "@/lib/storage.server";
import { dbOne } from "@/lib/db";
import { userFromRequest } from "@/lib/custom-auth.server";

export const Route = createFileRoute("/api/download/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const p = params as { _splat?: string; "*"?: string };
        const orderItemId = p._splat ?? p["*"] ?? "";
        const u = await userFromRequest();
        if (!u) return new Response("Unauthorized", { status: 401 });
        const item = await dbOne<any>(
          `SELECT oi.product_id, o.user_id, o.status
           FROM order_items oi JOIN orders o ON o.id = oi.order_id
           WHERE oi.id = $1`,
          [orderItemId],
        );
        if (!item || item.user_id !== u.id) return new Response("Forbidden", { status: 403 });
        if (item.status !== "paid") return new Response("Not paid", { status: 403 });
        const product = await dbOne<any>(
          "SELECT file_path, file_name FROM products WHERE id = $1",
          [item.product_id],
        );
        if (!product?.file_path) return new Response("No file", { status: 404 });
        try {
          const buf = await readFile(product.file_path);
          const name = product.file_name ?? "download";
          return new Response(new Uint8Array(buf), {
            headers: {
              "Content-Type": "application/octet-stream",
              "Content-Disposition": `attachment; filename="${name}"`,
            },
          });
        } catch {
          return new Response("Not found", { status: 404 });
        }
      },
    },
  },
});
