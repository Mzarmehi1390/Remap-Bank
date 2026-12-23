/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { PoolClient } from "pg";
import { requireCustomAuth } from "./custom-auth.middleware";
import { dbQuery, dbOne, getDb } from "./db";
import { checkoutSchema } from "./validation";

// A function, not a module-level const: the client build strips every
// `.validator(...)` call, so a const schema would still be evaluated on the
// client and keep zod in the initial chunk.
const cartItemsSchema = () =>
  z
    .array(z.object({ productId: z.string().uuid(), quantity: z.number().int().min(1).max(10) }))
    .min(1)
    .max(30);

type CouponRow = {
  id: string;
  code: string;
  type: "percent" | "fixed";
  value: number;
  min_total: number;
  max_uses: number | null;
  used_count: number;
  starts_at: string | null;
  expires_at: string | null;
  is_active: boolean;
};

function evaluateCoupon(
  c: CouponRow | null,
  subtotal: number,
): { ok: true; discount: number; coupon: CouponRow } | { ok: false; error: string } {
  if (!c || !c.is_active) return { ok: false, error: "کد تخفیف معتبر نیست" };
  const now = Date.now();
  if (c.starts_at && new Date(c.starts_at).getTime() > now)
    return { ok: false, error: "این کد هنوز فعال نشده است" };
  if (c.expires_at && new Date(c.expires_at).getTime() < now)
    return { ok: false, error: "این کد منقضی شده است" };
  if (c.max_uses != null && c.used_count >= c.max_uses)
    return { ok: false, error: "ظرفیت استفاده از این کد تمام شده" };
  if (subtotal < c.min_total)
    return {
      ok: false,
      error: `حداقل مبلغ سفارش برای این کد ${c.min_total.toLocaleString("fa-IR")} تومان است`,
    };
  const discount =
    c.type === "percent"
      ? Math.floor((subtotal * Math.min(c.value, 100)) / 100)
      : Math.min(c.value, subtotal);
  return { ok: true, discount, coupon: c };
}

async function getPaymentSettings() {
  const row = await dbOne<{ value: any }>("SELECT value FROM site_settings WHERE key = 'payment'");
  const v = (row?.value ?? {}) as { zarinpal_sandbox?: boolean };
  return { sandbox: v.zarinpal_sandbox !== false };
}

export const quoteCart = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z
      .object({ items: cartItemsSchema(), couponCode: z.string().trim().max(40).optional() })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const ids = data.items.map((i) => i.productId);
    const params = ids.map((_, i) => `$${i + 1}`).join(",");
    const products = await dbQuery<any>(
      `SELECT id, title, price, stock, status FROM products WHERE id IN (${params})`,
      ids,
    );
    const lines = data.items.map((i) => {
      const p = products.find((x: any) => x.id === i.productId);
      if (!p || p.status !== "published")
        return {
          productId: i.productId,
          error: "این محصول دیگر در دسترس نیست" as string | null,
          title: p?.title ?? "",
          unitPrice: 0,
          quantity: i.quantity,
        };
      if (p.stock != null && p.stock < i.quantity)
        return {
          productId: i.productId,
          error: p.stock === 0 ? "موجودی تمام شده" : `فقط ${p.stock} عدد موجود است`,
          title: p.title,
          unitPrice: Number(p.price),
          quantity: i.quantity,
        };
      return {
        productId: i.productId,
        error: null,
        title: p.title,
        unitPrice: Number(p.price),
        quantity: i.quantity,
      };
    });
    const subtotal = lines
      .filter((l) => !l.error)
      .reduce((s, l) => s + l.unitPrice * l.quantity, 0);
    let discount = 0;
    let couponError: string | null = null;
    if (data.couponCode) {
      const c = await dbOne<any>("SELECT * FROM coupons WHERE code = $1", [
        data.couponCode.toUpperCase(),
      ]);
      const r = evaluateCoupon(c as CouponRow | null, subtotal);
      if (r.ok) discount = r.discount;
      else couponError = r.error;
    }
    return { lines, subtotal, discount, total: Math.max(0, subtotal - discount), couponError };
  });

