/* eslint-disable @typescript-eslint/no-explicit-any */
// Built-in CMS server core. Runs only on the server (file name ends with .server.ts).
// All public reads come from cms_live. All publishes pass the validation pipeline.
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { dbOne, dbQuery, getDb } from "./db";
import { deleteFile, storageUrl } from "./storage.server";
import { BlockRenderer } from "@/components/cms/BlockRenderer";
import {
  APPROVED_TEMPLATES,
  RESERVED_SLUGS,
  extractLinks,
  slugify,
  validateCmsContent,
  validateResolvedPayload,
  type CmsBlock,
  type CmsDraftInput,
  type CmsExistingRef,
  type CmsMediaLite,
  type CmsTemplate,
  type ResolvedBlock,
  type ResolvedImage,
  type ValidationContext,
  type ValidationResult,
} from "./cms-validation";

export type CmsEntityType = "page" | "post";

export type CmsSeoPayload = {
  title: string;
  description: string;
  canonical: string;
  ogImage: string | null;
  noindex: boolean;
};

export type CmsPayload = {
  entityType: CmsEntityType;
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  template: CmsTemplate;
  blocks: ResolvedBlock[];
  seo: CmsSeoPayload;
  publishedAt: string;
  category?: { id: string; name: string; slug: string } | null;
  tags?: { name: string; slug: string }[];
  author?: string;
  featured?: ResolvedImage | null;
};

export type CmsMediaRow = CmsMediaLite & {
  filename: string;
  caption: string | null;
  path: string;
  created_at: string;
};

export type PublishResult = ValidationResult & { ok: boolean; payload?: CmsPayload };

const STATIC_ROUTES = new Set([
  "/",
  "/shop",
  "/about",
  "/faq",
  "/contact",
  "/terms",
  "/cart",
  "/checkout",
  "/auth",
  "/blog",
  "/account",
  "/account/orders",
  "/account/wishlist",
  "/reset-password",
]);

export function getBaseUrl(): string {
  return (process.env["PUBLIC_URL"] || "https://remapbank.ir").replace(/\/+$/, "");
}

function iso(v: any): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

// ===== Settings =====
export async function getCmsSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await dbOne<{ value: T }>("SELECT value FROM cms_settings WHERE key = $1", [key]);
  if (!row) return fallback;
  if (
    row.value &&
    typeof row.value === "object" &&
    !Array.isArray(row.value) &&
    fallback &&
    typeof fallback === "object" &&
    !Array.isArray(fallback)
  ) {
    return { ...(fallback as any), ...(row.value as any) } as T;
  }
  return row.value as T;
}

