/* eslint-disable @typescript-eslint/no-explicit-any */
// Client-side wrappers for CMS server functions + media upload.
import {
  cmsAdminOverview,
  cmsCreateCategory,
  cmsDeleteCategory,
  cmsDeleteContent,
  cmsDeleteMedia,
  cmsDeleteMenu,
  cmsDuplicate,
  cmsGetPageAdmin,
  cmsGetPostAdmin,
  cmsGetPreview,
  cmsGetSeoSettings,
  cmsListCategories,
  cmsListMedia,
  cmsListMenus,
  cmsListPages,
  cmsListPostsAdmin,
  cmsListRevisions,
  cmsMediaUsage,
  cmsPublish,
  cmsSubmitForReview,
  cmsRegenerateSitemap,
  cmsRestoreRevision,
  cmsSaveContent,
  cmsSaveMenu,
  cmsSaveSeoSettings,
  cmsSchedule,
  cmsUnpublish,
  cmsUpdateMedia,
  cmsUsage,
  cmsValidateDraft,
} from "./cms.functions";

export type CmsValidationReport = { errors: string[]; warnings: string[] };
export type CmsClientDraft = {
  type: "page" | "post";
  id?: string | null;
  title: string;
  slug: string;
  excerpt?: string | null;
  template?: string;
  blocks: any[];
  seo_title?: string | null;
  seo_description?: string | null;
  canonical_url?: string | null;
  og_image_id?: string | null;
  noindex?: boolean;
  category_id?: string | null;
  featured_media_id?: string | null;
  tags?: string[];
  author_name?: string | null;
};
export type CmsAdminItem = CmsClientDraft & {
  id: string;
  status: "draft" | "published" | "scheduled";
  scheduled_at: string | null;
  published_at: string | null;
  updated_at: string;
  last_publish_error: string | null;
  live: { slug: string; published_at: string | null } | null;
};
export type CmsListItem = {
  id: string;
  title: string;
  slug: string;
  template?: string;
  category_name?: string | null;
  status: "draft" | "published" | "scheduled";
  scheduled_at: string | null;
  published_at: string | null;
  updated_at: string;
  last_publish_error: string | null;
  live: boolean;
};
export type CmsMedia = {
  id: string;
  filename: string;
  title: string | null;
  alt: string;
  caption: string | null;
  format: string;
  mime: string;
  width: number | null;
  height: number | null;
  size: number;
  path: string;
  variants: { width: number; path: string }[];
  created_at: string;
  url?: string;
};
export type CmsMenu = {
  id: string;
  name: string;
  location: "header" | "footer" | null;
  created_at: string;
  items: { id: string; label: string; url: string; sort_order: number }[];
};

