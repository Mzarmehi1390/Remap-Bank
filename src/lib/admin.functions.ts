/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireCustomAuth } from "./custom-auth.middleware";
import { dbOne, dbQuery, getDb } from "./db";
import { productSchema, couponSchema } from "./validation";

function iso(v: any): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}
function num(v: any): number {
  return Number(v ?? 0);
}
function nullableNum(v: any): number | null {
  return v == null ? null : Number(v);
}
async function assertAdmin(context: { isAdmin: boolean }) {
  if (!context.isAdmin) throw new Error("دسترسی غیرمجاز");
}
function safeLike(q: string) {
  return q
    .trim()
    .replace(/[%_,()*\\]/g, " ")
    .trim();
}

// ===== Products =====
export const adminMeta = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const [c, b, g] = await Promise.all([
      dbQuery<{ id: string; name: string }>("SELECT id, name FROM categories ORDER BY sort_order"),
      dbQuery<{ id: string; name: string }>("SELECT id, name FROM brands ORDER BY sort_order"),
      dbQuery<{ slug: string; label: string }>(
        "SELECT slug, label FROM product_groups ORDER BY sort_order",
      ),
    ]);
    return { cats: c, brands: b, groups: g };
  });

export type AdminProductRow = {
  id: string;
  title: string;
  slug: string;
  price: number;
  status: "draft" | "published" | "archived";
  stock: number | null;
  sold_count: number;
  is_featured: boolean;
  file_path: string | null;
};

export const adminListProducts = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ q: z.string().max(100).optional() }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const safe = safeLike(data.q ?? "");
    const res = safe
      ? await getDb().query(
          `SELECT id, title, slug, price, status, stock, sold_count, is_featured, file_path
           FROM products WHERE title ILIKE $1 ORDER BY created_at DESC LIMIT 200`,
          [`%${safe}%`],
        )
      : await getDb().query(
          `SELECT id, title, slug, price, status, stock, sold_count, is_featured, file_path
           FROM products ORDER BY created_at DESC LIMIT 200`,
        );
    return (res.rows as any[]).map<AdminProductRow>((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      price: num(p.price),
      status: p.status,
      stock: nullableNum(p.stock),
      sold_count: num(p.sold_count),
      is_featured: !!p.is_featured,
      file_path: p.file_path,
    }));
  });

export const adminGetProduct = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const p = await dbOne<any>("SELECT * FROM products WHERE id = $1", [data.id]);
    if (!p) return null;
    return {
      ...p,
      price: num(p.price),
      compare_at_price: nullableNum(p.compare_at_price),
      stock: nullableNum(p.stock),
      file_size: nullableNum(p.file_size),
      sold_count: num(p.sold_count),
      created_at: iso(p.created_at),
      updated_at: iso(p.updated_at),
    };
  });