export const createOrder = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => checkoutSchema.extend({ items: cartItemsSchema() }).parse(d))
  .handler(async ({ data, context }) => {
    const userId = context.userId;
    const profile = await dbOne<{ is_active: boolean; email: string | null }>(
      "SELECT is_active, email FROM profiles WHERE id = $1",
      [userId],
    );
    if (profile && !profile.is_active) throw new Error("حساب کاربری شما غیرفعال شده است");

    const ids = data.items.map((i) => i.productId);
    const params = ids.map((_, i) => `$${i + 1}`).join(",");
    const products = await dbQuery<any>(
      `SELECT id, title, price, stock, status, download_limit FROM products WHERE id IN (${params})`,
      ids,
    );
    const items: {
      product_id: string;
      title: string;
      unit_price: number;
      quantity: number;
      download_limit: number;
    }[] = [];
    for (const i of data.items) {
      const p = products.find((x: any) => x.id === i.productId);
      if (!p || p.status !== "published") throw new Error("یکی از محصولات سبد دیگر در دسترس نیست");
      if (p.stock != null && p.stock < i.quantity) throw new Error(`موجودی «${p.title}» کافی نیست`);
      items.push({
        product_id: p.id,
        title: p.title,
        unit_price: Number(p.price),
        quantity: i.quantity,
        download_limit: p.download_limit,
      });
    }
    const subtotal = items.reduce((s, l) => s + l.unit_price * l.quantity, 0);
    let discount = 0;
    let coupon: CouponRow | null = null;
    if (data.couponCode) {
      const c = await dbOne<any>("SELECT * FROM coupons WHERE code = $1", [
        data.couponCode.toUpperCase(),
      ]);
      const r = evaluateCoupon(c as CouponRow | null, subtotal);
      if (!r.ok) throw new Error(r.error);
      discount = r.discount;
      coupon = r.coupon;
    }
    const total = Math.max(0, subtotal - discount);
    if (total <= 0) throw new Error("مبلغ سفارش نامعتبر است");

    const client = await getDb().connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "UPDATE orders SET status = 'cancelled', cancelled_at = now() WHERE user_id = $1 AND status = 'pending_payment' AND created_at < now() - interval '24 hours'",
        [userId],
      );
      const orderRes = await client.query<{ id: string; order_number: number }>(
        `INSERT INTO orders (user_id, subtotal, discount, total, coupon_id, coupon_code, customer_name, customer_mobile, customer_email, note)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id, order_number`,
        [
          userId,
          subtotal,
          discount,
          total,
          coupon?.id ?? null,
          coupon?.code ?? null,
          data.customerName,
          data.customerMobile,
          data.customerEmail || profile?.email || null,
          data.note || null,
        ],
      );
      const order = orderRes.rows[0];
      if (!order) throw new Error("ثبت سفارش ناموفق بود");
      for (const it of items) {
        await client.query(
          "INSERT INTO order_items (order_id, product_id, title, unit_price, quantity, download_limit) VALUES ($1,$2,$3,$4,$5,$6)",
          [order.id, it.product_id, it.title, it.unit_price, it.quantity, it.download_limit],
        );
      }
      await client.query(
        "UPDATE profiles SET mobile = $1, full_name = $2 WHERE id = $3 AND mobile IS NULL",
        [data.customerMobile, data.customerName, userId],
      );
      await client.query("DELETE FROM cart_items WHERE user_id = $1", [userId]);
      await client.query("COMMIT");
      return { orderId: order.id, orderNumber: order.order_number, total };
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  });