export async function apiCmsOverview() {
  return cmsAdminOverview();
}
export async function apiCmsListPages(): Promise<CmsListItem[]> {
  return cmsListPages() as Promise<CmsListItem[]>;
}
export async function apiCmsGetPage(id: string): Promise<CmsAdminItem | null> {
  return cmsGetPageAdmin({ data: { id } }) as Promise<CmsAdminItem | null>;
}
export async function apiCmsListPosts(): Promise<CmsListItem[]> {
  return cmsListPostsAdmin() as Promise<CmsListItem[]>;
}
export async function apiCmsGetPost(id: string): Promise<CmsAdminItem | null> {
  return cmsGetPostAdmin({ data: { id } }) as Promise<CmsAdminItem | null>;
}
export async function apiCmsSaveContent(input: CmsClientDraft): Promise<{ id: string }> {
  return cmsSaveContent({ data: { input } });
}
export async function apiCmsValidate(input: CmsClientDraft): Promise<CmsValidationReport> {
  return cmsValidateDraft({ data: { input } });
}
export async function apiCmsPublish(
  type: "page" | "post",
  id: string,
): Promise<CmsValidationReport & { ok: boolean }> {
  return cmsPublish({ data: { type, id } });
}
export async function apiCmsSubmitForReview(type: "page" | "post", id: string) {
  return cmsSubmitForReview({ data: { type, id } });
}
export async function apiCmsSchedule(type: "page" | "post", id: string, scheduledAt: string) {
  return cmsSchedule({ data: { type, id, scheduledAt } });
}
export async function apiCmsUnpublish(type: "page" | "post", id: string) {
  return cmsUnpublish({ data: { type, id } });
}
export async function apiCmsDuplicate(type: "page" | "post", id: string) {
  return cmsDuplicate({ data: { type, id } });
}
export async function apiCmsUsage(type: "page" | "post", id: string) {
  return cmsUsage({ data: { type, id } });
}
export async function apiCmsDelete(type: "page" | "post", id: string, force = false) {
  return cmsDeleteContent({ data: { type, id, force } });
}
export async function apiCmsRevisions(type: "page" | "post", id: string) {
  return cmsListRevisions({ data: { type, id } });
}
export async function apiCmsListRevisions(type: "page" | "post", id: string) {
  return cmsListRevisions({ data: { type, id } });
}
export async function apiCmsRestore(type: "page" | "post", id: string, revisionId: string) {
  return cmsRestoreRevision({ data: { type, id, revisionId } });
}
export async function apiCmsGetPreview(type: "page" | "post", id: string) {
  return cmsGetPreview({ data: { type, id } });
}
export async function apiCmsListMedia(q: string, kind: "all" | "image"): Promise<CmsMedia[]> {
  return (await cmsListMedia({ data: { q, kind } })) as unknown as CmsMedia[];
}
export async function apiCmsUpdateMedia(
  id: string,
  patch: { title?: string; alt?: string; caption?: string },
) {
  return cmsUpdateMedia({ data: { id, ...patch } });
}
export async function apiCmsMediaUsage(id: string) {
  return cmsMediaUsage({ data: { id } });
}
export async function apiCmsDeleteMedia(id: string, force = false) {
  return cmsDeleteMedia({ data: { id, force } });
}
export async function apiCmsListMenus(): Promise<CmsMenu[]> {
  return cmsListMenus() as Promise<CmsMenu[]>;
}
export async function apiCmsSaveMenu(input: {
  id?: string | null;
  name: string;
  location: "header" | "footer" | null;
  items: { label: string; url: string }[];
}): Promise<{ id: string }> {
  return cmsSaveMenu({ data: input });
}
export async function apiCmsDeleteMenu(id: string) {
  return cmsDeleteMenu({ data: { id } });
}
export async function apiCmsListCategories() {
  return cmsListCategories();
}
export async function apiCmsCreateCategory(name: string) {
  return cmsCreateCategory({ data: { name } });
}
export async function apiCmsDeleteCategory(id: string) {
  return cmsDeleteCategory({ data: { id } });
}
export async function apiCmsGetSeoSettings() {
  return cmsGetSeoSettings();
}
export async function apiCmsSaveSeoSettings(data: {
  robots: { index: boolean; disallow: string[] };
  organization: { name: string; logoUrl: string; sameAs: string[] };
  defaults: { titleSuffix: string; ogImageId: string | null };
  blog: { title: string; description: string; perPage: number; defaultAuthor: string };
}) {
  return cmsSaveSeoSettings({ data });
}
export async function apiCmsRegenerateSitemap() {
  return cmsRegenerateSitemap();
}

/** Upload a media file (plus optional client-generated responsive variants). */
export async function apiCmsUploadMedia(
  file: File,
  meta: { title: string; alt: string; caption: string },
  opts: { id?: string; variants?: { width: number; file: File }[] } = {},
): Promise<CmsMedia> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("title", meta.title);
  fd.append("alt", meta.alt);
  fd.append("caption", meta.caption);
  if (opts.id) fd.append("id", opts.id);
  for (const v of opts.variants ?? []) {
    fd.append(`variant_${v.width}`, v.file);
  }
  const res = await fetch("/api/cms-media", { method: "POST", body: fd });
  if (!res.ok) {
    let msg = await res.text();
    try {
      const j = JSON.parse(msg) as { error?: string };
      if (j.error) msg = j.error;
    } catch {
      /* keep text */
    }
    throw new Error(msg || "بارگذاری ناموفق بود");
  }
  return (await res.json()) as CmsMedia;
}

/** Create smaller WebP variants in the browser when canvas is available. */
export async function makeImageVariants(
  file: File,
  widths: number[] = [480, 960],
): Promise<{ width: number; file: File }[]> {
  if (typeof document === "undefined" || !/^image\/(jpeg|png|webp)$/.test(file.type)) return [];
  try {
    const bitmap = await createImageBitmap(file);
    const out: { width: number; file: File }[] = [];
    for (const w of widths) {
      if (bitmap.width <= w + 40) continue;
      const scale = w / bitmap.width;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/webp", 0.82),
      );
      if (blob)
        out.push({
          width: w,
          file: new File([blob], file.name.replace(/\.[^.]+$/, "") + `-${w}.webp`, {
            type: "image/webp",
          }),
        });
    }
    bitmap.close?.();
    return out;
  } catch {
    return [];
  }
}
