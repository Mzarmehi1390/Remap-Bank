import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { checkoutSchema } from "./validation";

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
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("site_settings")
    .select("value")
    .eq("key", "payment")
    .maybeSingle();
  const v = (data?.value ?? {}) as { zarinpal_sandbox?: boolean };
  return { sandbox: v.zarinpal_sandbox !== false };
}

function requestOrigin(): string {
  const req = getRequest();
  const url = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const hostHeader = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  return `${proto}://${hostHeader}`;
}

/** Price cart items server-side. */
export const quoteCart = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ items: cartItemsSchema, couponCode: z.string().trim().max(40).optional() }).parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ids = data.items.map((i) => i.productId);
    const { data: products, error } = await supabaseAdmin
      .from("products")
      .select("id, title, price, stock, status")
      .in("id", ids);
    if (error) throw new Error("خطا در محاسبه سبد خرید");
    const lines = data.items.map((i) => {
      const p = products.find((x) => x.id === i.productId);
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
      const { data: c } = await supabaseAdmin
        .from("coupons")
        .select("*")
        .eq("code", data.couponCode.toUpperCase())
        .maybeSingle();
      const r = evaluateCoupon(c as CouponRow | null, subtotal);
      if (r.ok) discount = r.discount;
      else couponError = r.error;
    }
    return { lines, subtotal, discount, total: Math.max(0, subtotal - discount), couponError };
  });

export const createOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => checkoutSchema.extend({ items: cartItemsSchema }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("is_active, email")
      .eq("id", userId)
      .maybeSingle();
    if (profile && !profile.is_active) throw new Error("حساب کاربری شما غیرفعال شده است");

    const ids = data.items.map((i) => i.productId);
    const { data: products, error } = await supabaseAdmin
      .from("products")
      .select("id, title, price, stock, status, download_limit")
      .in("id", ids);
    if (error) throw new Error("خطا در ثبت سفارش");
    const items: {
      product_id: string;
      title: string;
      unit_price: number;
      quantity: number;
      download_limit: number;
    }[] = [];
    for (const i of data.items) {
      const p = products.find((x) => x.id === i.productId);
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
      const { data: c } = await supabaseAdmin
        .from("coupons")
        .select("*")
        .eq("code", data.couponCode.toUpperCase())
        .maybeSingle();
      const r = evaluateCoupon(c as CouponRow | null, subtotal);
      if (!r.ok) throw new Error(r.error);
      discount = r.discount;
      coupon = r.coupon;
    }
    const total = Math.max(0, subtotal - discount);
    if (total <= 0) throw new Error("مبلغ سفارش نامعتبر است");

    // cancel stale pending orders of this user (keeps account tidy)
    await supabaseAdmin
      .from("orders")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("status", "pending_payment")
      .lt("created_at", new Date(Date.now() - 24 * 3600_000).toISOString());

    const { data: order, error: oErr } = await supabaseAdmin
      .from("orders")
      .insert({
        user_id: userId,
        subtotal,
        discount,
        total,
        coupon_id: coupon?.id ?? null,
        coupon_code: coupon?.code ?? null,
        customer_name: data.customerName,
        customer_mobile: data.customerMobile,
        customer_email: data.customerEmail || profile?.email || null,
        note: data.note || null,
      })
      .select("id, order_number")
      .single();
    if (oErr || !order) throw new Error("ثبت سفارش ناموفق بود");
    const { error: iErr } = await supabaseAdmin
      .from("order_items")
      .insert(items.map((it) => ({ ...it, order_id: order.id })));
    if (iErr) {
      await supabaseAdmin.from("orders").delete().eq("id", order.id);
      throw new Error("ثبت اقلام سفارش ناموفق بود");
    }
    // update profile mobile/name if empty
    await supabaseAdmin
      .from("profiles")
      .update({ mobile: data.customerMobile, full_name: data.customerName })
      .eq("id", userId)
      .is("mobile", null);
    await supabaseAdmin.from("cart_items").delete().eq("user_id", userId);
    return { orderId: order.id, orderNumber: order.order_number, total };
  });

