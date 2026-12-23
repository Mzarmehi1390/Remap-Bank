/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireCustomAuth } from "./custom-auth.middleware";
import {
  createCategory,
  deleteCategory,
  deleteEntity,
  deleteMedia,
  deleteMenu,
  duplicateEntity,
  getAdminEntity,
  getAdminOverview,
  getAdminPreview,
  getBaseUrl,
  getBlogSettings,
  getCmsSeoSettings,
  getCmsSetting,
  getLivePageBySlug,
  getLiveBySlug,
  getMediaById,
  getMediaMap,
  getNavigation,
  listAdminCategories,
  listAdminPages,
  listAdminPosts,
  listLivePosts,
  listMedia,
  listMenus,
  listRevisions,
  listPublicTags,
  mediaUsage,
  promoteScheduled,
  publishEntity,
  refreshSitemapCache,
  restoreRevision,
  saveDraft,
  saveMenu,
  scheduleEntity,
  submitForReview,
  setCmsSetting,
  unpublishEntity,
  updateMedia,
  validateDraft,
  contentUsage,
  type BlogSettings,
  type DefaultsSettings,
  type OrganizationSettings,
  type RobotsSettings,
} from "./cms.server";
import { dbOne } from "./db";
import type { CmsDraftInput } from "./cms-validation";

async function assertCmsUser(context: { cmsRole?: string | null }) {
  if (!context.cmsRole) throw new Error("دسترسی غیرمجاز");
}
function assertEditor(context: { cmsRole?: string | null }) {
  if (context.cmsRole !== "editor" && context.cmsRole !== "admin")
    throw new Error("دسترسی غیرمجاز");
}

// Functions, not module-level consts: the client build strips every
// `.validator(...)` call, so const schemas would still be evaluated on the
// client and keep zod in the initial chunk.
const entityType = () => z.enum(["page", "post"]);
const draftSchema = () =>
  z.object({
    type: entityType(),
    id: z.string().uuid().nullable().optional(),
    title: z.string().max(200),
    slug: z.string().max(160),
    excerpt: z.string().max(1000).nullable().optional(),
    template: z.string().max(30).optional(),
    blocks: z.array(z.any()).max(400),
    seo_title: z.string().max(200).nullable().optional(),
    seo_description: z.string().max(400).nullable().optional(),
    canonical_url: z.string().max(500).nullable().optional(),
    og_image_id: z.string().uuid().nullable().optional().or(z.literal("")),
    noindex: z.boolean().optional(),
    category_id: z.string().uuid().nullable().optional().or(z.literal("")),
    featured_media_id: z.string().uuid().nullable().optional().or(z.literal("")),
    tags: z.array(z.string().max(60)).max(20).optional(),
    author_name: z.string().max(100).nullable().optional(),
  });

function cleanDraft(data: any): CmsDraftInput {
  return {
    type: data.type,
    id: data.id ?? null,
    title: data.title ?? "",
    slug: data.slug ?? "",
    excerpt: data.excerpt ?? "",
    ...(data.type === "page" ? { template: data.template } : {}),
    blocks: data.blocks ?? [],
    seo_title: data.seo_title ?? "",
    seo_description: data.seo_description ?? "",
    canonical_url: data.canonical_url ?? "",
    og_image_id: data.og_image_id || null,
    noindex: !!data.noindex,
    ...(data.type === "post"
      ? {
          category_id: data.category_id || null,
          featured_media_id: data.featured_media_id || null,
          tags: data.tags ?? [],
          author_name: data.author_name ?? "",
        }
      : {}),
  };
}

// ================= PUBLIC (published content only) =================
export const cmsGetPage = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.object({ slug: z.string().min(1).max(160) }).parse(d))
  .handler(async ({ data }) => getLivePageBySlug(data.slug));

export const cmsGetPost = createServerFn({ method: "GET" })
  .validator((d: unknown) => z.object({ slug: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ data }) => getLiveBySlug("post", data.slug));

export const cmsListPosts = createServerFn({ method: "GET" })
  .validator((d: unknown) =>
    z
      .object({
        category: z.string().max(80).optional(),
        tag: z.string().max(80).optional(),
        page: z.coerce.number().int().min(1).max(500).optional(),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ data }) => listLivePosts(data));

export const cmsGetNavigation = createServerFn({ method: "GET" }).handler(async () =>
  getNavigation(),
);

export const cmsGetBaseUrl = createServerFn({ method: "GET" }).handler(async () => {
  return getBaseUrl();
});

export const cmsGetSiteSeo = createServerFn({ method: "GET" }).handler(async () => {
  const { organization, robots } = await getCmsSeoSettings();
  const store = await dbOne<{ value: any }>("SELECT value FROM site_settings WHERE key = 'store'");
  const logo = organization.logoUrl || "/favicon.svg";
  return {
    organization: {
      name: organization.name || store?.value?.name || "بانک ریمپ",
      logo,
      sameAs: organization.sameAs ?? [],
      phone: store?.value?.phone ?? "",
      email: store?.value?.email ?? "",
    },
    robots,
    baseUrl: getBaseUrl(),
  };
});