export async function setCmsSetting(key: string, value: unknown): Promise<void> {
  await getDb().query(
    `INSERT INTO cms_settings (key, value, updated_at) VALUES ($1, $2::jsonb, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [key, JSON.stringify(value ?? {})],
  );
}

export type RobotsSettings = { index: boolean; disallow: string[] };
export type OrganizationSettings = { name: string; logoUrl: string; sameAs: string[] };
export type DefaultsSettings = { titleSuffix: string; ogImageId: string | null };
export type BlogSettings = {
  title: string;
  description: string;
  perPage: number;
  defaultAuthor: string;
};

export async function getCmsSeoSettings() {
  const [robots, organization, defaults] = await Promise.all([
    getCmsSetting<RobotsSettings>("robots", { index: true, disallow: [] }),
    getCmsSetting<OrganizationSettings>("organization", {
      name: "بانک ریمپ",
      logoUrl: "",
      sameAs: [],
    }),
    getCmsSetting<DefaultsSettings>("defaults", { titleSuffix: "بانک ریمپ", ogImageId: null }),
  ]);
  return { robots, organization, defaults };
}

export async function getBlogSettings(): Promise<BlogSettings> {
  return getCmsSetting<BlogSettings>("blog", {
    title: "مجله بانک ریمپ",
    description: "مقالات فنی درباره ریمپ، داموس و ایسیو خودرو.",
    perPage: 9,
    defaultAuthor: "تیم بانک ریمپ",
  });
}

// ===== Media =====
function mapMediaRow(r: any): CmsMediaRow {
  return {
    id: r.id,
    filename: r.filename,
    title: r.title,
    alt: r.alt ?? "",
    caption: r.caption,
    format: r.format ?? "",
    mime: r.mime,
    width: r.width == null ? null : Number(r.width),
    height: r.height == null ? null : Number(r.height),
    size: Number(r.size ?? 0),
    path: r.path,
    variants: Array.isArray(r.variants) ? r.variants : [],
    created_at: iso(r.created_at) ?? "",
  };
}

export async function listMedia(q = "", kind = "all") {
  const safe = q
    .trim()
    .replace(/[%_,()*\\]/g, " ")
    .trim();
  const params: any[] = [];
  const where: string[] = [];
  if (safe) {
    params.push(`%${safe}%`);
    where.push(
      `(COALESCE(title,'') ILIKE $${params.length} OR COALESCE(alt,'') ILIKE $${params.length} OR filename ILIKE $${params.length} OR COALESCE(caption,'') ILIKE $${params.length})`,
    );
  }
  if (kind === "image") where.push("mime LIKE 'image/%'");
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const rows = await dbQuery<any>(
    `SELECT * FROM cms_media ${whereSql} ORDER BY created_at DESC LIMIT 300`,
    params,
  );
  return rows.map(mapMediaRow);
}

export async function getMediaById(id: string): Promise<CmsMediaRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const r = await dbOne<any>("SELECT * FROM cms_media WHERE id = $1", [id]);
  return r ? mapMediaRow(r) : null;
}

export async function getMediaMap(): Promise<Record<string, CmsMediaRow>> {
  const rows = await dbQuery<any>("SELECT * FROM cms_media");
  const out: Record<string, CmsMediaRow> = {};
  for (const r of rows) out[r.id] = mapMediaRow(r);
  return out;
}

function resolveImage(
  m: CmsMediaRow,
  overrideAlt?: string | null,
  caption?: string | null,
): ResolvedImage {
  const src = storageUrl(m.path);
  const parts: string[] = [];
  const variants = [...(m.variants ?? [])]
    .filter((v) => v && v.path && v.width)
    .sort((a, b) => a.width - b.width);
  for (const v of variants) parts.push(`${storageUrl(v.path)} ${v.width}w`);
  if (m.width) parts.push(`${src} ${m.width}w`);
  const srcSet =
    parts.length > 1 || (variants.length > 0 && m.width) ? parts.join(", ") : undefined;
  return {
    mediaId: m.id,
    src,
    ...(srcSet ? { srcSet } : {}),
    width: m.width,
    height: m.height,
    alt: (overrideAlt ?? "").trim() || (m.alt ?? "").trim() || (m.title ?? "").trim() || m.filename,
    ...(caption ? { caption } : {}),
    format: m.format,
  };
}

export function resolveBlocks(
  blocks: CmsBlock[],
  media: Record<string, CmsMediaRow>,
): ResolvedBlock[] {
  return (blocks ?? []).map((b) => {
    if (b.type !== "image") return b;
    const m = media[b.mediaId];
    if (!m) {
      return {
        type: "image" as const,
        mediaId: b.mediaId,
        src: "",
        width: null,
        height: null,
        alt: b.alt ?? "",
        ...(b.caption ? { caption: b.caption } : {}),
      };
    }
    const r = resolveImage(m, b.alt, b.caption);
    return {
      type: "image" as const,
      mediaId: r.mediaId,
      src: r.src,
      ...(r.srcSet ? { srcSet: r.srcSet } : {}),
      width: r.width,
      height: r.height,
      alt: r.alt,
      ...(r.caption ? { caption: r.caption } : {}),
      format: r.format,
    };
  });
}

// ===== Entity rows =====
function tableFor(type: CmsEntityType) {
  return type === "page" ? "cms_pages" : "cms_posts";
}

export async function getEntityRow(type: CmsEntityType, id: string): Promise<any | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return dbOne<any>(`SELECT * FROM ${tableFor(type)} WHERE id = $1`, [id]);
}

function normalizeBlocks(raw: unknown): CmsBlock[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (b) => b && typeof b === "object" && typeof (b as any).type === "string",
  ) as CmsBlock[];
}

function rowToDraft(type: CmsEntityType, row: any, tags: string[] = []): CmsDraftInput {
  return {
    type,
    id: row.id,
    title: row.title ?? "",
    slug: row.slug ?? "",
    excerpt: row.excerpt ?? "",
    ...(type === "page" ? { template: row.template ?? "default" } : {}),
    blocks: normalizeBlocks(row.blocks),
    seo_title: row.seo_title ?? "",
    seo_description: row.seo_description ?? "",
    canonical_url: row.canonical_url ?? "",
    og_image_id: row.og_image_id ?? null,
    noindex: !!row.noindex,
    ...(type === "post"
      ? {
          category_id: row.category_id ?? null,
          featured_media_id: row.featured_media_id ?? null,
          tags,
          author_name: row.author_name ?? "",
        }
      : {}),
  };
}

async function getPostTags(postId: string): Promise<string[]> {
  const rows = await dbQuery<{ name: string }>(
    `SELECT t.name FROM cms_post_tags pt JOIN cms_tags t ON t.id = pt.tag_id WHERE pt.post_id = $1 ORDER BY t.name`,
    [postId],
  );
  return rows.map((r) => r.name);
}

async function rowToSnapshot(type: CmsEntityType, row: any) {
  const tags = type === "post" ? await getPostTags(row.id) : [];
  return { ...rowToDraft(type, row, tags), savedAt: new Date().toISOString() };
}

// ===== Validation context =====
export async function buildValidationContext(input: CmsDraftInput): Promise<ValidationContext> {
  const [media, pages, posts, lives, products, liveSlugRow] = await Promise.all([
    getMediaMap(),
    dbQuery<any>("SELECT id, title, slug FROM cms_pages LIMIT 2000"),
    dbQuery<any>("SELECT id, title, slug FROM cms_posts LIMIT 2000"),
    dbQuery<any>("SELECT entity_type, entity_id, slug FROM cms_live"),
    dbQuery<{ slug: string }>("SELECT slug FROM products WHERE status = 'published' LIMIT 5000"),
    input.id
      ? dbOne<{ slug: string }>(
          "SELECT slug FROM cms_live WHERE entity_type = $1 AND entity_id = $2",
          [input.type, input.id],
        )
      : Promise.resolve(null),
  ]);
  const liveSet = new Set(lives.map((l) => `${l.entity_type}:${l.entity_id}`));
  const existing: CmsExistingRef[] = [
    ...pages.map((p) => ({
      type: "page" as const,
      id: p.id,
      title: p.title ?? "",
      slug: p.slug ?? "",
      live: liveSet.has(`page:${p.id}`),
    })),
    ...posts.map((p) => ({
      type: "post" as const,
      id: p.id,
      title: p.title ?? "",
      slug: p.slug ?? "",
      live: liveSet.has(`post:${p.id}`),
    })),
  ];
  const liveSlugs = new Map<string, { type: string; id: string }>();
  for (const l of lives)
    liveSlugs.set(l.slug.toLowerCase(), { type: l.entity_type, id: l.entity_id });
  const productSlugs = new Set(products.map((p) => p.slug.toLowerCase()));

  const selfId = input.id ?? "";
  const linkOk = (url: string): boolean => {
    if (url === "/") return true;
    if (STATIC_ROUTES.has(url)) return true;
    if (url.startsWith("/product/")) {
      const slug = decodeURIComponent(url.slice("/product/".length)).toLowerCase();
      return productSlugs.has(slug);
    }
    if (url.startsWith("/blog/")) {
      const slug = decodeURIComponent(url.slice("/blog/".length)).toLowerCase();
      return liveSlugs.get(slug)?.type === "post";
    }
    if (url.startsWith("/media/") || url.startsWith("/api/")) return false;
    const slug = decodeURIComponent(url.slice(1)).toLowerCase();
    if (RESERVED_SLUGS.includes(slug)) return false;
    const live = liveSlugs.get(slug);
    if (live?.type === "page") return true;
    // Link to this same item (kept as draft) is valid; links to other drafts are broken.
    if (input.type === "page" && input.slug.trim().toLowerCase() === slug && selfId) return true;
    return false;
  };

  return {
    media,
    existing,
    linkOk,
    baseUrl: getBaseUrl(),
    liveSlug: liveSlugRow?.slug ?? null,
  };
}

export async function validateDraft(input: CmsDraftInput): Promise<ValidationResult> {
  const ctx = await buildValidationContext(input);
  return validateCmsContent(input, ctx);
}

// ===== Payload builder =====
export async function buildPayload(type: CmsEntityType, row: any): Promise<CmsPayload> {
  const [media, seoSettings, blogSettings] = await Promise.all([
    getMediaMap(),
    getCmsSeoSettings(),
    getBlogSettings(),
  ]);
  const base = getBaseUrl();
  const blocks = resolveBlocks(normalizeBlocks(row.blocks), media);
  const slug = String(row.slug ?? "").trim();
  const title = String(row.title ?? "").trim();
  const excerpt = String(row.excerpt ?? "").trim();
  const template: CmsTemplate = (APPROVED_TEMPLATES as readonly string[]).includes(row.template)
    ? (row.template as CmsTemplate)
    : "default";

  const firstPara = blocks
    .filter((b): b is Extract<CmsBlock, { type: "paragraph" }> => b.type === "paragraph")
    .map((b) => String(b.text ?? ""))
    .join(" ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*`]/g, "")
    .trim();
  const seoTitle =
    (row.seo_title ?? "").trim() || `${title} | ${seoSettings.defaults.titleSuffix || "بانک ریمپ"}`;
  const seoDesc = (row.seo_description ?? "").trim() || excerpt || firstPara.slice(0, 160);
  const canonical =
    (row.canonical_url ?? "").trim() ||
    `${base}${type === "post" ? `/blog/${encodeURIComponent(slug)}` : `/${encodeURIComponent(slug)}`}`;

  let featured: ResolvedImage | null = null;
  if (type === "post" && row.featured_media_id) {
    const fm = media[row.featured_media_id];
    if (fm) featured = resolveImage(fm);
  }
  let ogImage: string | null = null;
  const ogMedia = row.og_image_id ? media[row.og_image_id] : null;
  if (ogMedia) ogImage = `${base}${storageUrl(ogMedia.path)}`;
  else if (featured) ogImage = `${base}${featured.src}`;
  else {
    const firstImg = blocks.find(
      (b): b is Extract<ResolvedBlock, { type: "image" }> => b.type === "image" && !!b.src,
    );
    if (firstImg) ogImage = `${base}${firstImg.src}`;
  }

  const payload: CmsPayload = {
    entityType: type,
    id: row.id,
    slug,
    title,
    excerpt,
    template,
    blocks,
    seo: {
      title: seoTitle,
      description: seoDesc,
      canonical,
      ogImage,
      noindex: !!row.noindex,
    },
    publishedAt: new Date().toISOString(),
  };

  if (type === "post") {
    if (row.category_id) {
      const c = await dbOne<any>("SELECT id, name, slug FROM cms_categories WHERE id = $1", [
        row.category_id,
      ]);
      if (c) payload.category = { id: c.id, name: c.name, slug: c.slug };
    }
    const tagRows = await dbQuery<any>(
      `SELECT t.name, t.slug FROM cms_post_tags pt JOIN cms_tags t ON t.id = pt.tag_id WHERE pt.post_id = $1 ORDER BY t.name`,
      [row.id],
    );
    payload.tags = tagRows.map((t) => ({ name: t.name, slug: t.slug }));
    payload.author = (row.author_name ?? "").trim() || blogSettings.defaultAuthor;
    payload.featured = featured;
  }
  return payload;
}

