/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { contactSchema } from "./validation";
import { dbQuery, dbOne } from "./db";
import { clientIp, isThrottled, recordThrottle } from "./custom-auth.server";
import { storageUrl } from "./storage.server";

export type CategoryRow = {
  id: string;
  slug: string;
  name: string;
  subtitle: string | null;
  description: string | null;
  sort_order: number;
};
export type BrandRow = {
  id: string;
  slug: string;
  name: string;
  name_en: string | null;
  sort_order: number;
};
export type GroupRow = { id: string; slug: string; label: string; sort_order: number };

export type PublicProduct = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  category_id: string;
  brand_id: string;
  model: string | null;
  vehicle: string | null;
  group_slugs: string[];
  price: number;
  compare_at_price: number | null;
  stock: number | null;
  sold_count: number;
  status: string;
  is_featured: boolean;
  image_url: string | null;
  file_name: string | null;
  file_size: number | null;
  download_limit: number;
  download_days: number;
  created_at: string;
  category: { slug: string; name: string } | null;
  brand: { slug: string; name: string; name_en: string | null } | null;
};

const PAGE_SIZE = 12;

// A function, not a module-level const: the client build strips every
// `.validator(...)` call, so a const schema would still be evaluated on the
// client and keep zod in the initial chunk.
function listFiltersSchema() {
  return z.object({
    q: z.string().trim().max(100).optional(),
    category: z.string().max(60).optional(),
    brand: z.string().max(60).optional(),
    group: z.string().max(60).optional(),
    sort: z.enum(["newest", "price_asc", "price_desc", "popular"]).optional(),
    page: z.coerce.number().int().min(1).max(500).optional(),
    minPrice: z.coerce.number().int().min(0).optional(),
    maxPrice: z.coerce.number().int().min(0).optional(),
    featured: z.boolean().optional(),
    limit: z.coerce.number().int().min(1).max(48).optional(),
  });
}
export type ListFilters = {
  q?: string | undefined;
  category?: string | undefined;
  brand?: string | undefined;
  group?: string | undefined;
  sort?: "newest" | "price_asc" | "price_desc" | "popular" | undefined;
  page?: number | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
  featured?: boolean | undefined;
  limit?: number | undefined;
};

function mapProduct(row: any): PublicProduct {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    category_id: row.category_id,
    brand_id: row.brand_id,
    model: row.model,
    vehicle: row.vehicle,
    group_slugs: row.group_slugs ?? [],
    price: Number(row.price),
    compare_at_price: row.compare_at_price == null ? null : Number(row.compare_at_price),
    stock: row.stock,
    sold_count: row.sold_count,
    status: row.status,
    is_featured: row.is_featured,
    image_url: row.image_path ? storageUrl(row.image_path) : null,
    file_name: row.file_name,
    file_size: row.file_size == null ? null : Number(row.file_size),
    download_limit: row.download_limit,
    download_days: row.download_days,
    created_at: row.created_at,
    category: row.category_slug ? { slug: row.category_slug, name: row.category_name } : null,
    brand: row.brand_slug
      ? { slug: row.brand_slug, name: row.brand_name, name_en: row.brand_name_en }
      : null,
  };
}

const PRODUCT_SELECT_SQL = `
  p.id, p.slug, p.title, p.description, p.category_id, p.brand_id, p.model, p.vehicle, p.group_slugs,
  p.price, p.compare_at_price, p.stock, p.sold_count, p.status, p.is_featured, p.image_path, p.file_name,
  p.file_size, p.download_limit, p.download_days, p.created_at,
  c.slug AS category_slug, c.name AS category_name,
  b.slug AS brand_slug, b.name AS brand_name, b.name_en AS brand_name_en
  FROM products p
  LEFT JOIN categories c ON c.id = p.category_id
  LEFT JOIN brands b ON b.id = p.brand_id`;

export const pgGetCatalogMeta = createServerFn({ method: "GET" }).handler(async () => {
  const [c, b, g] = await Promise.all([
    dbQuery<CategoryRow>(
      "SELECT id, slug, name, subtitle, description, sort_order FROM categories ORDER BY sort_order",
    ),
    dbQuery<BrandRow>("SELECT id, slug, name, name_en, sort_order FROM brands ORDER BY sort_order"),
    dbQuery<GroupRow>("SELECT id, slug, label, sort_order FROM product_groups ORDER BY sort_order"),
  ]);
  return { categories: c, brands: b, groups: g };
});