export const startPayment = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ orderId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { zarinpalRequest, GatewayError } = await import("./zarinpal.server");
    const order = await dbOne<any>("SELECT * FROM orders WHERE id = $1 AND user_id = $2", [
      data.orderId,
      context.userId,
    ]);
    if (!order) throw new Error("سفارش یافت نشد");
    if (order.status === "paid") return { alreadyPaid: true as const, redirectUrl: null };
    if (order.status !== "pending_payment") throw new Error("این سفارش قابل پرداخت نیست");
    const { sandbox } = await getPaymentSettings();
    const { requestOrigin } = await import("./origin.server");
    const callbackUrl = `${await requestOrigin()}/payment/callback`;
    try {
      const r = await zarinpalRequest({
        sandbox,
        amount: Number(order.total),
        description: `سفارش شماره ${order.order_number} - بانک ریمپ`,
        callbackUrl,
        mobile: order.customer_mobile,
        email: order.customer_email,
      });
      await getDb().query(
        "INSERT INTO payments (order_id, gateway, authority, amount, raw) VALUES ($1,$2,$3,$4,$5)",
        [
          order.id,
          sandbox ? "zarinpal-sandbox" : "zarinpal",
          r.authority,
          Number(order.total),
          JSON.stringify(r.raw),
        ],
      );
      return { alreadyPaid: false as const, redirectUrl: r.redirectUrl };
    } catch (e: any) {
      if (e instanceof GatewayError) throw new Error(e.message);
      console.error(e);
      throw new Error("شروع پرداخت ناموفق بود");
    }
  });

// The gateway is the only authority on the result of a payment. The payment row
// is locked for the whole verification so two concurrent callbacks (double click,
// refresh, attacker replay) cannot double count stock or coupon usage, and the
// client-provided callback status can no longer mark a paid order as failed.
export const verifyPayment = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({ authority: z.string().min(6).max(120), status: z.string().max(10).optional() })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { zarinpalVerify, GatewayError } = await import("./zarinpal.server");
    const client = await getDb().connect();
    let base: { orderNumber: number; orderId: string } | null = null;
    try {
      await client.query("BEGIN");
      const payRes = await client.query<any>(
        `SELECT p.id, p.order_id, p.amount, p.status, p.gateway, p.ref_id, o.order_number
         FROM payments p JOIN orders o ON o.id = p.order_id
         WHERE p.authority = $1 FOR UPDATE OF p`,
        [data.authority],
      );
      const payment = payRes.rows[0];
      if (!payment) {
        await client.query("ROLLBACK");
        return {
          ok: false as const,
          error: "تراکنش یافت نشد",
          orderNumber: null as number | null,
          orderId: null as string | null,
          refId: null as string | null,
        };
      }
      base = { orderNumber: Number(payment.order_number), orderId: String(payment.order_id) };
      if (payment.status === "verified") {
        // Already paid: finish any pending work (idempotent) and report success.
        await finalizePaidOrder(client, base.orderId);
        await client.query("COMMIT");
        return {
          ok: true as const,
          ...base,
          refId: (payment.ref_id as string | null) ?? null,
          error: null,
        };
      }

      let v: Awaited<ReturnType<typeof zarinpalVerify>> | null = null;
      try {
        v = await zarinpalVerify({
          sandbox: payment.gateway === "zarinpal-sandbox",
          amount: Number(payment.amount),
          authority: data.authority,
        });
      } catch (e: any) {
        await client.query("ROLLBACK");
        const msg = e instanceof GatewayError ? e.message : "تأیید پرداخت ناموفق بود";
        return { ok: false as const, ...base, refId: null, error: msg, retryable: true };
      }
      if (!v) {
        await client.query("ROLLBACK");
        return {
          ok: false as const,
          ...base,
          refId: null,
          error: "تأیید پرداخت ناموفق بود",
          retryable: true,
        };
      }
      if (!v.ok) {
        await client.query(
          "UPDATE payments SET status = 'failed', raw = $1 WHERE id = $2 AND status <> 'verified'",
          [JSON.stringify(v.raw), payment.id],
        );
        await client.query("COMMIT");
        return {
          ok: false as const,
          ...base,
          refId: null,
          error: `پرداخت تأیید نشد (کد ${v.code})`,
        };
      }
      await client.query(
        "UPDATE payments SET status = 'verified', ref_id = $1, card_pan = $2, raw = $3, verified_at = now() WHERE id = $4",
        [v.refId, v.cardPan, JSON.stringify(v.raw), payment.id],
      );
      await finalizePaidOrder(client, base.orderId);
      await client.query("COMMIT");
      return { ok: true as const, ...base, refId: v.refId, error: null };
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      console.error("[payment] verify failed", e);
      return {
        ok: false as const,
        error: "تأیید پرداخت ناموفق بود",
        ...(base ?? { orderNumber: null, orderId: null }),
        refId: null as string | null,
        retryable: true,
      };
    } finally {
      client.release();
    }
  });

