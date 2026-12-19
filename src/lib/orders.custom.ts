/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireCustomAuth } from "./custom-auth.server";
import { dbQuery, dbOne, getDb } from "./db";
import { checkoutSchema } from "./validation";
import { storageUrl } from "./storage.server";

const cartItemsSchema = z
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

function requestOrigin(): string {
  const req = getRequest();
  const url = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const hostHeader = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  return `${proto}://${hostHeader}`;
}

export const quoteCart = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .inputValidator((d: unknown) =>
    z.object({ items: cartItemsSchema, couponCode: z.string().trim().max(40).optional() }).parse(d),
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
  .inputValidator((d: unknown) => checkoutSchema.extend({ items: cartItemsSchema }).parse(d))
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

    await getDb().query(
      "UPDATE orders SET status = 'cancelled', cancelled_at = now() WHERE user_id = $1 AND status = 'pending_payment' AND created_at < now() - interval '24 hours'",
      [userId],
    );

    const order = await dbOne<{ id: string; order_number: number }>(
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
    if (!order) throw new Error("ثبت سفارش ناموفق بود");
    for (const it of items) {
      await getDb().query(
        "INSERT INTO order_items (order_id, product_id, title, unit_price, quantity, download_limit) VALUES ($1,$2,$3,$4,$5,$6)",
        [order.id, it.product_id, it.title, it.unit_price, it.quantity, it.download_limit],
      );
    }
    await getDb().query(
      "UPDATE profiles SET mobile = $1, full_name = $2 WHERE id = $3 AND mobile IS NULL",
      [data.customerMobile, data.customerName, userId],
    );
    await getDb().query("DELETE FROM cart_items WHERE user_id = $1", [userId]);
    return { orderId: order.id, orderNumber: order.order_number, total };
  });

export const startPayment = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .inputValidator((d: unknown) => z.object({ orderId: z.string().uuid() }).parse(d))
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
    const callbackUrl = `${requestOrigin()}/payment/callback`;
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

export const verifyPayment = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({ authority: z.string().min(6).max(120), status: z.string().max(10).optional() })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { zarinpalVerify, GatewayError } = await import("./zarinpal.server");
    const payment = await dbOne<any>(
      `SELECT p.*, o.id AS order_id2, o.order_number, o.id AS oid
       FROM payments p JOIN orders o ON o.id = p.order_id
       WHERE p.authority = $1`,
      [data.authority],
    );
    if (!payment) {
      return {
        ok: false as const,
        error: "تراکنش یافت نشد",
        orderNumber: null as number | null,
        orderId: null as string | null,
        refId: null as string | null,
      };
    }
    const orderId = payment.order_id;
    const orderNumber = payment.order_number;
    const base = { orderNumber, orderId };
    if (payment.status === "verified")
      return { ok: true as const, ...base, refId: payment.ref_id, error: null };
    if (payment.status === "failed")
      return {
        ok: false as const,
        ...base,
        refId: null,
        error: "این تراکنش قبلاً ناموفق ثبت شده است",
      };

    if (data.status && data.status !== "OK") {
      await getDb().query("UPDATE payments SET status = 'failed', raw = $1 WHERE id = $2", [
        JSON.stringify({ cancelled_by_user: true }),
        payment.id,
      ]);
      return { ok: false as const, ...base, refId: null, error: "پرداخت توسط شما لغو شد" };
    }
    const sandbox = payment.gateway === "zarinpal-sandbox";
    let v: any;
    try {
      v = await zarinpalVerify({
        sandbox,
        amount: Number(payment.amount),
        authority: data.authority,
      });
    } catch (e: any) {
      const msg = e instanceof GatewayError ? e.message : "تأیید پرداخت ناموفق بود";
      return { ok: false as const, ...base, refId: null, error: msg, retryable: true };
    }
    if (!v.ok) {
      await getDb().query("UPDATE payments SET status = 'failed', raw = $1 WHERE id = $2", [
        JSON.stringify(v.raw),
        payment.id,
      ]);
      return { ok: false as const, ...base, refId: null, error: `پرداخت تأیید نشد (کد ${v.code})` };
    }
    await finalizePaidOrder(orderId, payment.id, {
      refId: v.refId,
      cardPan: v.cardPan,
      raw: v.raw,
    });
    return { ok: true as const, ...base, refId: v.refId, error: null };
  });

