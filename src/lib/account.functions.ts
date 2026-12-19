/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireCustomAuth } from "./custom-auth.middleware";
import { getDb, dbOne } from "./db";

const uuid = z.string().uuid();

function iso(v: any): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

export const accountGetCart = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    const res = await getDb().query(
      `SELECT 'cart' AS kind, product_id, quantity FROM cart_items WHERE user_id = $1
       UNION ALL
       SELECT 'wishlist' AS kind, product_id, 1 AS quantity FROM wishlist_items WHERE user_id = $1`,
      [context.userId],
    );
    const cart: { productId: string; quantity: number }[] = [];
    const wishlist: string[] = [];
    for (const r of res.rows as any[]) {
      if (r.kind === "cart") cart.push({ productId: r.product_id, quantity: Number(r.quantity) });
      else wishlist.push(r.product_id);
    }
    return { cart, wishlist };
  });

export const accountMergeCart = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z
      .object({
        items: z
          .array(z.object({ productId: uuid, quantity: z.number().int().min(1).max(10) }))
          .max(50),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    for (const it of data.items) {
      await getDb().query(
        `INSERT INTO cart_items (user_id, product_id, quantity) VALUES ($1,$2,$3)
         ON CONFLICT (user_id, product_id) DO UPDATE SET quantity = LEAST(10, GREATEST(cart_items.quantity, EXCLUDED.quantity))`,
        [context.userId, it.productId, it.quantity],
      );
    }
    return { ok: true };
  });

export const accountSetCartItem = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z.object({ productId: uuid, quantity: z.number().int().min(0).max(10) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    if (data.quantity <= 0) {
      await getDb().query("DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2", [
        context.userId,
        data.productId,
      ]);
      return { ok: true };
    }
    await getDb().query(
      `INSERT INTO cart_items (user_id, product_id, quantity) VALUES ($1,$2,$3)
       ON CONFLICT (user_id, product_id) DO UPDATE SET quantity = EXCLUDED.quantity`,
      [context.userId, data.productId, data.quantity],
    );
    return { ok: true };
  });

export const accountRemoveCartItem = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ productId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    await getDb().query("DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2", [
      context.userId,
      data.productId,
    ]);
    return { ok: true };
  });

export const accountPruneCart = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ keepIds: z.array(uuid).max(50) }).parse(d))
  .handler(async ({ data, context }) => {
    await getDb().query(
      "DELETE FROM cart_items WHERE user_id = $1 AND NOT (product_id = ANY($2::uuid[]))",
      [context.userId, data.keepIds],
    );
    return { ok: true };
  });

export const accountClearCart = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    await getDb().query("DELETE FROM cart_items WHERE user_id = $1", [context.userId]);
    return { ok: true };
  });

export const accountAddWishlist = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ productId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    await getDb().query(
      "INSERT INTO wishlist_items (user_id, product_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
      [context.userId, data.productId],
    );
    return { ok: true };
  });

export const accountRemoveWishlist = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ productId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    await getDb().query("DELETE FROM wishlist_items WHERE user_id = $1 AND product_id = $2", [
      context.userId,
      data.productId,
    ]);
    return { ok: true };
  });

export const accountIsPurchased = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ productId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    const row = await dbOne(
      `SELECT 1 FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.product_id = $1 AND o.user_id = $2 AND o.status = 'paid' LIMIT 1`,
      [data.productId, context.userId],
    );
    return { purchased: !!row };
  });

export type MyOrder = {
  id: string;
  order_number: number;
  status: string;
  total: number;
  discount: number;
  created_at: string;
  items: {
    id: string;
    title: string;
    unit_price: number;
    download_count: number;
    download_limit: number;
    download_expires_at: string | null;
  }[];
};

export const accountListOrders = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    const res = await getDb().query(
      `SELECT o.id, o.order_number, o.status, o.total, o.discount, o.created_at,
        COALESCE(
          json_agg(json_build_object(
            'id', oi.id, 'title', oi.title, 'unit_price', oi.unit_price,
            'download_count', oi.download_count, 'download_limit', oi.download_limit,
            'download_expires_at', oi.download_expires_at
          ) ORDER BY oi.created_at) FILTER (WHERE oi.id IS NOT NULL),
          '[]'
        ) AS items
       FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = $1
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      [context.userId],
    );
    return (res.rows as any[]).map<MyOrder>((o) => ({
      id: o.id,
      order_number: Number(o.order_number),
      status: o.status,
      total: Number(o.total),
      discount: Number(o.discount),
      created_at: iso(o.created_at) ?? "",
      items: (o.items as any[]).map((it) => ({
        id: it.id,
        title: it.title,
        unit_price: Number(it.unit_price),
        download_count: Number(it.download_count),
        download_limit: Number(it.download_limit),
        download_expires_at: iso(it.download_expires_at),
      })),
    }));
  });