export const cmsGetBlogMeta = createServerFn({ method: "GET" }).handler(async () => {
  const [blog, seo, defaults] = await Promise.all([
    getBlogSettings(),
    getCmsSeoSettings(),
    getCmsSetting<DefaultsSettings>("defaults", { titleSuffix: "بانک ریمپ", ogImageId: null }),
  ]);
  const media = await getMediaMap();
  const og = defaults.ogImageId ? media[defaults.ogImageId] : null;
  const tags = await listPublicTags();
  return {
    blog,
    organization: seo.organization,
    robots: seo.robots,
    defaultOgImageId: defaults.ogImageId,
    defaultOgImageUrl: og ? `/api/files/${og.path}` : null,
    tags,
    baseUrl: getBaseUrl(),
  };
});

// ================= ADMIN: overview + drafts =================
export const cmsAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    await assertCmsUser(context);
    return getAdminOverview();
  });

export const cmsListPages = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    await assertCmsUser(context);
    return listAdminPages();
  });

export const cmsGetPageAdmin = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertCmsUser(context);
    return getAdminEntity("page", data.id);
  });

export const cmsListPostsAdmin = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    await assertCmsUser(context);
    return listAdminPosts();
  });

export const cmsGetPostAdmin = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertCmsUser(context);
    return getAdminEntity("post", data.id);
  });

export const cmsSaveContent = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ input: draftSchema() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertCmsUser(context);
    const input = cleanDraft(data.input);
    if (context.cmsRole === "author" && input.id) {
      const row = await (
        await import("./db")
      ).dbOne<{ created_by: string | null }>(
        `SELECT created_by FROM ${input.type === "page" ? "cms_pages" : "cms_posts"} WHERE id = $1`,
        [input.id],
      );
      if (row?.created_by && row.created_by !== context.userId) throw new Error("دسترسی غیرمجاز");
    }
    return saveDraft(
      input.type,
      input,
      context.userId,
      data.input.id ? "ویرایش پیش‌نویس" : "ایجاد پیش‌نویس",
    );
  });

export const cmsValidateDraft = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ input: draftSchema() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertCmsUser(context);
    return validateDraft(cleanDraft(data.input));
  });

export const cmsSubmitForReview = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ type: entityType(), id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertCmsUser(context);
    return submitForReview(data.type, data.id, context.userId, context.cmsRole ?? null);
  });

export const cmsPublish = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ type: entityType(), id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertCmsUser(context);
    assertEditor(context);
    const r = await publishEntity(data.type, data.id, { actorId: context.userId });
    return { ok: r.ok, errors: r.errors, warnings: r.warnings };
  });

export const cmsSchedule = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z
      .object({ type: entityType(), id: z.string().uuid(), scheduledAt: z.string().min(1).max(40) })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertCmsUser(context);
    assertEditor(context);
    const r = await scheduleEntity(data.type, data.id, data.scheduledAt, context.userId);
    return { ok: r.ok, errors: r.errors, warnings: r.warnings };
  });

export const cmsUnpublish = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ type: entityType(), id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertCmsUser(context);
    assertEditor(context);
    return unpublishEntity(data.type, data.id);
  });

export const cmsDuplicate = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ type: entityType(), id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertCmsUser(context);
    assertEditor(context);
    return duplicateEntity(data.type, data.id, context.userId);
  });

export const cmsUsage = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ type: entityType(), id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertCmsUser(context);
    return contentUsage(data.type, data.id);
  });

export const cmsDeleteContent = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z.object({ type: entityType(), id: z.string().uuid(), force: z.boolean().optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertCmsUser(context);
    assertEditor(context);
    return deleteEntity(data.type, data.id, !!data.force);
  });

export const cmsListRevisions = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ type: entityType(), id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertCmsUser(context);
    return listRevisions(data.type, data.id);
  });

export const cmsRestoreRevision = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z.object({ type: entityType(), id: z.string().uuid(), revisionId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertCmsUser(context);
    assertEditor(context);
    return restoreRevision(data.type, data.id, data.revisionId);
  });

export const cmsGetPreview = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ type: entityType(), id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertCmsUser(context);
    // Authors may only preview (and save) their own drafts; editors and admins
    // can preview everything.
    if (context.cmsRole === "author") {
      const owner = await dbOne<{ created_by: string | null }>(
        `SELECT created_by FROM ${data.type === "page" ? "cms_pages" : "cms_posts"} WHERE id = $1`,
        [data.id],
      );
      if (owner?.created_by && owner.created_by !== context.userId)
        throw new Error("دسترسی غیرمجاز");
    }
    const row = await getAdminEntity(data.type, data.id);
    const preview = await getAdminPreview(data.type, data.id);
    if (!preview || !row) return null;
    return {
      payload: preview.payload,
      isLive: preview.isLive,
      status: preview.status,
      id: data.id,
      type: data.type,
      updated_at: row.updated_at,
    };
  });

