/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";
import { cmsRoleFromRoles, getUserRoles, userFromRequest } from "@/lib/custom-auth.server";
import { dbOne } from "@/lib/db";
import { deleteFile, saveFile, storageUrl } from "@/lib/storage.server";
import { detectImage } from "@/lib/image-meta";
import { refreshLiveForMedia, type CmsMediaRow } from "@/lib/cms.server";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_DIMENSION = 6000;
const ALLOWED = new Set(["jpeg", "png", "webp", "avif", "gif"]);

function jsonError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function mapRow(r: any): CmsMediaRow & { url: string } {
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
    created_at:
      r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at ?? ""),
    url: storageUrl(r.path),
  };
}

export const Route = createFileRoute("/api/cms-media")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const u = await userFromRequest();
        if (!u) return jsonError("برای بارگذاری وارد شوید.", 401);
        // Editors manage the media library through server functions, so uploads to
        // this route accept the same CMS roles (admin, editor, author).
        if (!cmsRoleFromRoles(await getUserRoles(u.id)))
          return jsonError("فقط کاربران بخش محتوا می‌توانند فایل بارگذاری کنند.", 403);

        let form: FormData;
        try {
          form = await request.formData();
        } catch {
          return jsonError("درخواست نامعتبر است.", 400);
        }
        const file = form.get("file");
        if (!(file instanceof File)) return jsonError("فایلی انتخاب نشده است.", 400);
        if (file.size > MAX_BYTES) return jsonError("حجم فایل بیش از ۵ مگابایت است.", 413);
        if (file.size === 0) return jsonError("فایل خالی است.", 400);

        const buf = Buffer.from(await file.arrayBuffer());
        const meta = detectImage(buf);
        if (!meta || !ALLOWED.has(meta.format)) {
          return jsonError("فقط تصویر با فرمت WebP، AVIF، PNG، JPG یا GIF مجاز است.", 415);
        }
        if (
          (meta.width && meta.width > MAX_DIMENSION) ||
          (meta.height && meta.height > MAX_DIMENSION)
        ) {
          return jsonError("ابعاد تصویر بیش از ۶۰۰۰ پیکسل است. تصویر را کوچک‌تر کنید.", 413);
        }

        const title = String(form.get("title") ?? "")
          .trim()
          .slice(0, 200);
        const alt = String(form.get("alt") ?? "")
          .trim()
          .slice(0, 300);
        const caption = String(form.get("caption") ?? "")
          .trim()
          .slice(0, 400);
        const replaceId = String(form.get("id") ?? "").trim();

        // Optional responsive variants generated in the admin browser.
        const savedVariants: { width: number; path: string }[] = [];
        const newPaths: string[] = [];
        try {
          for (const [key, val] of form.entries()) {
            const m = key.match(/^variant_(\d{2,5})$/);
            if (!m || !(val instanceof File) || val.size === 0) continue;
            if (val.size > MAX_BYTES) throw new Error("حجم نسخه واکنش‌گرا بیش از ۵ مگابایت است.");
            const vb = Buffer.from(await val.arrayBuffer());
            const vmeta = detectImage(vb);
            if (!vmeta || !ALLOWED.has(vmeta.format))
              throw new Error("فرمت نسخه واکنش‌گرا مجاز نیست.");
            const width = Number(m[1]);
            if (meta.width && width > meta.width) continue;
            const vpath = await saveFile("media", vb, val.name || `variant-${width}.webp`);
            newPaths.push(vpath);
            savedVariants.push({ width: vmeta.width || width, path: vpath });
          }

          const mainPath = await saveFile("media", buf, file.name || `image.${meta.format}`);
          newPaths.push(mainPath);

          if (replaceId) {
            if (!/^[0-9a-f-]{36}$/i.test(replaceId))
              return jsonError("شناسه فایل نامعتبر است.", 400);
            const old = await dbOne<any>("SELECT * FROM cms_media WHERE id = $1", [replaceId]);
            if (!old) return jsonError("فایل رسانه‌ای یافت نشد.", 404);
            const row = await dbOne<any>(
              `UPDATE cms_media SET filename=$1, title=$2, alt=$3, caption=$4, mime=$5, size=$6,
                 width=$7, height=$8, format=$9, path=$10, variants=$11::jsonb
               WHERE id=$12 RETURNING *`,
              [
                file.name || old.filename,
                title || old.title,
                alt || old.alt || "",
                caption || old.caption,
                meta.mime,
                file.size,
                meta.width,
                meta.height,
                meta.format,
                mainPath,
                JSON.stringify(savedVariants),
                replaceId,
              ],
            );
            // Remove old files only after the DB update succeeded.
            if (old.path && old.path !== mainPath) await deleteFile(old.path);
            for (const v of Array.isArray(old.variants) ? old.variants : []) {
              if (v?.path && !newPaths.includes(v.path)) await deleteFile(v.path);
            }
            try {
              await refreshLiveForMedia(replaceId);
            } catch (e) {
              console.error("[cms] live refresh after media replace failed", e);
            }
            return Response.json(mapRow(row));
          }

          const row = await dbOne<any>(
            `INSERT INTO cms_media (filename, title, alt, caption, mime, size, width, height, format, path, variants, created_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12) RETURNING *`,
            [
              file.name || `image.${meta.format}`,
              title || null,
              alt,
              caption || null,
              meta.mime,
              file.size,
              meta.width,
              meta.height,
              meta.format,
              mainPath,
              JSON.stringify(savedVariants),
              u.id,
            ],
          );
          return Response.json(mapRow(row));
        } catch (e: any) {
          for (const p of newPaths) await deleteFile(p);
          console.error("[cms] media upload failed", e);
          return jsonError(e?.message || "بارگذاری فایل ناموفق بود.", 500);
        }
      },
    },
  },
});