async function finalizePaidOrder(
  orderId: string,
  paymentId: string | null,
  info: { refId: string | null; cardPan: string | null; raw: unknown },
) {
  const now = new Date();
  if (paymentId) {
    await getDb().query(
      "UPDATE payments SET status = 'verified', ref_id = $1, card_pan = $2, raw = $3, verified_at = $4 WHERE id = $5",
      [info.refId, info.cardPan, JSON.stringify(info.raw), now.toISOString(), paymentId],
    );
  }
  const order = await dbOne<any>("SELECT id, status, coupon_id FROM orders WHERE id = $1", [
    orderId,
  ]);
  if (!order || order.status === "paid") return;
  await getDb().query("UPDATE orders SET status = 'paid', paid_at = $1 WHERE id = $2", [
    now.toISOString(),
    orderId,
  ]);
  const items = await dbQuery<any>(
    "SELECT id, product_id, quantity FROM order_items WHERE order_id = $1",
    [orderId],
  );
  for (const it of items) {
    if (!it.product_id) continue;
    const p = await dbOne<any>(
      "SELECT download_days, download_limit, stock, sold_count FROM products WHERE id = $1",
      [it.product_id],
    );
    const days = p?.download_days ?? 30;
    await getDb().query(
      "UPDATE order_items SET download_expires_at = $1, download_limit = $2 WHERE id = $3",
      [new Date(now.getTime() + days * 86400_000).toISOString(), p?.download_limit ?? 5, it.id],
    );
    if (p) {
      await getDb().query("UPDATE products SET sold_count = $1, stock = $2 WHERE id = $3", [
        p.sold_count + it.quantity,
        p.stock == null ? null : Math.max(0, p.stock - it.quantity),
        it.product_id,
      ]);
    }
  }
  if (order.coupon_id) {
    const c = await dbOne<any>("SELECT used_count FROM coupons WHERE id = $1", [order.coupon_id]);
    if (c)
      await getDb().query("UPDATE coupons SET used_count = $1 WHERE id = $2", [
        c.used_count + 1,
        order.coupon_id,
      ]);
  }
}

export const getDownloadUrl = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .inputValidator((d: unknown) => z.object({ orderItemId: z.string().uuid() }).parse(d))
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
    const ip = getRequest().headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    await getDb().query(
      "UPDATE order_items SET download_count = download_count + 1 WHERE id = $1",
      [item.id],
    );
    await getDb().query(
      "INSERT INTO download_logs (order_item_id, user_id, ip) VALUES ($1,$2,$3)",
      [item.id, context.userId, ip],
    );
    return {
      url: `/api/download/${item.id}`,
      remaining: item.download_limit - item.download_count - 1,
    };
  });

async function assertAdmin(context: { userId: string; isAdmin: boolean }) {
  if (!context.isAdmin) throw new Error("دسترسی غیرمجاز");
}