// ================= ADMIN: media =================
export const cmsListMedia = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z
      .object({ q: z.string().max(100).optional(), kind: z.enum(["all", "image"]).optional() })
      .parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertEditor(context);
    return listMedia(data.q ?? "", data.kind ?? "all");
  });

export const cmsGetMediaMeta = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    await assertEditor(context);
    return getMediaMap();
  });

export const cmsUpdateMedia = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        title: z.string().max(200).optional(),
        alt: z.string().max(300).optional(),
        caption: z.string().max(400).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertEditor(context);
    const m = await getMediaById(data.id);
    if (!m) throw new Error("فایل رسانه‌ای یافت نشد");
    return updateMedia(data.id, {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.alt !== undefined ? { alt: data.alt } : {}),
      ...(data.caption !== undefined ? { caption: data.caption } : {}),
    });
  });

export const cmsMediaUsage = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertEditor(context);
    return mediaUsage(data.id);
  });

export const cmsDeleteMedia = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z.object({ id: z.string().uuid(), force: z.boolean().optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertEditor(context);
    return deleteMedia(data.id, !!data.force);
  });

// ================= ADMIN: menus =================
export const cmsListMenus = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    await assertEditor(context);
    return listMenus();
  });

export const cmsSaveMenu = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().nullable().optional(),
        name: z.string().max(80),
        location: z.enum(["header", "footer"]).nullable().optional(),
        items: z.array(z.object({ label: z.string().max(100), url: z.string().max(500) })).max(60),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertEditor(context);
    return saveMenu({
      id: data.id ?? null,
      name: data.name,
      location: data.location ?? null,
      items: data.items,
    });
  });

export const cmsDeleteMenu = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertEditor(context);
    return deleteMenu(data.id);
  });

// ================= ADMIN: categories / tags =================
export const cmsListCategories = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    await assertEditor(context);
    return listAdminCategories();
  });

export const cmsCreateCategory = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ name: z.string().max(60) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertEditor(context);
    return createCategory(data.name);
  });

export const cmsDeleteCategory = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertEditor(context);
    return deleteCategory(data.id);
  });

// ================= ADMIN: SEO / settings =================
export const cmsGetSeoSettings = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    await assertEditor(context);
    const [seo, blog, sitemap, media] = await Promise.all([
      getCmsSeoSettings(),
      getBlogSettings(),
      getCmsSetting<{ generatedAt?: string; origin?: string }>("sitemap_cache", {}),
      getMediaMap(),
    ]);
    return {
      ...seo,
      blog,
      sitemap: {
        generatedAt: sitemap.generatedAt ?? null,
        origin: sitemap.origin ?? "",
      },
      media: Object.values(media).map((m) => ({
        id: m.id,
        title: m.title,
        alt: m.alt,
        filename: m.filename,
        url: `/api/files/${m.path}`,
        width: m.width,
        height: m.height,
      })),
    };
  });

export const cmsSaveSeoSettings = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z
      .object({
        robots: z.object({
          index: z.boolean(),
          disallow: z.array(z.string().max(200)).max(50),
        }),
        organization: z.object({
          name: z.string().max(120),
          logoUrl: z.string().max(500),
          sameAs: z.array(z.string().max(300)).max(20),
        }),
        defaults: z.object({
          titleSuffix: z.string().max(80),
          ogImageId: z.string().uuid().nullable(),
        }),
        blog: z.object({
          title: z.string().max(120),
          description: z.string().max(500),
          perPage: z.coerce.number().int().min(3).max(24),
          defaultAuthor: z.string().max(100),
        }),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertEditor(context);
    if (
      data.organization.logoUrl &&
      !/^https:\/\//i.test(data.organization.logoUrl) &&
      !/^\/[^/]/.test(data.organization.logoUrl)
    ) {
      throw new Error("آدرس لوگو باید با https:// یا / شروع شود.");
    }
    for (const url of data.organization.sameAs) {
      if (url && !/^https:\/\//i.test(url))
        throw new Error("آدرس شبکه‌های اجتماعی باید با https:// شروع شود.");
    }
    for (const p of data.robots.disallow) {
      if (p && !(p.startsWith("/") && !p.startsWith("//")))
        throw new Error("مسیرهای Disallow باید با / شروع شوند.");
    }
    if (data.blog.perPage < 3 || data.blog.perPage > 24)
      throw new Error("تعداد نوشته در هر صفحه باید بین ۳ تا ۲۴ باشد.");
    await setCmsSetting("robots", data.robots satisfies RobotsSettings);
    await setCmsSetting("organization", data.organization satisfies OrganizationSettings);
    await setCmsSetting("defaults", data.defaults satisfies DefaultsSettings);
    await setCmsSetting("blog", data.blog satisfies BlogSettings);
    return { ok: true };
  });

export const cmsRegenerateSitemap = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    await assertEditor(context);
    return refreshSitemapCache();
  });

export const cmsRunSchedulerNow = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    await assertEditor(context);
    await promoteScheduled();
    return { ok: true };
  });