// Runs inside the caller's transaction with the order row already locked. Safe
// to call twice: the `status = 'paid'` guard makes it a no-op after the first time.
async function finalizePaidOrder(client: PoolClient, orderId: string): Promise<boolean> {
  const orderRes = await client.query<{ id: string; status: string; coupon_id: string | null }>(
    "SELECT id, status, coupon_id FROM orders WHERE id = $1 FOR UPDATE",
    [orderId],
  );
  const order = orderRes.rows[0];
  if (!order || order.status === "paid") return false;
  const now = new Date();
  await client.query("UPDATE orders SET status = 'paid', paid_at = $1 WHERE id = $2", [
    now.toISOString(),
    orderId,
  ]);
  const itemsRes = await client.query<{ id: string; product_id: string | null; quantity: number }>(
    "SELECT id, product_id, quantity FROM order_items WHERE order_id = $1 FOR UPDATE",
    [orderId],
  );
  for (const it of itemsRes.rows) {
    if (!it.product_id) continue;
    const productRes = await client.query<{
      download_days: number;
      download_limit: number;
      stock: number | null;
      sold_count: number;
    }>(
      "SELECT download_days, download_limit, stock, sold_count FROM products WHERE id = $1 FOR UPDATE",
      [it.product_id],
    );
    const p = productRes.rows[0];
    const days = p?.download_days ?? 30;
    await client.query(
      "UPDATE order_items SET download_expires_at = $1, download_limit = $2 WHERE id = $3",
      [new Date(now.getTime() + days * 86400_000).toISOString(), p?.download_limit ?? 5, it.id],
    );
    if (p) {
      await client.query("UPDATE products SET sold_count = $1, stock = $2 WHERE id = $3", [
        p.sold_count + it.quantity,
        p.stock == null ? null : Math.max(0, p.stock - it.quantity),
        it.product_id,
      ]);
    }
  }
  if (order.coupon_id) {
    await client.query("UPDATE coupons SET used_count = used_count + 1 WHERE id = $1", [
      order.coupon_id,
    ]);
  }
  return true;
}

export const getDownloadUrl = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ orderItemId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const item = await dbOne<any>(
      `SELECT oi.id, oi.product_id, oi.download_count, oi.download_limit, oi.download_expires_at,
              o.user_id, o.status
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.id = $1`,
      [data.orderItemId],
    );
    if (!item || item.user_id !== context.userId) throw new Error("دسترسی غیرمجاز");
    if (item.status !== "paid") throw new Error("این سفارش پرداخت نشده است");
    if (item.download_expires_at && new Date(item.download_expires_at).getTime() < Date.now())
      throw new Error("مهلت دانلود این فایل به پایان رسیده است");
    if (item.download_count >= item.download_limit)
      throw new Error("سقف تعداد دانلود این فایل تمام شده است");
    if (!item.product_id) throw new Error("محصول حذف شده است");
    const product = await dbOne<any>("SELECT file_path, file_name FROM products WHERE id = $1", [
      item.product_id,
    ]);
    if (!product?.file_path)
      throw new Error("فایل این محصول هنوز بارگذاری نشده است. با پشتیبانی تماس بگیرید.");
    // The download route enforces the limit and counts the download atomically.
    return {
      url: `/api/download/${item.id}`,
      remaining: item.download_limit - item.download_count,
    };
  });

