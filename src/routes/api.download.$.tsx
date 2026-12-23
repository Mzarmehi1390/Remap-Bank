import { createFileRoute } from "@tanstack/react-router";
import { readFile } from "@/lib/storage.server";
import { getDb } from "@/lib/db";
import { userFromRequest } from "@/lib/custom-auth.server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function disposition(name: string) {
  const fallback = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_") || "download";
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export const Route = createFileRoute("/api/download/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const p = params as { _splat?: string; "*"?: string };
        const orderItemId = p._splat ?? p["*"] ?? "";
        if (!UUID_RE.test(orderItemId)) return new Response("Bad request", { status: 400 });

        const u = await userFromRequest();
        if (!u) return new Response("Unauthorized", { status: 401 });

        // Everything happens inside one transaction: the item is locked and checked
        // first, the file is read before the counter moves, and the download is only
        // counted (and logged) when the file was actually found and sent.
        const client = await getDb().connect();
        try {
          await client.query("BEGIN");
          const res = await client.query<{ product_id: string | null }>(
            `SELECT oi.product_id
             FROM order_items oi JOIN orders o ON o.id = oi.order_id
             WHERE oi.id = $1 AND o.user_id = $2 AND o.status = 'paid'
               AND oi.download_count < oi.download_limit
               AND (oi.download_expires_at IS NULL OR oi.download_expires_at > now())
             FOR UPDATE OF oi`,
            [orderItemId, u.id],
          );
          const productId = res.rows[0]?.product_id;
          if (res.rowCount === 0) {
            await client.query("ROLLBACK");
            return new Response("Download not available", { status: 403 });
          }
          if (!productId) {
            await client.query("ROLLBACK");
            return new Response("No file", { status: 404 });
          }
          const productRes = await client.query<{ file_path: string | null; file_name: string | null }>(
            "SELECT file_path, file_name FROM products WHERE id = $1",
            [productId],
          );
          const product = productRes.rows[0];
          if (!product?.file_path) {
            await client.query("ROLLBACK");
            return new Response("No file", { status: 404 });
          }

          const buf = await readFile(product.file_path).catch(() => null);
          if (!buf) {
            await client.query("ROLLBACK").catch(() => {});
            return new Response("Not found", { status: 404 });
          }

          const ip = (await import("@tanstack/react-start/server"))
            .getRequest()
            .headers.get("x-forwarded-for")
            ?.split(",")[0]
            ?.trim();
          await client.query(
            "UPDATE order_items SET download_count = download_count + 1 WHERE id = $1",
            [orderItemId],
          );
          await client.query(
            "INSERT INTO download_logs (order_item_id, user_id, ip) VALUES ($1,$2,$3)",
            [orderItemId, u.id, ip ?? null],
          );
          await client.query("COMMIT");
          return new Response(new Uint8Array(buf), {
            headers: {
              "Content-Type": "application/octet-stream",
              "Content-Disposition": disposition(product.file_name ?? "download"),
              "X-Content-Type-Options": "nosniff",
              "Cache-Control": "private, no-store",
            },
          });
        } catch (e) {
          await client.query("ROLLBACK").catch(() => {});
          console.error("[download] failed", e);
          return new Response("Download failed", { status: 500 });
        } finally {
          client.release();
        }
      },
    },
  },
});