export const startPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ orderId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { zarinpalRequest, GatewayError } = await import("./zarinpal.server");
    const { data: order } = await supabaseAdmin
      .from("orders")
      .select("*")
      .eq("id", data.orderId)
      .eq("user_id", context.userId)
      .maybeSingle();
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
      await supabaseAdmin.from("payments").insert({
        order_id: order.id,
        gateway: sandbox ? "zarinpal-sandbox" : "zarinpal",
        authority: r.authority,
        amount: Number(order.total),
        raw: r.raw as never,
      });
      return { alreadyPaid: false as const, redirectUrl: r.redirectUrl };
    } catch (e) {
      if (e instanceof GatewayError) throw new Error(e.message);
      console.error(e);
      throw new Error("شروع پرداخت ناموفق بود");
    }
  });

/** Public: called from the payment callback page. Authority acts as the lookup key; ZarinPal is the source of truth. */
export const verifyPayment = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({ authority: z.string().min(6).max(120), status: z.string().max(10).optional() })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { zarinpalVerify, GatewayError } = await import("./zarinpal.server");
    const { data: payment } = await supabaseAdmin
      .from("payments")
      .select("*, order:orders(*)")
      .eq("authority", data.authority)
      .maybeSingle();
    if (!payment || !payment.order)
      return {
        ok: false as const,
        error: "تراکنش یافت نشد",
        orderNumber: null as number | null,
        orderId: null as string | null,
        refId: null as string | null,
      };
    const order = payment.order;
    const base = { orderNumber: order.order_number, orderId: order.id };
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
      await supabaseAdmin
        .from("payments")
        .update({ status: "failed", raw: { cancelled_by_user: true } as never })
        .eq("id", payment.id);
      return { ok: false as const, ...base, refId: null, error: "پرداخت توسط شما لغو شد" };
    }
    const sandbox = payment.gateway === "zarinpal-sandbox";
    let v: Awaited<ReturnType<typeof zarinpalVerify>>;
    try {
      v = await zarinpalVerify({
        sandbox,
        amount: Number(payment.amount),
        authority: data.authority,
      });
    } catch (e) {
      const msg = e instanceof GatewayError ? e.message : "تأیید پرداخت ناموفق بود";
      return { ok: false as const, ...base, refId: null, error: msg, retryable: true };
    }
    if (!v.ok) {
      await supabaseAdmin
        .from("payments")
        .update({ status: "failed", raw: v.raw as never })
        .eq("id", payment.id);
      return { ok: false as const, ...base, refId: null, error: `پرداخت تأیید نشد (کد ${v.code})` };
    }
    await finalizePaidOrder(order.id, payment.id, {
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
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const now = new Date();
  if (paymentId) {
    await supabaseAdmin
      .from("payments")
      .update({
        status: "verified",
        ref_id: info.refId,
        card_pan: info.cardPan,
        raw: info.raw as never,
        verified_at: now.toISOString(),
      })
      .eq("id", paymentId);
  }
  const { data: order } = await supabaseAdmin
    .from("orders")
    .select("id, status, coupon_id")
    .eq("id", orderId)
    .single();
  if (!order || order.status === "paid") return;
  await supabaseAdmin
    .from("orders")
    .update({ status: "paid", paid_at: now.toISOString() })
    .eq("id", orderId);
  const { data: items } = await supabaseAdmin
    .from("order_items")
    .select("id, product_id, quantity")
    .eq("order_id", orderId);
  for (const it of items ?? []) {
    if (!it.product_id) continue;
    const { data: p } = await supabaseAdmin
      .from("products")
      .select("download_days, download_limit, stock, sold_count")
      .eq("id", it.product_id)
      .single();
    const days = p?.download_days ?? 30;
    await supabaseAdmin
      .from("order_items")
      .update({
        download_expires_at: new Date(now.getTime() + days * 86400_000).toISOString(),
        download_limit: p?.download_limit ?? 5,
      })
      .eq("id", it.id);
    if (p) {
      await supabaseAdmin
        .from("products")
        .update({
          sold_count: p.sold_count + it.quantity,
          stock: p.stock == null ? null : Math.max(0, p.stock - it.quantity),
        })
        .eq("id", it.product_id);
    }
  }
  if (order.coupon_id) {
    const { data: c } = await supabaseAdmin
      .from("coupons")
      .select("used_count")
      .eq("id", order.coupon_id)
      .single();
    if (c)
      await supabaseAdmin
        .from("coupons")
        .update({ used_count: c.used_count + 1 })
        .eq("id", order.coupon_id);
  }
}

export const getDownloadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ orderItemId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { FILE_BUCKET } = await import("./supabase-public.server");
    const { data: item } = await supabaseAdmin
      .from("order_items")
      .select(
        "id, product_id, download_count, download_limit, download_expires_at, order:orders(user_id, status)",
      )
      .eq("id", data.orderItemId)
      .maybeSingle();
    if (!item || !item.order || item.order.user_id !== context.userId)
      throw new Error("دسترسی غیرمجاز");
    if (item.order.status !== "paid") throw new Error("این سفارش پرداخت نشده است");
    if (item.download_expires_at && new Date(item.download_expires_at).getTime() < Date.now())
      throw new Error("مهلت دانلود این فایل به پایان رسیده است");
    if (item.download_count >= item.download_limit)
      throw new Error("سقف تعداد دانلود این فایل تمام شده است");
    if (!item.product_id) throw new Error("محصول حذف شده است");
    const { data: product } = await supabaseAdmin
      .from("products")
      .select("file_path, file_name")
      .eq("id", item.product_id)
      .single();
    if (!product?.file_path)
      throw new Error("فایل این محصول هنوز بارگذاری نشده است. با پشتیبانی تماس بگیرید.");
    const { data: signed, error } = await supabaseAdmin.storage
      .from(FILE_BUCKET)
      .createSignedUrl(product.file_path, 300, { download: product.file_name ?? true });
    if (error || !signed) throw new Error("ایجاد لینک دانلود ناموفق بود");
    const ip = getRequest().headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    await supabaseAdmin
      .from("order_items")
      .update({ download_count: item.download_count + 1 })
      .eq("id", item.id);
    await supabaseAdmin
      .from("download_logs")
      .insert({ order_item_id: item.id, user_id: context.userId, ip });
    return { url: signed.signedUrl, remaining: item.download_limit - item.download_count - 1 };
  });