// ===== Revisions =====
const MAX_REVISIONS = 30;

async function addRevision(
  type: CmsEntityType,
  id: string,
  snapshot: unknown,
  note: string | null,
  actorId?: string | null,
) {
  await getDb().query(
    "INSERT INTO cms_revisions (entity_type, entity_id, snapshot, note, created_by) VALUES ($1,$2,$3::jsonb,$4,$5)",
    [type, id, JSON.stringify(snapshot), note, actorId ?? null],
  );
  await getDb().query(
    `DELETE FROM cms_revisions WHERE entity_type = $1 AND entity_id = $2 AND id NOT IN (
       SELECT id FROM cms_revisions WHERE entity_type = $1 AND entity_id = $2 ORDER BY created_at DESC LIMIT ${MAX_REVISIONS}
     )`,
    [type, id],
  );
}

export async function listRevisions(type: CmsEntityType, id: string) {
  const rows = await dbQuery<any>(
    `SELECT id, note, created_at, snapshot->>'title' AS title, snapshot->>'slug' AS slug
     FROM cms_revisions WHERE entity_type = $1 AND entity_id = $2 ORDER BY created_at DESC LIMIT ${MAX_REVISIONS}`,
    [type, id],
  );
  return rows.map((r) => ({
    id: r.id,
    note: r.note,
    title: r.title,
    slug: r.slug,
    created_at: iso(r.created_at) ?? "",
  }));
}

export async function restoreRevision(type: CmsEntityType, id: string, revisionId: string) {
  const rev = await dbOne<any>(
    "SELECT snapshot FROM cms_revisions WHERE id = $1 AND entity_type = $2 AND entity_id = $3",
    [revisionId, type, id],
  );
  if (!rev) throw new Error("نسخه یافت نشد");
  const snap = rev.snapshot as CmsDraftInput;
  const row = await getEntityRow(type, id);
  if (!row) throw new Error("مورد یافت نشد");
  const saved = await saveDraft(type, { ...snap, id }, null);
  await addRevision(
    type,
    id,
    await rowToSnapshot(type, (await getEntityRow(type, id))!),
    "بازیابی نسخه",
    null,
  );
  return saved;
}

// ===== Save working copy (never touches cms_live) =====
async function savePostTags(postId: string, tags: string[]) {
  await getDb().query("DELETE FROM cms_post_tags WHERE post_id = $1", [postId]);
  const seen = new Set<string>();
  for (const raw of tags ?? []) {
    const name = String(raw ?? "")
      .trim()
      .slice(0, 60);
    if (!name) continue;
    const slug = slugify(name) || `tag-${Date.now()}`;
    if (seen.has(slug)) continue;
    seen.add(slug);
    let tag = await dbOne<{ id: string }>("SELECT id FROM cms_tags WHERE slug = $1 LIMIT 1", [
      slug,
    ]);
    if (!tag) {
      tag = await dbOne<{ id: string }>(
        "INSERT INTO cms_tags (name, slug) VALUES ($1,$2) RETURNING id",
        [name, slug],
      );
    }
    if (tag) {
      await getDb().query(
        "INSERT INTO cms_post_tags (post_id, tag_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
        [postId, tag.id],
      );
    }
  }
}

export async function saveDraft(
  type: CmsEntityType,
  input: CmsDraftInput,
  actorId: string | null,
  note: string | null = "ذخیره پیش‌نویس",
): Promise<{ id: string }> {
  const blocks = normalizeBlocks(input.blocks);
  const title = String(input.title ?? "").trim();
  const slug = String(input.slug ?? "").trim();
  const excerpt = (input.excerpt ?? "").trim() || null;
  const seoTitle = (input.seo_title ?? "").trim() || null;
  const seoDesc = (input.seo_description ?? "").trim() || null;
  const canonical = (input.canonical_url ?? "").trim() || null;
  const ogImageId = input.og_image_id || null;
  const noindex = !!input.noindex;

  let id: string;
  if (type === "page") {
    const template = (APPROVED_TEMPLATES as readonly string[]).includes(String(input.template))
      ? String(input.template)
      : "default";
    if (input.id) {
      const row = await dbOne<{ id: string }>(
        `UPDATE cms_pages SET title=$1, slug=$2, excerpt=$3, template=$4, blocks=$5::jsonb,
           seo_title=$6, seo_description=$7, canonical_url=$8, og_image_id=$9, noindex=$10
         WHERE id=$11 RETURNING id`,
        [
          title,
          slug,
          excerpt,
          template,
          JSON.stringify(blocks),
          seoTitle,
          seoDesc,
          canonical,
          ogImageId,
          noindex,
          input.id,
        ],
      );
      if (!row) throw new Error("صفحه یافت نشد");
      id = row.id;
    } else {
      const row = await dbOne<{ id: string }>(
        `INSERT INTO cms_pages (title, slug, excerpt, template, blocks, seo_title, seo_description, canonical_url, og_image_id, noindex, status, created_by)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,'draft',$11) RETURNING id`,
        [
          title,
          slug,
          excerpt,
          template,
          JSON.stringify(blocks),
          seoTitle,
          seoDesc,
          canonical,
          ogImageId,
          noindex,
          actorId,
        ],
      );
      if (!row) throw new Error("ثبت صفحه ناموفق بود");
      id = row.id;
    }
  } else {
    const categoryId = input.category_id || null;
    const featuredId = input.featured_media_id || null;
    const authorName = (input.author_name ?? "").trim() || null;
    if (input.id) {
      const row = await dbOne<{ id: string }>(
        `UPDATE cms_posts SET title=$1, slug=$2, excerpt=$3, blocks=$4::jsonb, category_id=$5,
           featured_media_id=$6, author_name=$7, seo_title=$8, seo_description=$9, canonical_url=$10,
           og_image_id=$11, noindex=$12
         WHERE id=$13 RETURNING id`,
        [
          title,
          slug,
          excerpt,
          JSON.stringify(blocks),
          categoryId,
          featuredId,
          authorName,
          seoTitle,
          seoDesc,
          canonical,
          ogImageId,
          noindex,
          input.id,
        ],
      );
      if (!row) throw new Error("نوشته یافت نشد");
      id = row.id;
    } else {
      const row = await dbOne<{ id: string }>(
        `INSERT INTO cms_posts (title, slug, excerpt, blocks, category_id, featured_media_id, author_id, author_name,
           seo_title, seo_description, canonical_url, og_image_id, noindex, status, created_by)
         VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10,$11,$12,$13,'draft',$14) RETURNING id`,
        [
          title,
          slug,
          excerpt,
          JSON.stringify(blocks),
          categoryId,
          featuredId,
          actorId,
          authorName,
          seoTitle,
          seoDesc,
          canonical,
          ogImageId,
          noindex,
          actorId,
        ],
      );
      if (!row) throw new Error("ثبت نوشته ناموفق بود");
      id = row.id;
    }
    await savePostTags(id, input.tags ?? []);
  }

  const fresh = await getEntityRow(type, id);
  if (fresh) await addRevision(type, id, await rowToSnapshot(type, fresh), note, actorId);
  return { id };
}
export async function submitForReview(
  type: CmsEntityType,
  id: string,
  actorId: string | null,
  actorRole: string | null,
): Promise<{ ok: boolean }> {
  const row = await dbOne<{ created_by: string | null; status: string }>(
    `SELECT created_by, status FROM ${tableFor(type)} WHERE id = $1`,
    [id],
  );
  if (!row) throw new Error("مورد یافت نشد");
  if (actorRole === "author" && row.created_by && row.created_by !== actorId) {
    throw new Error("دسترسی غیرمجاز");
  }
  await getDb().query(
    `UPDATE ${tableFor(type)} SET status = 'pending_review', last_publish_error = NULL WHERE id = $1`,
    [id],
  );
  await addRevision(
    type,
    id,
    await rowToSnapshot(type, await getEntityRow(type, id)),
    "ارسال برای بررسی",
    actorId,
  );
  return { ok: true };
}