async function assertAdmin(context: { userId: string; isAdmin: boolean }) {
  if (!context.isAdmin) throw new Error("دسترسی غیرمجاز");
}

export const adminUpdateOrder = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z
      .object({
        orderId: z.string().uuid(),
        action: z.enum(["cancel", "mark_paid", "reset_downloads"]),
        note: z.string().max(500).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const client = await getDb().connect();
    try {
      await client.query("BEGIN");
      const orderRes = await client.query<{ id: string; status: string; total: string }>(
        "SELECT id, status, total FROM orders WHERE id = $1 FOR UPDATE",
        [data.orderId],
      );
      const order = orderRes.rows[0];
      if (!order) throw new Error("سفارش یافت نشد");
      if (data.action === "cancel") {
        if (order.status === "paid") throw new Error("سفارش پرداخت‌شده قابل لغو نیست");
        await client.query(
          "UPDATE orders SET status = 'cancelled', cancelled_at = now(), admin_note = COALESCE($1, admin_note) WHERE id = $2",
          [data.note ?? null, order.id],
        );
      } else if (data.action === "mark_paid") {
        if (order.status === "paid") throw new Error("سفارش قبلاً پرداخت شده");
        await finalizePaidOrder(client, order.id);
        await client.query(
          "INSERT INTO payments (order_id, gateway, amount, status, ref_id, verified_at, raw) VALUES ($1,'manual',$2,'verified','MANUAL',now(),$3)",
          [order.id, Number(order.total ?? 0), JSON.stringify({ note: data.note ?? null })],
        );
        if (data.note)
          await client.query("UPDATE orders SET admin_note = $1 WHERE id = $2", [
            data.note,
            order.id,
          ]);
      } else {
        const items = await client.query<{ id: string; product_id: string | null }>(
          "SELECT id, product_id FROM order_items WHERE order_id = $1",
          [order.id],
        );
        for (const it of items.rows) {
          const productRes = it.product_id
            ? await client.query<{ download_days: number }>(
                "SELECT download_days FROM products WHERE id = $1",
                [it.product_id],
              )
            : undefined;
          const days = productRes?.rows[0]?.download_days ?? 30;
          await client.query(
            "UPDATE order_items SET download_count = 0, download_expires_at = $1 WHERE id = $2",
            [new Date(Date.now() + days * 86400_000).toISOString(), it.id],
          );
        }
      }
      await client.query(
        "INSERT INTO audit_logs (actor_id, action, entity, entity_id, meta) VALUES ($1,$2,'order',$3,$4)",
        [
          context.userId,
          `order.${data.action}`,
          order.id,
          JSON.stringify({ note: data.note ?? null }),
        ],
      );
      await client.query("COMMIT");
      return { ok: true };
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  });

export const adminSetUserRole = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z.object({ userId: z.string().uuid(), makeAdmin: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.userId === context.userId && !data.makeAdmin)
      throw new Error("نمی‌توانید نقش مدیر خودتان را حذف کنید");
    if (data.makeAdmin) {
      await getDb().query(
        "INSERT INTO user_roles (user_id, role) VALUES ($1,'admin') ON CONFLICT DO NOTHING",
        [data.userId],
      );
    } else {
      await getDb().query("DELETE FROM user_roles WHERE user_id = $1 AND role = 'admin'", [
        data.userId,
      ]);
    }
    await getDb().query(
      "INSERT INTO audit_logs (actor_id, action, entity, entity_id) VALUES ($1,$2,'user',$3)",
      [context.userId, data.makeAdmin ? "user.grant_admin" : "user.revoke_admin", data.userId],
    );
    return { ok: true };
  });