export const pgListProducts = createServerFn({ method: "GET" })
  .validator((d: unknown) => listFiltersSchema().parse(d ?? {}))
  .handler(async ({ data }) => {
    const pageSize = data.limit ?? PAGE_SIZE;
    const page = data.page ?? 1;
    const params: any[] = [];
    const where: string[] = ["p.status = 'published'"];

    if (data.category) {
      const cat = await dbOne<{ id: string }>("SELECT id FROM categories WHERE slug = $1", [
        data.category,
      ]);
      if (!cat) return { items: [] as PublicProduct[], total: 0, page, pageSize };
      params.push(cat.id);
      where.push(`p.category_id = $${params.length}`);
    }
    if (data.brand) {
      const br = await dbOne<{ id: string }>("SELECT id FROM brands WHERE slug = $1", [data.brand]);
      if (!br) return { items: [] as PublicProduct[], total: 0, page, pageSize };
      params.push(br.id);
      where.push(`p.brand_id = $${params.length}`);
    }
    if (data.group) {
      params.push(data.group);
      where.push(`$${params.length} = ANY(p.group_slugs)`);
    }
    if (data.featured) where.push("p.is_featured = true");
    if (data.minPrice != null) {
      params.push(data.minPrice);
      where.push(`p.price >= $${params.length}`);
    }
    if (data.maxPrice != null && data.maxPrice > 0) {
      params.push(data.maxPrice);
      where.push(`p.price <= $${params.length}`);
    }
    if (data.q) {
      const term = data.q
        .replace(/[%_,()*\\]/g, " ")
        .trim()
        .toLowerCase();
      if (term) {
        const words = term.split(/\s+/).filter(Boolean).slice(0, 5);
        const ors: string[] = [];
        for (const w of words) {
          const p = `%${w.replace(/[."]/g, " ")}%`;
          params.push(p);
          const idx = params.length;
          ors.push(
            `(p.title ILIKE $${idx} OR p.model ILIKE $${idx} OR p.vehicle ILIKE $${idx} OR p.slug ILIKE $${idx} OR p.file_name ILIKE $${idx})`,
          );
        }
        if (ors.length) where.push(ors.map((o) => `(${o})`).join(" AND "));
      }
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    let orderBy = "p.is_featured DESC, p.created_at DESC";
    switch (data.sort) {
      case "price_asc":
        orderBy = "p.price ASC";
        break;
      case "price_desc":
        orderBy = "p.price DESC";
        break;
      case "popular":
        orderBy = "p.sold_count DESC, p.created_at DESC";
        break;
    }

    const from = (page - 1) * pageSize;
    params.push(pageSize);
    const limitIdx = params.length;
    params.push(from);
    const offsetIdx = params.length;

    const rows = await dbQuery<any>(
      `SELECT ${PRODUCT_SELECT_SQL} ${whereSql} ORDER BY ${orderBy} LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      params,
    );
    const countRow = await dbOne<{ c: string }>(
      `SELECT COUNT(*)::text AS c FROM products p ${whereSql}`,
      params.slice(0, params.length - 2),
    );
    const total = countRow ? Number(countRow.c) : 0;
    return { items: rows.map(mapProduct), total, page, pageSize };
  });

export const pgGetProductBySlug = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.object({ slug: z.string().min(1).max(160) }).parse(d))
  .handler(async ({ data }) => {
    const row = await dbOne<any>(
      `SELECT ${PRODUCT_SELECT_SQL} WHERE p.slug = $1 AND p.status = 'published'`,
      [data.slug],
    );
    if (!row) return null;
    const related = await dbQuery<any>(
      `SELECT ${PRODUCT_SELECT_SQL} WHERE p.status = 'published' AND p.brand_id = $1 AND p.id <> $2 ORDER BY p.created_at DESC LIMIT 4`,
      [row.brand_id, row.id],
    );
    return { product: mapProduct(row), related: related.map(mapProduct) };
  });

export const pgGetProductsByIds = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ ids: z.array(z.string().uuid()).max(50) }).parse(d))
  .handler(async ({ data }) => {
    if (data.ids.length === 0) return [] as PublicProduct[];
    const params = data.ids.map((_, i) => `$${i + 1}`).join(",");
    const rows = await dbQuery<any>(
      `SELECT ${PRODUCT_SELECT_SQL} WHERE p.id IN (${params}) AND p.status = 'published'`,
      data.ids,
    );
    return rows.map(mapProduct);
  });

export const pgGetFaqs = createServerFn({ method: "GET" }).handler(async () => {
  return dbQuery<{ id: string; question: string; answer: string }>(
    "SELECT id, question, answer FROM faqs WHERE is_published = true ORDER BY sort_order",
  );
});

export type StoreSettings = {
  name: string;
  tagline: string;
  phone: string;
  email: string;
  telegram: string;
  instagram: string;
  address: string;
};
export type AboutSettings = { title: string; history: string[]; customers: string[] };

export const pgGetSiteSettings = createServerFn({ method: "GET" }).handler(async () => {
  const rows = await dbQuery<{ key: string; value: any }>(
    "SELECT key, value FROM site_settings WHERE key IN ('store', 'about')",
  );
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    store: (map["store"] ?? {
      name: "بانک ریمپ",
      tagline: "",
      phone: "",
      email: "",
      telegram: "",
      instagram: "",
      address: "",
    }) as StoreSettings,
    about: (map["about"] ?? { title: "درباره ما", history: [], customers: [] }) as AboutSettings,
  };
});

export const pgSubmitContact = createServerFn({ method: "POST" })
  .validator((d: unknown) => contactSchema.parse(d))
  .handler(async ({ data }) => {
    // Rate limit by IP and by contact details in the shared auth_throttle table.
    // The previous query compared against NULL, which matched nothing, so a visitor
    // who left both email and mobile empty could post without any limit.
    const ip = await clientIp();
    const keys = [
      ...(ip ? [`contact:${ip}`] : []),
      ...(data.email ? [`contact-email:${data.email}`] : []),
      ...(data.mobile ? [`contact-mobile:${data.mobile}`] : []),
    ];
    if (await isThrottled(keys, 5, 60)) {
      return { ok: false as const, error: "تعداد پیام‌های ارسالی زیاد است. کمی بعد تلاش کنید." };
    }
    await recordThrottle(keys, 60);
    await dbQuery(
      "INSERT INTO contact_messages (name, email, mobile, subject, message) VALUES ($1,$2,$3,$4,$5)",
      [data.name, data.email || null, data.mobile || null, data.subject || null, data.message],
    );
    return { ok: true as const };
  });

export const getCatalogMeta = pgGetCatalogMeta;
export const listProducts = pgListProducts;
export const getProductBySlug = pgGetProductBySlug;
export const getProductsByIds = pgGetProductsByIds;
export const getFaqs = pgGetFaqs;
export const getSiteSettings = pgGetSiteSettings;
export const submitContact = pgSubmitContact;