// ===== Publish pipeline =====
async function recordPublishError(type: CmsEntityType, id: string, message: string) {
  await getDb().query(`UPDATE ${tableFor(type)} SET last_publish_error = $1 WHERE id = $2`, [
    message.slice(0, 4000),
    id,
  ]);
}

export async function publishEntity(
  type: CmsEntityType,
  id: string,
  opts: { skipSitemap?: boolean; actorId?: string | null } = {},
): Promise<PublishResult> {
  const row = await getEntityRow(type, id);
  if (!row) return { ok: false, errors: ["مورد یافت نشد."], warnings: [] };
  const tags = type === "post" ? await getPostTags(id) : [];
  const input = rowToDraft(type, row, tags);
  const report = await validateDraft(input);
  if (report.errors.length) {
    await recordPublishError(type, id, report.errors.join(" | "));
    return { ok: false, ...report };
  }

  let payload: CmsPayload;
  try {
    payload = await buildPayload(type, row);
    const structural = validateResolvedPayload(payload);
    if (structural.length) throw new Error(structural.join(" "));
    // SSR render smoke check: catches content that breaks rendering.
    const html = renderToString(createElement(BlockRenderer, { blocks: payload.blocks }));
    if (!html || /<script/i.test(html)) throw new Error("خروجی رندر نامعتبر بود");
    if (payload.featured) {
      const fHtml = renderToString(
        createElement("img", {
          src: payload.featured.src,
          alt: payload.featured.alt,
          width: payload.featured.width ?? undefined,
          height: payload.featured.height ?? undefined,
        }),
      );
      if (!fHtml.includes("<img")) throw new Error("رندر تصویر شاخص ناموفق بود");
    }
  } catch (e) {
    const message = `رندر محتوا ناموفق بود: ${(e as Error).message || "خطای نامشخص"}`;
    await recordPublishError(type, id, message);
    return { ok: false, errors: [message], warnings: report.warnings };
  }

  const client = await getDb().connect();
  try {
    await client.query("BEGIN");
    const conflict = await client.query(
      "SELECT title FROM cms_live WHERE lower(slug) = lower($1) AND NOT (entity_type = $2 AND entity_id = $3)",
      [payload.slug, type, id],
    );
    if (conflict.rows.length) {
      throw Object.assign(new Error(`اسلاگ «${payload.slug}» قبلاً منتشر شده است.`), {
        cmsMessage: true,
      });
    }
    await client.query(
      `INSERT INTO cms_live (entity_type, entity_id, slug, title, payload, published_at, updated_at)
       VALUES ($1,$2,$3,$4,$5::jsonb, now(), now())
       ON CONFLICT (entity_type, entity_id) DO UPDATE SET
         slug = EXCLUDED.slug, title = EXCLUDED.title, payload = EXCLUDED.payload,
         published_at = now(), updated_at = now()`,
      [type, id, payload.slug, payload.title, JSON.stringify(payload)],
    );
    await client.query(
      `UPDATE ${tableFor(type)} SET status = 'published', published_at = now(), scheduled_at = NULL, last_publish_error = NULL WHERE id = $1`,
      [id],
    );
    await client.query("COMMIT");
  } catch (e: any) {
    await client.query("ROLLBACK").catch(() => {});
    const message =
      e?.cmsMessage || e?.code === "23505"
        ? e.message || "اسلاگ تکراری است."
        : `انتشار ناموفق بود: ${e.message || "خطای پایگاه داده"}`;
    await recordPublishError(type, id, message);
    return { ok: false, errors: [message], warnings: report.warnings };
  } finally {
    client.release();
  }

  await addRevision(type, id, await rowToSnapshot(type, row), "انتشار", opts.actorId ?? null);
  // Revalidation trigger + sitemap regeneration.
  await setCmsSetting("cache_version", { version: Date.now(), at: new Date().toISOString() });
  if (!opts.skipSitemap) await refreshSitemapCache();
  return { ok: true, errors: [], warnings: report.warnings, payload };
}

export async function scheduleEntity(
  type: CmsEntityType,
  id: string,
  scheduledAt: string,
  actorId: string | null = null,
): Promise<ValidationResult & { ok: boolean }> {
  const when = new Date(scheduledAt);
  if (Number.isNaN(when.getTime()))
    return { ok: false, errors: ["زمان انتشار نامعتبر است."], warnings: [] };
  if (when.getTime() <= Date.now())
    return { ok: false, errors: ["زمان انتشار باید در آینده باشد."], warnings: [] };
  const row = await getEntityRow(type, id);
  if (!row) return { ok: false, errors: ["مورد یافت نشد."], warnings: [] };
  const tags = type === "post" ? await getPostTags(id) : [];
  const report = await validateDraft(rowToDraft(type, row, tags));
  if (report.errors.length) {
    await recordPublishError(type, id, report.errors.join(" | "));
    return { ok: false, ...report };
  }
  await getDb().query(
    `UPDATE ${tableFor(type)} SET status = 'scheduled', scheduled_at = $1, last_publish_error = NULL WHERE id = $2`,
    [when.toISOString(), id],
  );
  await addRevision(type, id, await rowToSnapshot(type, row), "زمان‌بندی انتشار", actorId);
  return { ok: true, ...report };
}

export async function unpublishEntity(type: CmsEntityType, id: string): Promise<{ ok: boolean }> {
  const client = await getDb().connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM cms_live WHERE entity_type = $1 AND entity_id = $2", [
      type,
      id,
    ]);
    await client.query(
      `UPDATE ${tableFor(type)} SET status = 'draft', published_at = NULL, scheduled_at = NULL WHERE id = $1`,
      [id],
    );
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  await setCmsSetting("cache_version", { version: Date.now(), at: new Date().toISOString() });
  await refreshSitemapCache();
  return { ok: true };
}