export const adminUpdateOrder = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .inputValidator((d: unknown) =>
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
    const order = await dbOne<any>("SELECT id, status FROM orders WHERE id = $1", [data.orderId]);
    if (!order) throw new Error("سفارش یافت نشد");
    if (data.action === "cancel") {
      if (order.status === "paid") throw new Error("سفارش پرداخت‌شده قابل لغو نیست");
      await getDb().query(
        "UPDATE orders SET status = 'cancelled', cancelled_at = now(), admin_note = $1 WHERE id = $2",
        [data.note ?? null, order.id],
      );
    } else if (data.action === "mark_paid") {
      if (order.status === "paid") throw new Error("سفارش قبلاً پرداخت شده");
      const fullOrder = await dbOne<any>("SELECT total FROM orders WHERE id = $1", [order.id]);
      await finalizePaidOrder(order.id, null, {
        refId: "MANUAL",
        cardPan: null,
        raw: { manual: true, note: data.note ?? null },
      });
      await getDb().query(
        "INSERT INTO payments (order_id, gateway, amount, status, ref_id, verified_at, raw) VALUES ($1,'manual',$2,'verified','MANUAL',now(),$3)",
        [order.id, Number(fullOrder?.total ?? 0), JSON.stringify({ note: data.note ?? null })],
      );
      if (data.note)
        await getDb().query("UPDATE orders SET admin_note = $1 WHERE id = $2", [
          data.note,
          order.id,
        ]);
    } else {
      const items = await dbQuery<any>(
        "SELECT id, product_id FROM order_items WHERE order_id = $1",
        [order.id],
      );
      for (const it of items) {
        const p = it.product_id
          ? await dbOne<any>("SELECT download_days FROM products WHERE id = $1", [it.product_id])
          : null;
        await getDb().query(
          "UPDATE order_items SET download_count = 0, download_expires_at = $1 WHERE id = $2",
          [new Date(Date.now() + (p?.download_days ?? 30) * 86400_000).toISOString(), it.id],
        );
      }
    }
    await getDb().query(
      "INSERT INTO audit_logs (actor_id, action, entity, entity_id, meta) VALUES ($1,$2,'order',$3,$4)",
      [
        context.userId,
        `order.${data.action}`,
        order.id,
        JSON.stringify({ note: data.note ?? null }),
      ],
    );
    return { ok: true };
  });

export const adminSetUserRole = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .inputValidator((d: unknown) =>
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
  .inputValidator((d: unknown) =>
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
    const paid = await dbQuery<any>("SELECT total FROM orders WHERE status = 'paid'");
    const pending = await dbOne<{ c: string }>(
      "SELECT COUNT(*)::text AS c FROM orders WHERE status = 'pending_payment'",
    );
    const users = await dbOne<{ c: string }>("SELECT COUNT(*)::text AS c FROM profiles");
    const products = await dbOne<{ c: string }>(
      "SELECT COUNT(*)::text AS c FROM products WHERE status = 'published'",
    );
    const messages = await dbOne<{ c: string }>(
      "SELECT COUNT(*)::text AS c FROM contact_messages WHERE is_read = false",
    );
    const recent = await dbQuery<any>(
      "SELECT id, order_number, customer_name, total, status, created_at FROM orders ORDER BY created_at DESC LIMIT 8",
    );
    const paid30 = await dbQuery<any>(
      "SELECT total, paid_at FROM orders WHERE status = 'paid' AND paid_at >= $1",
      [since30],
    );
    const revenue = paid.reduce((s: number, o: any) => s + Number(o.total), 0);
    const daily: Record<string, number> = {};
    for (let i = 29; i >= 0; i--)
      daily[new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10)] = 0;
    for (const o of paid30) {
      const k = (o.paid_at ?? "").slice(0, 10);
      if (k in daily) daily[k] = (daily[k] ?? 0) + Number(o.total);
    }
    return {
      revenue,
      paidOrders: paid.length,
      pendingOrders: Number(pending?.c ?? 0),
      users: Number(users?.c ?? 0),
      products: Number(products?.c ?? 0),
      unreadMessages: Number(messages?.c ?? 0),
      recent,
      daily: Object.entries(daily).map(([date, total]) => ({ date, total })),
    };
  });

export const adminDeleteProductFile = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .inputValidator((d: unknown) =>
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

export const adminSignImage = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .inputValidator((d: unknown) => z.object({ path: z.string().min(1) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    return { url: storageUrl(data.path) };
  });