export const adminSaveProduct = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        row: z.unknown(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    // The admin form sends null for empty optional text fields.
    const saveSchema = productSchema.extend({
      description: z.string().trim().max(5000).nullable().optional(),
      model: z.string().trim().max(120).nullable().optional(),
      vehicle: z.string().trim().max(120).nullable().optional(),
    });
    const p = saveSchema.parse(data.row);
    const values = [
      p.title,
      p.slug,
      p.description || null,
      p.category_id,
      p.brand_id,
      p.model || null,
      p.vehicle || null,
      p.group_slugs,
      p.price,
      p.compare_at_price ?? null,
      p.stock ?? null,
      p.status,
      p.is_featured,
      p.download_limit,
      p.download_days,
    ];
    try {
      if (data.id) {
        const row = await dbOne<{ id: string }>(
          `UPDATE products SET title=$1, slug=$2, description=$3, category_id=$4, brand_id=$5,
             model=$6, vehicle=$7, group_slugs=$8, price=$9, compare_at_price=$10, stock=$11,
             status=$12, is_featured=$13, download_limit=$14, download_days=$15
           WHERE id=$16 RETURNING id`,
          [...values, data.id],
        );
        if (!row) throw new Error("محصول یافت نشد");
        return { id: row.id };
      }
      const row = await dbOne<{ id: string }>(
        `INSERT INTO products (title, slug, description, category_id, brand_id, model, vehicle,
           group_slugs, price, compare_at_price, stock, status, is_featured, download_limit, download_days)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
        values,
      );
      if (!row) throw new Error("ثبت محصول ناموفق بود");
      return { id: row.id };
    } catch (e: any) {
      if (e?.code === "23505") throw new Error("این اسلاگ قبلاً استفاده شده");
      throw e;
    }
  });

export const adminDeleteProduct = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    // order_items.product_id is ON DELETE SET NULL, so deleting a product that is
    // part of an order would leave paid buyers without their download. Archive it
    // instead so the files stay available; a product nobody bought is removed.
    const used = await dbOne<{ exists: boolean }>(
      "SELECT EXISTS (SELECT 1 FROM order_items WHERE product_id = $1) AS exists",
      [data.id],
    );
    if (used?.exists) {
      await getDb().query("UPDATE products SET status = 'archived' WHERE id = $1", [data.id]);
      return { archived: true };
    }
    const p = await dbOne<{ image_path: string | null; file_path: string | null }>(
      "SELECT image_path, file_path FROM products WHERE id = $1",
      [data.id],
    );
    await getDb().query("DELETE FROM products WHERE id = $1", [data.id]);
    if (p) {
      const { deleteFile } = await import("./storage.server");
      if (p.image_path) await deleteFile(p.image_path);
      if (p.file_path) await deleteFile(p.file_path);
    }
    return { archived: false };
  });

// ===== Coupons =====
export type AdminCoupon = {
  id: string;
  code: string;
  type: "percent" | "fixed";
  value: number;
  min_total: number;
  max_uses: number | null;
  used_count: number;
  is_active: boolean;
  expires_at: string | null;
  created_at: string;
};

export const adminListCoupons = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const rows = await dbQuery<any>("SELECT * FROM coupons ORDER BY created_at DESC");
    return rows.map<AdminCoupon>((c) => ({
      id: c.id,
      code: c.code,
      type: c.type,
      value: num(c.value),
      min_total: num(c.min_total),
      max_uses: nullableNum(c.max_uses),
      used_count: num(c.used_count),
      is_active: !!c.is_active,
      expires_at: iso(c.expires_at),
      created_at: iso(c.created_at) ?? "",
    }));
  });

export const adminCreateCoupon = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ row: z.unknown() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const c = couponSchema.parse(data.row);
    try {
      await getDb().query(
        `INSERT INTO coupons (code, type, value, min_total, max_uses, starts_at, expires_at, is_active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          c.code,
          c.type,
          c.value,
          c.min_total,
          c.max_uses ?? null,
          c.starts_at ?? null,
          c.expires_at ?? null,
          c.is_active,
        ],
      );
      return { ok: true };
    } catch (e: any) {
      if (e?.code === "23505") throw new Error("این کد قبلاً وجود دارد");
      throw e;
    }
  });

export const adminToggleCoupon = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid(), isActive: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    await getDb().query("UPDATE coupons SET is_active = $1 WHERE id = $2", [
      data.isActive,
      data.id,
    ]);
    return { ok: true };
  });

export const adminDeleteCoupon = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    try {
      await getDb().query("DELETE FROM coupons WHERE id = $1", [data.id]);
      return { ok: true };
    } catch (e: any) {
      if (e?.code === "23503") throw new Error("کد در سفارش استفاده شده");
      throw e;
    }
  });

// ===== Orders (read) =====
export type AdminOrder = {
  id: string;
  order_number: number;
  status: string;
  total: number;
  discount: number;
  coupon_code: string | null;
  customer_name: string;
  customer_mobile: string;
  customer_email: string | null;
  created_at: string;
  admin_note: string | null;
  items: {
    id: string;
    title: string;
    unit_price: number;
    download_count: number;
    download_limit: number;
  }[];
};