/** Publish scheduled items whose time has come. Failures roll back to draft with a reason. */
export async function promoteScheduled(): Promise<void> {
  let due: { id: string; type: CmsEntityType }[] = [];
  try {
    const [pages, posts] = await Promise.all([
      dbQuery<{ id: string }>(
        "SELECT id FROM cms_pages WHERE status = 'scheduled' AND scheduled_at <= now() LIMIT 20",
      ),
      dbQuery<{ id: string }>(
        "SELECT id FROM cms_posts WHERE status = 'scheduled' AND scheduled_at <= now() LIMIT 20",
      ),
    ]);
    due = [
      ...pages.map((p) => ({ id: p.id, type: "page" as const })),
      ...posts.map((p) => ({ id: p.id, type: "post" as const })),
    ];
  } catch (e) {
    console.error("[cms] promoteScheduled lookup failed", e);
    return;
  }
  if (!due.length) return;
  for (const item of due) {
    const r = await publishEntity(item.type, item.id, { skipSitemap: true });
    if (!r.ok) {
      await getDb().query(
        `UPDATE ${tableFor(item.type)} SET status = 'draft', scheduled_at = NULL WHERE id = $1`,
        [item.id],
      );
    }
  }
  await refreshSitemapCache();
}

export async function duplicateEntity(
  type: CmsEntityType,
  id: string,
  actorId: string | null,
): Promise<{ id: string }> {
  const row = await getEntityRow(type, id);
  if (!row) throw new Error("مورد یافت نشد");
  const tags = type === "post" ? await getPostTags(id) : [];
  const baseSlug = `${row.slug || "copy"}-copy`.slice(0, 110);
  const taken = new Set(
    (
      await dbQuery<{ slug: string }>(
        type === "page" ? "SELECT slug FROM cms_pages" : "SELECT slug FROM cms_posts",
      )
    ).map((r) => r.slug.toLowerCase()),
  );
  let slug = baseSlug;
  let n = 2;
  while (taken.has(slug.toLowerCase())) slug = `${baseSlug}-${n++}`;
  const draft = rowToDraft(type, row, tags);
  const created = await saveDraft(
    type,
    { ...draft, id: null, title: `${row.title} (کپی)`.slice(0, 200), slug },
    actorId,
    "ایجاد کپی",
  );
  return created;
}

export type UsageItem = { kind: string; label: string; detail: string };

export async function contentUsage(type: CmsEntityType, id: string): Promise<UsageItem[]> {
  const row = await getEntityRow(type, id);
  const usage: UsageItem[] = [];
  if (!row) return usage;
  const slug = String(row.slug ?? "").trim();
  if (!slug) return usage;
  const path = type === "post" ? `/blog/${slug}` : `/${slug}`;
  const pattern = type === "post" ? `/blog/${slug}` : `/${slug}`;
  const menuItems = await dbQuery<any>(
    "SELECT mi.label, mi.url, m.name AS menu_name FROM cms_menu_items mi JOIN cms_menus m ON m.id = mi.menu_id",
  );
  for (const mi of menuItems) {
    const u = String(mi.url ?? "")
      .trim()
      .replace(/^https?:\/\/[^/]+/i, "");
    if (u === pattern || u === `${pattern}/`) {
      usage.push({
        kind: "menu",
        label: `منوی «${mi.menu_name}»`,
        detail: `${mi.label} → ${mi.url}`,
      });
    }
  }
  // Links inside other working copies
  const [pages, posts] = await Promise.all([
    dbQuery<any>("SELECT id, title, blocks FROM cms_pages"),
    dbQuery<any>("SELECT id, title, blocks FROM cms_posts"),
  ]);
  for (const [t, rows] of [
    ["page", pages],
    ["post", posts],
  ] as const) {
    const tbl = t === "page" ? "cms_pages" : "cms_posts";
    for (const r of rows) {
      if (t === type && r.id === id) continue;
      const blocks = normalizeBlocks(r.blocks);
      let linked = false;
      for (const b of blocks) {
        const texts: string[] =
          b.type === "paragraph" || b.type === "quote" || b.type === "heading"
            ? [b.text ?? ""]
            : b.type === "list"
              ? (b.items ?? [])
              : b.type === "table"
                ? [...(b.headers ?? []), ...(b.rows ?? []).flat()]
                : [];
        for (const text of texts) {
          for (const l of extractLinks(String(text ?? ""))) {
            const u = l.url.split("#")[0]!.split("?")[0]!.replace(/\/+$/, "");
            if (u === pattern) linked = true;
          }
        }
      }
      if (linked) {
        usage.push({
          kind: "content",
          label:
            t === "page"
              ? `صفحه «${r.title || "بدون عنوان"}»`
              : `نوشته «${r.title || "بدون عنوان"}»`,
          detail: `پیوند به ${path}`,
        });
        usage.push({ kind: `ref:${t}:${r.id}`, label: tbl, detail: "" });
      }
    }
  }
  // remove duplicate ref markers for display
  return usage.filter((u) => !u.kind.startsWith("ref:"));
}

async function stripLinksFromOtherContent(type: CmsEntityType, id: string, path: string) {
  const [pages, posts] = await Promise.all([
    dbQuery<any>("SELECT id, blocks FROM cms_pages"),
    dbQuery<any>("SELECT id, blocks FROM cms_posts"),
  ]);
  for (const [t, rows] of [
    ["page", pages],
    ["post", posts],
  ] as const) {
    const tbl = t === "page" ? "cms_pages" : "cms_posts";
    for (const r of rows) {
      if (t === type && r.id === id) continue;
      const blocks = normalizeBlocks(r.blocks);
      let changed = false;
      const cleaned = blocks.map((b) => {
        const strip = (text: string) =>
          text.replace(/\[([^\]]*)\]\(([^)\s]+)\)/g, (m, label: string, url: string) => {
            const u = url.split("#")[0]!.split("?")[0]!.replace(/\/+$/, "");
            if (u === path) {
              changed = true;
              return label;
            }
            return m;
          });
        if (b.type === "paragraph" || b.type === "quote" || b.type === "heading")
          return { ...b, text: strip(b.text ?? "") };
        if (b.type === "list") return { ...b, items: (b.items ?? []).map(strip) };
        if (b.type === "table")
          return {
            ...b,
            headers: (b.headers ?? []).map(strip),
            rows: (b.rows ?? []).map((row) => row.map(strip)),
          };
        return b;
      });
      if (changed) {
        await getDb().query(`UPDATE ${tbl} SET blocks = $1::jsonb WHERE id = $2`, [
          JSON.stringify(cleaned),
          r.id,
        ]);
      }
    }
  }
}

export async function deleteEntity(
  type: CmsEntityType,
  id: string,
  force: boolean,
): Promise<{ blocked: boolean; usage: UsageItem[]; ok?: boolean }> {
  const row = await getEntityRow(type, id);
  if (!row) throw new Error("مورد یافت نشد");
  const usage = await contentUsage(type, id);
  if (usage.length && !force) return { blocked: true, usage };
  const slug = String(row.slug ?? "").trim();
  const path = type === "post" ? `/blog/${slug}` : `/${slug}`;
  if (usage.length && force) {
    // explicit confirmation: remove menu items and inline links that point to it
    const items = await dbQuery<any>("SELECT id, url FROM cms_menu_items");
    for (const mi of items) {
      const u = String(mi.url ?? "")
        .trim()
        .replace(/^https?:\/\/[^/]+/i, "")
        .replace(/\/+$/, "");
      if (u === path) await getDb().query("DELETE FROM cms_menu_items WHERE id = $1", [mi.id]);
    }
    await stripLinksFromOtherContent(type, id, path);
  }
  await getDb().query("DELETE FROM cms_live WHERE entity_type = $1 AND entity_id = $2", [type, id]);
  await getDb().query("DELETE FROM cms_revisions WHERE entity_type = $1 AND entity_id = $2", [
    type,
    id,
  ]);
  await getDb().query(`DELETE FROM ${tableFor(type)} WHERE id = $1`, [id]);
  await setCmsSetting("cache_version", { version: Date.now(), at: new Date().toISOString() });
  await refreshSitemapCache();
  return { blocked: false, usage, ok: true };
}

