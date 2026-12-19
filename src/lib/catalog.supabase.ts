import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { contactSchema } from "./validation";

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

export const listFiltersSchema = z.object({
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
export type ListFilters = z.infer<typeof listFiltersSchema>;

const PRODUCT_SELECT =
  "id, slug, title, description, category_id, brand_id, model, vehicle, group_slugs, price, compare_at_price, stock, sold_count, status, is_featured, image_path, file_name, file_size, download_limit, download_days, created_at, category:categories(slug, name), brand:brands(slug, name, name_en)";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapProduct(row: any, images: Record<string, string>): PublicProduct {
  const { image_path, ...rest } = row;
  return { ...rest, image_url: image_path ? (images[image_path] ?? null) : null };
}

export const getCatalogMeta = createServerFn({ method: "GET" }).handler(async () => {
  const { createPublicClient } = await import("./supabase-public.server");
  const sb = createPublicClient();
  const [c, b, g] = await Promise.all([
    sb.from("categories").select("*").order("sort_order"),
    sb.from("brands").select("*").order("sort_order"),
    sb.from("product_groups").select("*").order("sort_order"),
  ]);
  if (c.error || b.error || g.error) throw new Error("خطا در دریافت اطلاعات دسته‌بندی");
  return {
    categories: c.data as CategoryRow[],
    brands: b.data as BrandRow[],
    groups: g.data as GroupRow[],
  };
});

export const listProducts = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => listFiltersSchema.parse(d ?? {}))
  .handler(async ({ data }) => {
    const { createPublicClient, signImagePaths } = await import("./supabase-public.server");
    const sb = createPublicClient();
    const pageSize = data.limit ?? PAGE_SIZE;
    const page = data.page ?? 1;
    let q = sb
      .from("products_public")
      .select(PRODUCT_SELECT, { count: "exact" })
      .eq("status", "published");

    if (data.category) {
      const { data: cat } = await sb
        .from("categories")
        .select("id")
        .eq("slug", data.category)
        .maybeSingle();
      if (!cat) return { items: [] as PublicProduct[], total: 0, page, pageSize };
      q = q.eq("category_id", cat.id);
    }
    if (data.brand) {
      const { data: br } = await sb
        .from("brands")
        .select("id")
        .eq("slug", data.brand)
        .maybeSingle();
      if (!br) return { items: [] as PublicProduct[], total: 0, page, pageSize };
      q = q.eq("brand_id", br.id);
    }
    if (data.group) q = q.contains("group_slugs", [data.group]);
    if (data.featured) q = q.eq("is_featured", true);
    if (data.minPrice != null) q = q.gte("price", data.minPrice);
    if (data.maxPrice != null && data.maxPrice > 0) q = q.lte("price", data.maxPrice);
    if (data.q) {
      const term = data.q
        .replace(/[%_,()*\\]/g, " ")
        .trim()
        .toLowerCase();
      if (term) {
        const words = term.split(/\s+/).filter(Boolean).slice(0, 5);
        for (const w of words) {
          const p = `%${w.replace(/[."]/g, " ")}%`;
          q = q.or(
            `title.ilike.${p},model.ilike.${p},vehicle.ilike.${p},slug.ilike.${p},file_name.ilike.${p}`,
          );
        }
      }
    }
    switch (data.sort) {
      case "price_asc":
        q = q.order("price", { ascending: true });
        break;
      case "price_desc":
        q = q.order("price", { ascending: false });
        break;
      case "popular":
        q = q.order("sold_count", { ascending: false }).order("created_at", { ascending: false });
        break;
      default:
        q = q.order("is_featured", { ascending: false }).order("created_at", { ascending: false });
    }
    const from = (page - 1) * pageSize;
    const { data: rows, count, error } = await q.range(from, from + pageSize - 1);
    if (error) throw new Error("خطا در دریافت محصولات");
    const images = await signImagePaths(
      sb,
      rows.map((r) => r.image_path),
    );
    return { items: rows.map((r) => mapProduct(r, images)), total: count ?? 0, page, pageSize };
  });

export const getProductBySlug = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ slug: z.string().min(1).max(160) }).parse(d))
  .handler(async ({ data }) => {
    const { createPublicClient, signImagePaths } = await import("./supabase-public.server");
    const sb = createPublicClient();
    const { data: row, error } = await sb
      .from("products_public")
      .select(PRODUCT_SELECT)
      .eq("slug", data.slug)
      .eq("status", "published")
      .maybeSingle();
    if (error) throw new Error("خطا در دریافت محصول");
    if (!row) return null;
    const { data: related } = await sb
      .from("products_public")
      .select(PRODUCT_SELECT)
      .eq("status", "published")
      .eq("brand_id", row.brand_id!)
      .neq("id", row.id)
      .order("created_at", { ascending: false })
      .limit(4);
    const images = await signImagePaths(sb, [
      row.image_path,
      ...(related ?? []).map((r) => r.image_path),
    ]);
    return {
      product: mapProduct(row, images),
      related: (related ?? []).map((r) => mapProduct(r, images)),
    };
  });

export const getProductsByIds = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ ids: z.array(z.string().uuid()).max(50) }).parse(d))
  .handler(async ({ data }) => {
    if (data.ids.length === 0) return [] as PublicProduct[];
    const { createPublicClient, signImagePaths } = await import("./supabase-public.server");
    const sb = createPublicClient();
    const { data: rows, error } = await sb
      .from("products_public")
      .select(PRODUCT_SELECT)
      .in("id", data.ids)
      .eq("status", "published");
    if (error) throw new Error("خطا در دریافت محصولات");
    const images = await signImagePaths(
      sb,
      rows.map((r) => r.image_path),
    );
    return rows.map((r) => mapProduct(r, images));
  });

export const getFaqs = createServerFn({ method: "GET" }).handler(async () => {
  const { createPublicClient } = await import("./supabase-public.server");
  const sb = createPublicClient();
  const { data, error } = await sb
    .from("faqs")
    .select("id, question, answer")
    .eq("is_published", true)
    .order("sort_order");
  if (error) throw new Error("خطا در دریافت سوالات");
  return data;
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

export const getSiteSettings = createServerFn({ method: "GET" }).handler(async () => {
  const { createPublicClient } = await import("./supabase-public.server");
  const sb = createPublicClient();
  const { data } = await sb
    .from("site_settings")
    .select("key, value")
    .in("key", ["store", "about"]);
  const map = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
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

export const submitContact = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => contactSchema.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // basic abuse guard: max 5 messages per hour per mobile/email
    const since = new Date(Date.now() - 3600_000).toISOString();
    const key = data.email || data.mobile;
    if (key) {
      const { count } = await supabaseAdmin
        .from("contact_messages")
        .select("id", { count: "exact", head: true })
        .gte("created_at", since)
        .or(`email.eq.${data.email || "-"},mobile.eq.${data.mobile || "-"}`);
      if ((count ?? 0) >= 5)
        return { ok: false as const, error: "تعداد پیام‌های ارسالی زیاد است. کمی بعد تلاش کنید." };
    }
    const { error } = await supabaseAdmin.from("contact_messages").insert({
      name: data.name,
      email: data.email || null,
      mobile: data.mobile || null,
      subject: data.subject || null,
      message: data.message,
    });
    if (error) return { ok: false as const, error: "ثبت پیام ناموفق بود" };
    return { ok: true as const };
  });