// ================= Admin =================
async function assertAdmin(context: {
  supabase: {
    rpc: (
      fn: "has_role",
      args: { _user_id: string; _role: "admin" | "user" },
    ) => PromiseLike<{ data: unknown }>;
  };
  userId: string;
}) {
  const { data } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (!data) throw new Error("دسترسی غیرمجاز");
}

export const adminUpdateOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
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
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order } = await supabaseAdmin
      .from("orders")
      .select("id, status")
      .eq("id", data.orderId)
      .maybeSingle();
    if (!order) throw new Error("سفارش یافت نشد");
    if (data.action === "cancel") {
      if (order.status === "paid") throw new Error("سفارش پرداخت‌شده قابل لغو نیست");
      await supabaseAdmin
        .from("orders")
        .update({
          status: "cancelled",
          cancelled_at: new Date().toISOString(),
          admin_note: data.note ?? null,
        })
        .eq("id", order.id);
    } else if (data.action === "mark_paid") {
      if (order.status === "paid") throw new Error("سفارش قبلاً پرداخت شده");
      const { data: fullOrder } = await supabaseAdmin
        .from("orders")
        .select("total")
        .eq("id", order.id)
        .single();
      await finalizePaidOrder(order.id, null, {
        refId: "MANUAL",
        cardPan: null,
        raw: { manual: true, note: data.note ?? null },
      });
      await supabaseAdmin.from("payments").insert({
        order_id: order.id,
        gateway: "manual",
        amount: Number(fullOrder?.total ?? 0),
        status: "verified",
        ref_id: "MANUAL",
        verified_at: new Date().toISOString(),
        raw: { note: data.note ?? null } as never,
      });
      if (data.note)
        await supabaseAdmin.from("orders").update({ admin_note: data.note }).eq("id", order.id);
    } else {
      const { data: items } = await supabaseAdmin
        .from("order_items")
        .select("id, product_id")
        .eq("order_id", order.id);
      for (const it of items ?? []) {
        const { data: p } = it.product_id
          ? await supabaseAdmin
              .from("products")
              .select("download_days")
              .eq("id", it.product_id)
              .single()
          : { data: null };
        await supabaseAdmin
          .from("order_items")
          .update({
            download_count: 0,
            download_expires_at: new Date(
              Date.now() + (p?.download_days ?? 30) * 86400_000,
            ).toISOString(),
          })
          .eq("id", it.id);
      }
    }
    await supabaseAdmin.from("audit_logs").insert({
      actor_id: context.userId,
      action: `order.${data.action}`,
      entity: "order",
      entity_id: order.id,
      meta: { note: data.note ?? null } as never,
    });
    return { ok: true };
  });