// ===== Media mutations =====
export async function mediaUsage(id: string): Promise<UsageItem[]> {
  const usage: UsageItem[] = [];
  const media = await getMediaById(id);
  if (!media) return usage;
  const label = media.title || media.filename;
  const [pages, posts, defaults] = await Promise.all([
    dbQuery<any>("SELECT id, title, slug, blocks, og_image_id FROM cms_pages"),
    dbQuery<any>("SELECT id, title, slug, blocks, featured_media_id, og_image_id FROM cms_posts"),
    getCmsSetting<DefaultsSettings>("defaults", { titleSuffix: "بانک ریمپ", ogImageId: null }),
  ]);
  for (const r of pages) {
    const blocks = normalizeBlocks(r.blocks);
    if (blocks.some((b) => b.type === "image" && b.mediaId === id))
      usage.push({
        kind: "page",
        label: `صفحه «${r.title || "بدون عنوان"}»`,
        detail: "تصویر در محتوا",
      });
    if (r.og_image_id === id)
      usage.push({
        kind: "page",
        label: `صفحه «${r.title || "بدون عنوان"}»`,
        detail: "تصویر Open Graph",
      });
  }
  for (const r of posts) {
    const blocks = normalizeBlocks(r.blocks);
    if (blocks.some((b) => b.type === "image" && b.mediaId === id))
      usage.push({
        kind: "post",
        label: `نوشته «${r.title || "بدون عنوان"}»`,
        detail: "تصویر در محتوا",
      });
    if (r.featured_media_id === id)
      usage.push({
        kind: "post",
        label: `نوشته «${r.title || "بدون عنوان"}»`,
        detail: "تصویر شاخص",
      });
    if (r.og_image_id === id)
      usage.push({
        kind: "post",
        label: `نوشته «${r.title || "بدون عنوان"}»`,
        detail: "تصویر Open Graph",
      });
  }
  if (defaults.ogImageId === id)
    usage.push({ kind: "settings", label: "تنظیمات سئو", detail: "تصویر پیش‌فرض Open Graph" });
  if (!usage.length) {
    const live = await dbQuery<{ title: string }>(
      "SELECT title FROM cms_live WHERE payload::text LIKE $1 LIMIT 5",
      [`%${id}%`],
    );
    for (const l of live)
      usage.push({
        kind: "live",
        label: `نسخه منتشرشده «${l.title}»`,
        detail: "ارجاع در نسخه زنده",
      });
  }
  void label;
  return usage;
}

/** Re-publish live entities that reference a media item (after replace/force change). */
export async function refreshLiveForMedia(
  mediaId: string,
  explicitIds: { type: CmsEntityType; id: string }[] = [],
) {
  const ids = new Map<string, { type: CmsEntityType; id: string }>();
  for (const e of explicitIds) ids.set(`${e.type}:${e.id}`, e);
  const rows = await dbQuery<any>(
    "SELECT entity_type, entity_id FROM cms_live WHERE payload::text LIKE $1",
    [`%${mediaId}%`],
  );
  for (const r of rows)
    ids.set(`${r.entity_type}:${r.entity_id}`, { type: r.entity_type, id: r.entity_id });
  for (const e of ids.values()) {
    await publishEntity(e.type, e.id, { skipSitemap: true });
  }
}

export async function deleteMedia(
  id: string,
  force: boolean,
): Promise<{ blocked: boolean; usage: UsageItem[]; ok?: boolean }> {
  const media = await getMediaById(id);
  if (!media) throw new Error("فایل رسانه‌ای یافت نشد");
  const usage = await mediaUsage(id);
  if (usage.length && !force) return { blocked: true, usage };
  const affected: { type: CmsEntityType; id: string }[] = [];
  if (usage.length) {
    const cleanBlocks = (blocks: CmsBlock[]) =>
      blocks.filter((b) => !(b.type === "image" && b.mediaId === id));
    const [pages, posts] = await Promise.all([
      dbQuery<any>("SELECT id, blocks, og_image_id FROM cms_pages"),
      dbQuery<any>("SELECT id, blocks, featured_media_id, og_image_id FROM cms_posts"),
    ]);
    for (const r of pages) {
      const blocks = normalizeBlocks(r.blocks);
      const nb = cleanBlocks(blocks);
      if (nb.length !== blocks.length || r.og_image_id === id) {
        await getDb().query(
          "UPDATE cms_pages SET blocks = $1::jsonb, og_image_id = CASE WHEN og_image_id = $2 THEN NULL ELSE og_image_id END WHERE id = $3",
          [JSON.stringify(nb), id, r.id],
        );
        affected.push({ type: "page", id: r.id });
      }
    }
    for (const r of posts) {
      const blocks = normalizeBlocks(r.blocks);
      const nb = cleanBlocks(blocks);
      if (nb.length !== blocks.length || r.featured_media_id === id || r.og_image_id === id) {
        await getDb().query(
          `UPDATE cms_posts SET blocks = $1::jsonb,
             featured_media_id = CASE WHEN featured_media_id = $2 THEN NULL ELSE featured_media_id END,
             og_image_id = CASE WHEN og_image_id = $2 THEN NULL ELSE og_image_id END WHERE id = $3`,
          [JSON.stringify(nb), id, r.id],
        );
        affected.push({ type: "post", id: r.id });
      }
    }
    const defaults = await getCmsSetting<DefaultsSettings>("defaults", {
      titleSuffix: "بانک ریمپ",
      ogImageId: null,
    });
    if (defaults.ogImageId === id)
      await setCmsSetting("defaults", { ...defaults, ogImageId: null });
  }
  await getDb().query("DELETE FROM cms_media WHERE id = $1", [id]);
  await deleteFile(media.path);
  for (const v of media.variants ?? []) {
    if (v?.path) await deleteFile(v.path);
  }
  if (affected.length) await refreshLiveForMedia(id, affected);
  return { blocked: false, usage, ok: true };
}

export async function updateMedia(
  id: string,
  patch: { title?: string; alt?: string; caption?: string },
) {
  await getDb().query("UPDATE cms_media SET title = $1, alt = $2, caption = $3 WHERE id = $4", [
    patch.title?.trim() || null,
    patch.alt?.trim() ?? "",
    patch.caption?.trim() || null,
    id,
  ]);
  await refreshLiveForMedia(id);
  return { ok: true };
}

// ===== Menus =====
export type MenuItem = { id?: string; label: string; url: string };

export async function listMenus() {
  const [menus, items] = await Promise.all([
    dbQuery<any>("SELECT * FROM cms_menus ORDER BY created_at"),
    dbQuery<any>("SELECT * FROM cms_menu_items ORDER BY sort_order, created_at"),
  ]);
  return menus.map((m) => ({
    id: m.id,
    name: m.name,
    location: m.location as "header" | "footer" | null,
    created_at: iso(m.created_at) ?? "",
    items: items
      .filter((i) => i.menu_id === m.id)
      .map((i) => ({ id: i.id, label: i.label, url: i.url, sort_order: Number(i.sort_order) })),
  }));
}