export const adminListOrders = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z
      .object({
        status: z.enum(["all", "pending_payment", "paid", "cancelled", "failed"]).default("all"),
        q: z.string().max(100).optional(),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const params: any[] = [];
    const where: string[] = [];
    if (data.status !== "all") {
      params.push(data.status);
      where.push(`o.status = $${params.length}`);
    }
    const s = (data.q ?? "").trim();
    const safe = safeLike(s);
    if (safe) {
      if (/^\d+$/.test(safe)) {
        params.push(Number(safe));
        where.push(`o.order_number = $${params.length}`);
      } else {
        params.push(`%${safe}%`);
        where.push(
          `(o.customer_name ILIKE $${params.length} OR o.customer_mobile ILIKE $${params.length})`,
        );
      }
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const res = await getDb().query(
      `SELECT o.id, o.order_number, o.status, o.total, o.discount, o.coupon_code,
              o.customer_name, o.customer_mobile, o.customer_email, o.created_at, o.admin_note,
        COALESCE(
          json_agg(json_build_object(
            'id', oi.id, 'title', oi.title, 'unit_price', oi.unit_price,
            'download_count', oi.download_count, 'download_limit', oi.download_limit
          ) ORDER BY oi.created_at) FILTER (WHERE oi.id IS NOT NULL),
          '[]'
        ) AS items
       FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id
       ${whereSql}
       GROUP BY o.id
       ORDER BY o.created_at DESC
       LIMIT 100`,
      params,
    );
    return (res.rows as any[]).map<AdminOrder>((o) => ({
      id: o.id,
      order_number: num(o.order_number),
      status: o.status,
      total: num(o.total),
      discount: num(o.discount),
      coupon_code: o.coupon_code,
      customer_name: o.customer_name,
      customer_mobile: o.customer_mobile,
      customer_email: o.customer_email,
      created_at: iso(o.created_at) ?? "",
      admin_note: o.admin_note,
      items: (o.items as any[]).map((it) => ({
        id: it.id,
        title: it.title,
        unit_price: num(it.unit_price),
        download_count: num(it.download_count),
        download_limit: num(it.download_limit),
      })),
    }));
  });

// ===== Users (read) =====
export type AdminUser = {
  id: string;
  email: string | null;
  full_name: string | null;
  mobile: string | null;
  is_active: boolean;
  created_at: string;
  isAdmin: boolean;
};

export const adminListUsers = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ q: z.string().max(100).optional() }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const safe = safeLike(data.q ?? "");
    const params: any[] = [];
    let whereSql = "";
    if (safe) {
      params.push(`%${safe}%`);
      whereSql = `WHERE (email ILIKE $1 OR full_name ILIKE $1 OR mobile ILIKE $1)`;
    }
    const rows = await dbQuery<any>(
      `SELECT p.id, p.email, p.full_name, p.mobile, p.is_active, p.created_at,
        EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = p.id AND r.role = 'admin') AS is_admin
       FROM profiles p ${whereSql} ORDER BY p.created_at DESC LIMIT 200`,
      params,
    );
    return rows.map<AdminUser>((u) => ({
      id: u.id,
      email: u.email,
      full_name: u.full_name,
      mobile: u.mobile,
      is_active: !!u.is_active,
      created_at: iso(u.created_at) ?? "",
      isAdmin: !!u.is_admin,
    }));
  });

// ===== Contact messages =====
export const adminListMessages = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const rows = await dbQuery<any>(
      "SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 200",
    );
    return rows.map((m) => ({ ...m, created_at: iso(m.created_at) ?? "" }));
  });

export const adminSetMessageRead = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid(), isRead: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    await getDb().query("UPDATE contact_messages SET is_read = $1 WHERE id = $2", [
      data.isRead,
      data.id,
    ]);
    return { ok: true };
  });

export const adminDeleteMessage = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    await getDb().query("DELETE FROM contact_messages WHERE id = $1", [data.id]);
    return { ok: true };
  });

// ===== Settings & FAQs =====
export type AdminFaq = {
  id: string;
  question: string;
  answer: string;
  sort_order: number;
  is_published: boolean;
};

export const adminGetSettings = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const [s, f] = await Promise.all([
      dbQuery<{ key: string; value: any }>(
        "SELECT key, value FROM site_settings WHERE key IN ('store','about','payment','smtp')",
      ),
      dbQuery<any>(
        "SELECT id, question, answer, sort_order, is_published FROM faqs ORDER BY sort_order, id",
      ),
    ]);
    return {
      settings: s,
      faqs: f.map<AdminFaq>((x) => ({
        id: x.id,
        question: x.question,
        answer: x.answer,
        sort_order: num(x.sort_order),
        is_published: !!x.is_published,
      })),
    };
  });

export const adminSaveSetting = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z
      .object({
        key: z.enum(["store", "about", "payment", "smtp"]),
        value: z.unknown(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    await getDb().query(
      `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2::jsonb, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [data.key, JSON.stringify(data.value ?? {})],
    );
    return { ok: true };
  });

export const adminAddFaq = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z
      .object({
        question: z.string().trim().min(3).max(500),
        answer: z.string().trim().min(3).max(5000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const max = await dbOne<{ m: string }>(
      "SELECT COALESCE(MAX(sort_order), 0)::text AS m FROM faqs",
    );
    await getDb().query(
      "INSERT INTO faqs (question, answer, sort_order, is_published) VALUES ($1,$2,$3,true)",
      [data.question, data.answer, Number(max?.m ?? 0) + 1],
    );
    return { ok: true };
  });

export const adminUpdateFaq = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        question: z.string().trim().min(3).max(500),
        answer: z.string().trim().min(3).max(5000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    await getDb().query("UPDATE faqs SET question = $1, answer = $2 WHERE id = $3", [
      data.question,
      data.answer,
      data.id,
    ]);
    return { ok: true };
  });

export const adminToggleFaq = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid(), isPublished: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    await getDb().query("UPDATE faqs SET is_published = $1 WHERE id = $2", [
      data.isPublished,
      data.id,
    ]);
    return { ok: true };
  });

export const adminDeleteFaq = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    await getDb().query("DELETE FROM faqs WHERE id = $1", [data.id]);
    return { ok: true };
  });