export const adminSetUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ userId: z.string().uuid(), makeAdmin: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.userId === context.userId && !data.makeAdmin)
      throw new Error("نمی‌توانید نقش مدیر خودتان را حذف کنید");
    if (data.makeAdmin) {
      await supabaseAdmin
        .from("user_roles")
        .upsert({ user_id: data.userId, role: "admin" }, { onConflict: "user_id,role" });
    } else {
      await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", data.userId)
        .eq("role", "admin");
    }
    await supabaseAdmin.from("audit_logs").insert({
      actor_id: context.userId,
      action: data.makeAdmin ? "user.grant_admin" : "user.revoke_admin",
      entity: "user",
      entity_id: data.userId,
    });
    return { ok: true };
  });

export const adminSetUserActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ userId: z.string().uuid(), isActive: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.userId === context.userId) throw new Error("نمی‌توانید حساب خودتان را غیرفعال کنید");
    await supabaseAdmin.from("profiles").update({ is_active: data.isActive }).eq("id", data.userId);
    await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      ban_duration: data.isActive ? "none" : "876000h",
    });
    await supabaseAdmin.from("audit_logs").insert({
      actor_id: context.userId,
      action: data.isActive ? "user.activate" : "user.deactivate",
      entity: "user",
      entity_id: data.userId,
    });
    return { ok: true };
  });

export const adminGetStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since30 = new Date(Date.now() - 30 * 86400_000).toISOString();
    const [paid, pending, users, products, messages, recent, paid30] = await Promise.all([
      supabaseAdmin.from("orders").select("total", { count: "exact" }).eq("status", "paid"),
      supabaseAdmin
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending_payment"),
      supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
      supabaseAdmin
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("status", "published"),
      supabaseAdmin
        .from("contact_messages")
        .select("id", { count: "exact", head: true })
        .eq("is_read", false),
      supabaseAdmin
        .from("orders")
        .select("id, order_number, customer_name, total, status, created_at")
        .order("created_at", { ascending: false })
        .limit(8),
      supabaseAdmin
        .from("orders")
        .select("total, paid_at")
        .eq("status", "paid")
        .gte("paid_at", since30),
    ]);
    const revenue = (paid.data ?? []).reduce((s, o) => s + Number(o.total), 0);
    const daily: Record<string, number> = {};
    for (let i = 29; i >= 0; i--)
      daily[new Date(Date.now() - i * 86400_000).toISOString().slice(0, 10)] = 0;
    for (const o of paid30.data ?? []) {
      const k = (o.paid_at ?? "").slice(0, 10);
      if (k in daily) daily[k] = (daily[k] ?? 0) + Number(o.total);
    }
    return {
      revenue,
      paidOrders: paid.count ?? 0,
      pendingOrders: pending.count ?? 0,
      users: users.count ?? 0,
      products: products.count ?? 0,
      unreadMessages: messages.count ?? 0,
      recent: recent.data ?? [],
      daily: Object.entries(daily).map(([date, total]) => ({ date, total })),
    };
  });

export const adminDeleteProductFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ productId: z.string().uuid(), kind: z.enum(["file", "image"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { FILE_BUCKET, IMAGE_BUCKET } = await import("./supabase-public.server");
    const { data: p } = await supabaseAdmin
      .from("products")
      .select("file_path, image_path")
      .eq("id", data.productId)
      .single();
    if (!p) throw new Error("محصول یافت نشد");
    if (data.kind === "file" && p.file_path) {
      await supabaseAdmin.storage.from(FILE_BUCKET).remove([p.file_path]);
      await supabaseAdmin
        .from("products")
        .update({ file_path: null, file_name: null, file_size: null })
        .eq("id", data.productId);
    }
    if (data.kind === "image" && p.image_path) {
      await supabaseAdmin.storage.from(IMAGE_BUCKET).remove([p.image_path]);
      await supabaseAdmin.from("products").update({ image_path: null }).eq("id", data.productId);
    }
    return { ok: true };
  });

/** Signed image URL for admin previews. */
export const adminSignImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ path: z.string().min(1) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { IMAGE_BUCKET } = await import("./supabase-public.server");
    const { data: s } = await supabaseAdmin.storage
      .from(IMAGE_BUCKET)
      .createSignedUrl(data.path, 3600);
    return { url: s?.signedUrl ?? null };
  });