export function validateMenuItems(items: MenuItem[]): string[] {
  const errors: string[] = [];
  if (items.length > 50) errors.push("حداکثر ۵۰ آیتم در هر منو مجاز است.");
  for (const it of items) {
    const label = (it.label ?? "").trim();
    const url = (it.url ?? "").trim();
    if (!label) errors.push("متن همه آیتم‌های منو باید وارد شود.");
    if (label.length > 100) errors.push("متن آیتم منو بیش از ۱۰۰ کاراکتر است.");
    if (!url) errors.push(`آدرس آیتم «${label || "بدون عنوان"}» خالی است.`);
    else if (
      !(url.startsWith("/") && !url.startsWith("//")) &&
      !/^https:\/\//i.test(url) &&
      !/^mailto:[^@\s]+@[^@\s]+$/i.test(url) &&
      !url.startsWith("#")
    ) {
      errors.push(
        `آدرس آیتم «${label || url}» نامعتبر است. فقط مسیر داخلی، https یا mailto مجاز است.`,
      );
    }
  }
  return errors;
}

export async function saveMenu(input: {
  id?: string | null;
  name: string;
  location: "header" | "footer" | null;
  items: MenuItem[];
}): Promise<{ id: string }> {
  const name = (input.name ?? "").trim();
  if (name.length < 2 || name.length > 80)
    throw new Error("نام منو باید بین ۲ تا ۸۰ کاراکتر باشد.");
  const items = (input.items ?? [])
    .map((i) => ({ label: String(i.label ?? "").trim(), url: String(i.url ?? "").trim() }))
    .filter((i) => i.label || i.url);
  const errors = validateMenuItems(items);
  if (errors.length) throw new Error(errors.join(" "));
  const location =
    input.location === "header" || input.location === "footer" ? input.location : null;
  const client = await getDb().connect();
  try {
    await client.query("BEGIN");
    if (location) {
      await client.query("UPDATE cms_menus SET location = NULL WHERE location = $1 AND id <> $2", [
        location,
        input.id ?? "00000000-0000-0000-0000-000000000000",
      ]);
    }
    let id: string;
    if (input.id) {
      const r = await client.query(
        "UPDATE cms_menus SET name = $1, location = $2 WHERE id = $3 RETURNING id",
        [name, location, input.id],
      );
      if (!r.rows[0]) throw new Error("منو یافت نشد");
      id = r.rows[0].id;
      await client.query("DELETE FROM cms_menu_items WHERE menu_id = $1", [id]);
    } else {
      const r = await client.query(
        "INSERT INTO cms_menus (name, location) VALUES ($1,$2) RETURNING id",
        [name, location],
      );
      id = r.rows[0].id;
    }
    for (let i = 0; i < items.length; i++) {
      await client.query(
        "INSERT INTO cms_menu_items (menu_id, label, url, sort_order) VALUES ($1,$2,$3,$4)",
        [id, items[i]!.label, items[i]!.url, i],
      );
    }
    await client.query("COMMIT");
    return { id };
  } catch (e: any) {
    await client.query("ROLLBACK").catch(() => {});
    if (e?.code === "23505") throw new Error("این مکان قبلاً به منوی دیگری اختصاص یافته است.");
    throw e;
  } finally {
    client.release();
  }
}

export async function deleteMenu(id: string) {
  await getDb().query("DELETE FROM cms_menus WHERE id = $1", [id]);
  return { ok: true };
}

export async function getNavigation(): Promise<{
  header: MenuItem[] | null;
  footer: MenuItem[] | null;
}> {
  try {
    const [menus, items] = await Promise.all([
      dbQuery<any>("SELECT id, location FROM cms_menus WHERE location IN ('header','footer')"),
      dbQuery<any>(
        "SELECT menu_id, label, url FROM cms_menu_items ORDER BY sort_order, created_at",
      ),
    ]);
    const result: { header: MenuItem[] | null; footer: MenuItem[] | null } = {
      header: null,
      footer: null,
    };
    for (const m of menus) {
      const list = items
        .filter((i) => i.menu_id === m.id)
        .map((i) => ({ label: i.label, url: i.url }));
      if (list.length) result[m.location as "header" | "footer"] = list;
    }
    return result;
  } catch (e) {
    console.error("[cms] navigation lookup failed", e);
    return { header: null, footer: null };
  }
}

// ===== Public reads (live only) =====
export async function getLiveBySlug(type: CmsEntityType, slug: string): Promise<CmsPayload | null> {
  await promoteScheduled();
  const row = await dbOne<any>(
    "SELECT payload FROM cms_live WHERE entity_type = $1 AND slug = $2",
    [type, slug],
  );
  if (!row) return null;
  return row.payload as CmsPayload;
}

export async function getLivePageBySlug(slug: string): Promise<CmsPayload | null> {
  return getLiveBySlug("page", slug);
}

export async function listLivePosts(
  opts: { category?: string | undefined; tag?: string | undefined; page?: number | undefined } = {},
) {
  await promoteScheduled();
  const blog = await getBlogSettings();
  const perPage = Math.min(24, Math.max(3, Number(blog.perPage) || 9));
  const page = Math.max(1, Number(opts.page) || 1);
  const rows = await dbQuery<any>(
    "SELECT slug, payload, published_at FROM cms_live WHERE entity_type = 'post' ORDER BY published_at DESC LIMIT 500",
  );
  let posts = rows.map((r) => r.payload as CmsPayload);
  if (opts.category) posts = posts.filter((p) => p.category?.slug === opts.category);
  if (opts.tag) posts = posts.filter((p) => (p.tags ?? []).some((t) => t.slug === opts.tag));
  const total = posts.length;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const start = (page - 1) * perPage;
  return {
    items: posts.slice(start, start + perPage),
    total,
    page,
    pages,
    perPage,
    blog,
    categories: await listPublicCategories(),
    tags: await listPublicTags(),
  };
}

export async function listPublicCategories() {
  return dbQuery<{ id: string; name: string; slug: string }>(
    "SELECT id, name, slug FROM cms_categories ORDER BY name",
  );
}

export async function listPublicTags() {
  return dbQuery<{ id: string; name: string; slug: string }>(
    "SELECT id, name, slug FROM cms_tags ORDER BY name",
  );
}

export async function listAdminCategories() {
  const rows = await dbQuery<any>(
    `SELECT c.id, c.name, c.slug, c.description, c.created_at,
       (SELECT COUNT(*)::int FROM cms_posts p WHERE p.category_id = c.id) AS post_count
     FROM cms_categories c ORDER BY c.name`,
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    description: r.description,
    created_at: iso(r.created_at) ?? "",
    post_count: Number(r.post_count ?? 0),
  }));
}

export async function createCategory(name: string) {
  const n = name.trim();
  if (n.length < 2 || n.length > 60)
    throw new Error("نام دسته‌بندی باید بین ۲ تا ۶۰ کاراکتر باشد.");
  const slug = slugify(n);
  if (!slug) throw new Error("نام دسته‌بندی نامعتبر است.");
  const exists = await dbOne<{ id: string }>("SELECT id FROM cms_categories WHERE slug = $1", [
    slug,
  ]);
  if (exists) throw new Error("این دسته‌بندی قبلاً وجود دارد.");
  const row = await dbOne<{ id: string }>(
    "INSERT INTO cms_categories (name, slug) VALUES ($1,$2) RETURNING id",
    [n, slug],
  );
  return { id: row!.id, slug };
}

export async function deleteCategory(id: string) {
  await getDb().query("UPDATE cms_posts SET category_id = NULL WHERE category_id = $1", [id]);
  await getDb().query("DELETE FROM cms_categories WHERE id = $1", [id]);
  return { ok: true };
}