export const adminSetUserActive = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z.object({ userId: z.string().uuid(), isActive: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.userId === context.userId) throw new Error("نمی‌توانید حساب خودتان را غیرفعال کنید");
    await getDb().query("UPDATE profiles SET is_active = $1 WHERE id = $2", [
      data.isActive,
      data.userId,
    ]);
    await getDb().query("UPDATE users SET is_active = $1 WHERE id = $2", [
      data.isActive,
      data.userId,
    ]);
    await getDb().query(
      "INSERT INTO audit_logs (actor_id, action, entity, entity_id) VALUES ($1,$2,'user',$3)",
      [context.userId, data.isActive ? "user.activate" : "user.deactivate", data.userId],
    );
    return { ok: true };
  });

export const adminGetStats = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const since30 = new Date(Date.now() - 30 * 86400_000).toISOString();
    const [totals, pending, users, products, messages, recent, paid30] = await Promise.all([
      dbOne<{ revenue: string; c: string }>(
        "SELECT COALESCE(SUM(total), 0)::text AS revenue, COUNT(*)::text AS c FROM orders WHERE status = 'paid'",
      ),
      dbOne<{ c: string }>(
        "SELECT COUNT(*)::text AS c FROM orders WHERE status = 'pending_payment'",
      ),
      dbOne<{ c: string }>("SELECT COUNT(*)::text AS c FROM profiles"),
      dbOne<{ c: string }>("SELECT COUNT(*)::text AS c FROM products WHERE status = 'published'"),
      dbOne<{ c: string }>(
        "SELECT COUNT(*)::text AS c FROM contact_messages WHERE is_read = false",
      ),
      dbQuery<any>(
        "SELECT id, order_number, customer_name, total, status, created_at FROM orders ORDER BY created_at DESC LIMIT 8",
      ),
      dbQuery<{ total: string; paid_at: any }>(
        "SELECT total::text AS total, paid_at FROM orders WHERE status = 'paid' AND paid_at >= $1",
        [since30],
      ),
    ]);
    const daily: Record<string, number> = {};
    for (let i = 29; i >= 0; i--)
      daily[new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10)] = 0;
    for (const o of paid30) {
      const k = o.paid_at ? new Date(o.paid_at).toISOString().slice(0, 10) : "";
      if (k in daily) daily[k] = (daily[k] ?? 0) + Number(o.total);
    }
    return {
      revenue: Number(totals?.revenue ?? 0),
      paidOrders: Number(totals?.c ?? 0),
      pendingOrders: Number(pending?.c ?? 0),
      users: Number(users?.c ?? 0),
      products: Number(products?.c ?? 0),
      unreadMessages: Number(messages?.c ?? 0),
      recent: (recent as any[]).map((o) => ({
        id: o.id,
        order_number: Number(o.order_number),
        customer_name: o.customer_name,
        total: Number(o.total),
        status: o.status,
        created_at:
          o.created_at instanceof Date ? o.created_at.toISOString() : String(o.created_at ?? ""),
      })),
      daily: Object.entries(daily).map(([date, total]) => ({ date, total })),
    };
  });

export const adminDeleteProductFile = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z.object({ productId: z.string().uuid(), kind: z.enum(["file", "image"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const p = await dbOne<any>("SELECT file_path, image_path FROM products WHERE id = $1", [
      data.productId,
    ]);
    if (!p) throw new Error("محصول یافت نشد");
    if (data.kind === "file" && p.file_path) {
      const { deleteFile } = await import("./storage.server");
      await deleteFile(p.file_path);
      await getDb().query(
        "UPDATE products SET file_path = NULL, file_name = NULL, file_size = NULL WHERE id = $1",
        [data.productId],
      );
    }
    if (data.kind === "image" && p.image_path) {
      const { deleteFile } = await import("./storage.server");
      await deleteFile(p.image_path);
      await getDb().query("UPDATE products SET image_path = NULL WHERE id = $1", [data.productId]);
    }
    return { ok: true };
  });