// ===== Sitemap + robots =====
export async function buildSitemapXml(origin: string): Promise<string> {
  await promoteScheduled();
  const base = origin.replace(/\/+$/, "");
  const staticPaths = ["/", "/shop", "/blog", "/about", "/faq", "/contact", "/terms"];
  let productPaths: { path: string; lastmod?: string | undefined }[] = [];
  let cmsPaths: { path: string; lastmod?: string | undefined }[] = [];
  try {
    const products = await dbQuery<{ slug: string; updated_at: any }>(
      "SELECT slug, updated_at FROM products WHERE status = 'published' ORDER BY created_at DESC LIMIT 1000",
    );
    productPaths = products.map((r) => ({
      path: `/product/${encodeURIComponent(r.slug)}`,
      lastmod: iso(r.updated_at) ?? undefined,
    }));
  } catch (e) {
    console.error("[sitemap] product lookup failed", e);
  }
  try {
    const live = await dbQuery<{
      entity_type: string;
      slug: string;
      updated_at: any;
      noindex: boolean;
    }>(
      "SELECT entity_type, slug, updated_at, COALESCE((payload->'seo'->>'noindex')::boolean, false) AS noindex FROM cms_live ORDER BY published_at DESC LIMIT 1000",
    );
    cmsPaths = live
      .filter((r) => !r.noindex)
      .map((r) => ({
        path:
          r.entity_type === "post"
            ? `/blog/${encodeURIComponent(r.slug)}`
            : `/${encodeURIComponent(r.slug)}`,
        lastmod: iso(r.updated_at) ?? undefined,
      }));
  } catch (e) {
    console.error("[sitemap] cms lookup failed", e);
  }
  const allPaths: { path: string; lastmod?: string | undefined }[] = [
    ...staticPaths.map((p) => ({ path: p })),
    ...productPaths,
    ...cmsPaths,
  ];
  const urls = allPaths
    .map(
      (u) =>
        `  <url><loc>${base}${u.path}</loc>${u.lastmod ? `<lastmod>${u.lastmod.slice(0, 10)}</lastmod>` : ""}</url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export async function refreshSitemapCache(): Promise<{ generatedAt: string }> {
  const origin = getBaseUrl();
  try {
    const xml = await buildSitemapXml(origin);
    const generatedAt = new Date().toISOString();
    await setCmsSetting("sitemap_cache", { xml, generatedAt, origin });
    return { generatedAt };
  } catch (e) {
    console.error("[cms] sitemap regeneration failed", e);
    return { generatedAt: new Date().toISOString() };
  }
}

export async function getRobotsTxt(origin: string): Promise<string> {
  const robots = await getCmsSetting<RobotsSettings>("robots", { index: true, disallow: [] });
  const lines: string[] = ["User-agent: *"];
  if (!robots.index) {
    lines.push("Disallow: /");
  } else {
    lines.push("Allow: /");
    // /cart stays indexable (Lighthouse flags a blocked page); only private areas are closed.
    for (const p of ["/admin", "/account", "/preview"]) lines.push(`Disallow: ${p}`);
    for (const raw of robots.disallow ?? []) {
      const p = String(raw ?? "").trim();
      if (p.startsWith("/") && !p.startsWith("//") && p.length <= 200) lines.push(`Disallow: ${p}`);
    }
  }
  lines.push("", `Sitemap: ${origin.replace(/\/+$/, "")}/sitemap.xml`, "");
  return lines.join("\n");
}

// ===== Admin lists =====
export async function listAdminPages() {
  const rows = await dbQuery<any>(
    `SELECT p.id, p.title, p.slug, p.template, p.status, p.scheduled_at, p.published_at, p.updated_at, p.last_publish_error,
       EXISTS (SELECT 1 FROM cms_live l WHERE l.entity_type = 'page' AND l.entity_id = p.id) AS live
     FROM cms_pages p ORDER BY p.updated_at DESC LIMIT 500`,
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    slug: r.slug,
    template: r.template,
    status: r.status as "draft" | "published" | "scheduled",
    scheduled_at: iso(r.scheduled_at),
    published_at: iso(r.published_at),
    updated_at: iso(r.updated_at) ?? "",
    last_publish_error: r.last_publish_error as string | null,
    live: !!r.live,
  }));
}

export async function listAdminPosts() {
  const rows = await dbQuery<any>(
    `SELECT p.id, p.title, p.slug, p.status, p.scheduled_at, p.published_at, p.updated_at, p.last_publish_error,
       c.name AS category_name,
       EXISTS (SELECT 1 FROM cms_live l WHERE l.entity_type = 'post' AND l.entity_id = p.id) AS live
     FROM cms_posts p LEFT JOIN cms_categories c ON c.id = p.category_id
     ORDER BY p.updated_at DESC LIMIT 500`,
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    slug: r.slug,
    category_name: r.category_name as string | null,
    status: r.status as "draft" | "published" | "scheduled",
    scheduled_at: iso(r.scheduled_at),
    published_at: iso(r.published_at),
    updated_at: iso(r.updated_at) ?? "",
    last_publish_error: r.last_publish_error as string | null,
    live: !!r.live,
  }));
}

export async function getAdminEntity(type: CmsEntityType, id: string) {
  const row = await getEntityRow(type, id);
  if (!row) return null;
  const tags = type === "post" ? await getPostTags(id) : [];
  const live = await dbOne<{ slug: string; published_at: any }>(
    "SELECT slug, published_at FROM cms_live WHERE entity_type = $1 AND entity_id = $2",
    [type, id],
  );
  return {
    ...rowToDraft(type, row, tags),
    status: row.status as "draft" | "published" | "scheduled",
    scheduled_at: iso(row.scheduled_at),
    published_at: iso(row.published_at),
    updated_at: iso(row.updated_at) ?? "",
    last_publish_error: row.last_publish_error as string | null,
    live: live ? { slug: live.slug, published_at: iso(live.published_at) } : null,
  };
}

export async function getAdminPreview(type: CmsEntityType, id: string) {
  const row = await getEntityRow(type, id);
  if (!row) return null;
  const payload = await buildPayload(type, row);
  const live = await dbOne<{ slug: string }>(
    "SELECT slug FROM cms_live WHERE entity_type = $1 AND entity_id = $2",
    [type, id],
  );
  return {
    payload,
    isLive: !!live,
    status: row.status as string,
    last_publish_error: row.last_publish_error as string | null,
  };
}

export async function getAdminOverview() {
  const [pages, posts, media, menus, drafts, scheduled, livePages, livePosts] = await Promise.all([
    dbOne<{ c: string }>("SELECT COUNT(*)::text AS c FROM cms_pages"),
    dbOne<{ c: string }>("SELECT COUNT(*)::text AS c FROM cms_posts"),
    dbOne<{ c: string }>("SELECT COUNT(*)::text AS c FROM cms_media"),
    dbOne<{ c: string }>("SELECT COUNT(*)::text AS c FROM cms_menus"),
    dbOne<{ c: string }>("SELECT COUNT(*)::text AS c FROM cms_pages WHERE status = 'draft'"),
    dbOne<{ c: string }>("SELECT COUNT(*)::text AS c FROM cms_posts WHERE status = 'scheduled'"),
    dbOne<{ c: string }>("SELECT COUNT(*)::text AS c FROM cms_live WHERE entity_type = 'page'"),
    dbOne<{ c: string }>("SELECT COUNT(*)::text AS c FROM cms_live WHERE entity_type = 'post'"),
  ]);
  return {
    pages: Number(pages?.c ?? 0),
    posts: Number(posts?.c ?? 0),
    media: Number(media?.c ?? 0),
    menus: Number(menus?.c ?? 0),
    pageDrafts: Number(drafts?.c ?? 0),
    scheduledPosts: Number(scheduled?.c ?? 0),
    livePages: Number(livePages?.c ?? 0),
    livePosts: Number(livePosts?.c ?? 0),
  };
}
