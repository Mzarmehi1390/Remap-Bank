import { useEffect, useState } from "react";
import { ExternalLink, Eye, History, Save, Send, Trash2, Undo2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { RichEditor } from "./RichEditor";
import {
  apiCmsDelete,
  apiCmsGetPage,
  apiCmsGetPost,
  apiCmsListRevisions,
  apiCmsPublish,
  apiCmsRestore,
  apiCmsSaveContent,
  apiCmsSchedule,
  apiCmsSubmitForReview,
  apiCmsUnpublish,
  apiCmsUsage,
  apiCmsValidate,
  type CmsAdminItem,
  type CmsClientDraft,
  type CmsMedia,
  type CmsValidationReport,
} from "@/lib/cms-api";
import {
  APPROVED_TEMPLATES,
  TEMPLATE_LABELS,
  stripInline,
  slugify,
  type CmsBlock,
  type CmsTemplate,
} from "@/lib/cms-validation";
import { formatDate } from "@/lib/format";

type Revision = {
  id: string;
  note: string | null;
  title: string;
  slug: string;
  created_at: string;
};
const sel = "h-9 w-full rounded-none border border-ink/40 bg-background px-2 text-sm";

function firstParagraph(blocks: CmsBlock[]): string {
  const p = blocks.find(
    (b): b is Extract<CmsBlock, { type: "paragraph" }> => b.type === "paragraph",
  );
  return p ? stripInline(p.text ?? "").trim() : "";
}

export function CmsEditor({
  type,
  initial,
  media,
  categories = [],
  onDone,
}: {
  type: "page" | "post";
  initial: CmsAdminItem | null;
  media: CmsMedia[];
  categories?: { id: string; name: string; slug: string }[];
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const isPost = type === "post";
  const label = isPost ? "نوشته" : "صفحه";
  const [id, setId] = useState<string | null>(initial?.id ?? null);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [excerpt, setExcerpt] = useState(initial?.excerpt ?? "");
  const [template, setTemplate] = useState<string>(initial?.template ?? "default");
  const [blocks, setBlocks] = useState<CmsBlock[]>((initial?.blocks as CmsBlock[]) ?? []);
  const [seoTitle, setSeoTitle] = useState(initial?.seo_title ?? "");
  const [seoDesc, setSeoDesc] = useState(initial?.seo_description ?? "");
  const [canonical, setCanonical] = useState(initial?.canonical_url ?? "");
  const [ogImageId, setOgImageId] = useState(initial?.og_image_id ?? "");
  const [noindex, setNoindex] = useState(!!initial?.noindex);
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? "");
  const [featuredId, setFeaturedId] = useState(initial?.featured_media_id ?? "");
  const [tagsText, setTagsText] = useState((initial?.tags ?? []).join("، "));
  const [authorName, setAuthorName] = useState(initial?.author_name ?? "");
  const [report, setReport] = useState<CmsValidationReport | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [live, setLive] = useState(!!initial?.live);
  const [lastError, setLastError] = useState<string | null>(initial?.last_publish_error ?? null);
  const [scheduledAt, setScheduledAt] = useState(
    initial?.scheduled_at ? new Date(initial.scheduled_at).toISOString().slice(0, 16) : "",
  );
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [showRevisions, setShowRevisions] = useState(false);

  const images = media.filter((m) => m.mime.startsWith("image/"));

  async function loadRevisions(entityId: string) {
    try {
      setRevisions((await apiCmsListRevisions(type, entityId)) as Revision[]);
    } catch {
      setRevisions([]);
    }
  }

  useEffect(() => {
    if (id) void loadRevisions(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function buildDraft(entityId: string | null = id): CmsClientDraft {
    const tags = tagsText
      .split(/[,،\n]/)
      .map((t) => t.trim())
      .filter(Boolean);
    return {
      type,
      id: entityId,
      title: title.trim(),
      slug: slug.trim(),
      excerpt: excerpt.trim(),
      ...(isPost ? {} : { template }),
      blocks,
      seo_title: seoTitle.trim(),
      seo_description: seoDesc.trim(),
      canonical_url: canonical.trim(),
      og_image_id: ogImageId || null,
      noindex,
      ...(isPost
        ? {
            category_id: categoryId || null,
            featured_media_id: featuredId || null,
            tags,
            author_name: authorName.trim(),
          }
        : {}),
    };
  }

  function invalidateLists() {
    void qc.invalidateQueries({ queryKey: ["cms-pages"] });
    void qc.invalidateQueries({ queryKey: ["cms-posts"] });
    void qc.invalidateQueries({ queryKey: ["cms-overview"] });
    void qc.invalidateQueries({ queryKey: ["cms-navigation"] });
  }

  async function doSave(entityId: string | null): Promise<string> {
    const r = await apiCmsSaveContent(buildDraft(entityId));
    if (!entityId) setId(r.id);
    await loadRevisions(r.id);
    return r.id;
  }

  async function onValidate() {
    setBusy("validate");
    try {
      const r = await apiCmsValidate(buildDraft());
      setReport(r);
      if (r.errors.length === 0) toast.success("بررسی انجام شد؛ خطایی پیدا نشد.");
      else toast.error("بررسی ناموفق بود. دلایل را ببینید.");
    } catch (e) {
      toast.error((e as Error).message || "بررسی ناموفق بود");
    } finally {
      setBusy(null);
    }
  }

  async function onSaveDraft() {
    setBusy("save");
    try {
      await doSave(id);
      invalidateLists();
      toast.success(`${label} ذخیره شد (پیش‌نویس)`);
    } catch (e) {
      toast.error((e as Error).message || "ذخیره ناموفق بود");
    } finally {
      setBusy(null);
    }
  }

  async function onPublish() {
    setBusy("publish");
    try {
      const entityId = await doSave(id);
      const r = await apiCmsPublish(type, entityId);
      setReport({ errors: r.errors, warnings: r.warnings });
      if (!r.ok) {
        setLastError(r.errors.join(" | "));
        toast.error("انتشار مسدود شد. دلایل را ببینید.");
        return;
      }
      setLive(true);
      setLastError(null);
      invalidateLists();
      toast.success(`${label} منتشر شد و نقشه سایت به‌روز شد`);
    } catch (e) {
      toast.error((e as Error).message || "انتشار ناموفق بود");
    } finally {
      setBusy(null);
    }
  }

  async function onSubmitReview() {
    setBusy("review");
    try {
      const entityId = await doSave(id);
      await apiCmsSubmitForReview(type, entityId);
      invalidateLists();
      toast.success(`${label} برای بررسی ارسال شد`);
    } catch (e) {
      toast.error((e as Error).message || "ارسال ناموفق بود");
    } finally {
      setBusy(null);
    }
  }

  async function onSchedule() {
    if (!scheduledAt) return void toast.error("زمان انتشار را انتخاب کنید");
    setBusy("schedule");
    try {
      const entityId = await doSave(id);
      const iso = new Date(scheduledAt).toISOString();
      const r = await apiCmsSchedule(type, entityId, iso);
      setReport({ errors: r.errors, warnings: r.warnings });
      if (!r.ok) return void toast.error(r.errors[0] || "زمان‌بندی ناموفق بود");
      invalidateLists();
      toast.success("انتشار زمان‌بندی شد");
    } catch (e) {
      toast.error((e as Error).message || "زمان‌بندی ناموفق بود");
    } finally {
      setBusy(null);
    }
  }

  async function onUnpublish() {
    if (!id) return;
    if (!confirm("خروج از انتشار؟ نسخه منتشرشده از سایت و نقشه سایت حذف می‌شود.")) return;
    setBusy("unpublish");
    try {
      await apiCmsUnpublish(type, id);
      setLive(false);
      invalidateLists();
      toast.success("از انتشار خارج شد");
    } catch (e) {
      toast.error((e as Error).message || "انجام نشد");
    } finally {
      setBusy(null);
    }
  }

  async function onDelete() {
    if (!id) return void onDone();
    setBusy("delete");
    try {
      const usage = await apiCmsUsage(type, id);
      const usageText = usage.length
        ? `\n\nاین ${label} در موارد زیر استفاده شده است:\n${usage.map((u) => `• ${u.label}${u.detail ? ` (${u.detail})` : ""}`).join("\n")}`
        : "";
      const force = usage.length > 0;
      if (
        !confirm(
          `حذف «${title || label}»؟${usageText}${force ? "\n\nبا تأیید، ارجاع‌های منو و پیوندهای داخلی به آن حذف می‌شوند." : ""}`,
        )
      )
        return;
      await apiCmsDelete(type, id, force);
      invalidateLists();
      toast.success("حذف شد");
      onDone();
    } catch (e) {
      toast.error((e as Error).message || "حذف ناموفق بود");
    } finally {
      setBusy(null);
    }
  }

  async function onRestore(revisionId: string) {
    if (!id) return;
    if (
      !confirm(
        "بازیابی این نسخه؟ محتوای فعلی پیش‌نویس جایگزین می‌شود. نسخه منتشرشده تغییر نمی‌کند تا وقتی دوباره منتشر کنید.",
      )
    )
      return;
    setBusy("restore");
    try {
      await apiCmsRestore(type, id, revisionId);
      const fresh = isPost ? await apiCmsGetPost(id) : await apiCmsGetPage(id);
      if (fresh) {
        setTitle(fresh.title);
        setSlug(fresh.slug);
        setExcerpt(fresh.excerpt ?? "");
        if (fresh.template) setTemplate(fresh.template);
        setBlocks((fresh.blocks as CmsBlock[]) ?? []);
        setSeoTitle(fresh.seo_title ?? "");
        setSeoDesc(fresh.seo_description ?? "");
        setCanonical(fresh.canonical_url ?? "");
        setOgImageId(fresh.og_image_id ?? "");
        setNoindex(!!fresh.noindex);
        setCategoryId(fresh.category_id ?? "");
        setFeaturedId(fresh.featured_media_id ?? "");
        setTagsText((fresh.tags ?? []).join("، "));
        setAuthorName(fresh.author_name ?? "");
      }
      await loadRevisions(id);
      setReport(null);
      invalidateLists();
      toast.success("نسخه بازیابی شد (پیش‌نویس)");
    } catch (e) {
      toast.error((e as Error).message || "بازیابی ناموفق بود");
    } finally {
      setBusy(null);
    }
  }

  function autoFillSeo() {
    if (!seoTitle.trim()) setSeoTitle(`${title.trim()} | بانک ریمپ`.slice(0, 70));
    if (!seoDesc.trim()) {
      const base = excerpt.trim() || firstParagraph(blocks);
      setSeoDesc(base.slice(0, 160));
    }
  }

  const seoTitleLen = (seoTitle.trim() || `${title.trim()} | بانک ریمپ`).length;
  const seoDescLen = (seoDesc.trim() || excerpt.trim() || firstParagraph(blocks).slice(0, 160))
    .length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-ink pb-4">
        <div>
          <div className="eyebrow flex items-center gap-3">
            <span className="h-px w-8 bg-primary" /> CMS / {isPost ? "BLOG POST" : "PAGE"}
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-bold sm:text-3xl">
            {id ? `ویرایش ${label}` : `${label} جدید`}
            {initial?.status === "scheduled" && (
              <span className="ms-2 align-middle border border-warning px-2 py-0.5 text-xs font-normal text-warning">
                زمان‌بندی‌شده
              </span>
            )}
            {live && (
              <span className="ms-2 align-middle border border-success px-2 py-0.5 text-xs font-normal text-success">
                منتشرشده
              </span>
            )}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {id && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-none border-ink/40"
              asChild
            >
              <a href={`/preview/${type}/${id}`} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" /> پیش‌نمایش
              </a>
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" className="rounded-none" onClick={onDone}>
            بازگشت به فهرست
          </Button>
        </div>
      </div>

      {lastError && (
        <div
          role="alert"
          className="border border-destructive/40 bg-destructive/10 p-3 text-sm leading-7 text-destructive"
        >
          <span className="font-bold">آخرین انتشار ناموفق بود: </span>
          {lastError}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-4">
          <div className="card-tech grid gap-3 p-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="cms-title">عنوان {label} *</Label>
              <Input
                id="cms-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`عنوان ${label}`}
              />
            </div>
            <div>
              <Label htmlFor="cms-slug">اسلاگ (آدرس) *</Label>
              <div className="flex gap-2">
                <Input
                  id="cms-slug"
                  dir="ltr"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
                  placeholder="my-page"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="shrink-0 rounded-none border-ink/40"
                  onClick={() => setSlug(slugify(title))}
                >
                  ساخت از عنوان
                </Button>
              </div>
              <p className="mt-1 font-mono text-[10px] text-muted-foreground" dir="ltr">
                {isPost ? `/blog/${slug || "…"}` : `/${slug || "…"}`}
              </p>
            </div>
            {!isPost ? (
              <div>
                <Label htmlFor="cms-template">قالب (فقط قالب‌های تأییدشده)</Label>
                <select
                  id="cms-template"
                  className={sel}
                  value={template}
                  onChange={(e) => setTemplate(e.target.value)}
                >
                  {APPROVED_TEMPLATES.map((t) => (
                    <option key={t} value={t}>
                      {TEMPLATE_LABELS[t as CmsTemplate]}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  ساختار قالب و طراحی سایت از CMS قابل تغییر نیست.
                </p>
              </div>
            ) : (
              <div>
                <Label htmlFor="cms-author">نویسنده</Label>
                <Input
                  id="cms-author"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="نام نویسنده"
                />
              </div>
            )}
            <div className={isPost ? "" : "sm:col-span-2"}>
              <Label htmlFor="cms-excerpt">
                {isPost ? "خلاصه نوشته *" : "توضیح کوتاه (اختیاری)"}
              </Label>
              <Textarea
                id="cms-excerpt"
                rows={3}
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                placeholder={
                  isPost ? "خلاصه‌ای که در فهرست مجله نمایش داده می‌شود…" : "توضیح کوتاه صفحه…"
                }
              />
              <p className="mt-1 text-[11px] text-muted-foreground num">
                {excerpt.trim().length} کاراکتر
              </p>
            </div>
            {isPost && (
              <>
                <div>
                  <Label htmlFor="cms-cat">دسته‌بندی</Label>
                  <select
                    id="cms-cat"
                    className={sel}
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                  >
                    <option value="">— بدون دسته‌بندی —</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="cms-tags">برچسب‌ها (با کاما جدا کنید)</Label>
                  <Input
                    id="cms-tags"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="ریمپ، ایسیو، بوش"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="cms-featured">تصویر شاخص</Label>
                  <select
                    id="cms-featured"
                    className={sel}
                    value={featuredId}
                    onChange={(e) => setFeaturedId(e.target.value)}
                  >
                    <option value="">— بدون تصویر شاخص —</option>
                    {images.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title || m.filename} ({m.width ?? "?"}×{m.height ?? "?"})
                      </option>
                    ))}
                  </select>
                  {featuredId && images.find((m) => m.id === featuredId) && (
                    <img
                      src={images.find((m) => m.id === featuredId)!.url}
                      alt=""
                      className="mt-2 max-h-36 w-auto border border-ink/20 bg-card"
                    />
                  )}
                </div>
              </>
            )}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">محتوای {label}</h2>
              <span className="font-mono text-[10px] text-muted-foreground">
                {blocks.length} BLOCKS
              </span>
            </div>
            <RichEditor blocks={blocks} onChange={setBlocks} media={media} />
          </div>
        </div>

        <aside className="min-w-0 space-y-4">
          <div className="card-tech space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">سئو</h2>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="rounded-none text-xs"
                onClick={autoFillSeo}
              >
                پر کردن خودکار
              </Button>
            </div>
            <div>
              <Label htmlFor="cms-seo-title">عنوان سئو (۳۰ تا ۷۰ کاراکتر)</Label>
              <Input
                id="cms-seo-title"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                placeholder={`${title || "عنوان"} | بانک ریمپ`}
              />
              <p
                className={`mt-1 text-[11px] num ${seoTitleLen < 30 || seoTitleLen > 70 ? "text-destructive" : "text-muted-foreground"}`}
              >
                {seoTitleLen} / ۷۰
              </p>
            </div>
            <div>
              <Label htmlFor="cms-seo-desc">توضیحات متا (۷۰ تا ۱۶۰ کاراکتر)</Label>
              <Textarea
                id="cms-seo-desc"
                rows={3}
                value={seoDesc}
                onChange={(e) => setSeoDesc(e.target.value)}
              />
              <p
                className={`mt-1 text-[11px] num ${seoDescLen < 70 || seoDescLen > 160 ? "text-destructive" : "text-muted-foreground"}`}
              >
                {seoDescLen} / ۱۶۰
              </p>
            </div>
            <div>
              <Label htmlFor="cms-canonical">کنونیکال (خالی = خودکار)</Label>
              <Input
                id="cms-canonical"
                dir="ltr"
                value={canonical}
                onChange={(e) => setCanonical(e.target.value)}
                placeholder="https://example.com/page"
              />
            </div>
            <div>
              <Label htmlFor="cms-og">تصویر Open Graph</Label>
              <select
                id="cms-og"
                className={sel}
                value={ogImageId}
                onChange={(e) => setOgImageId(e.target.value)}
              >
                <option value="">— خودکار —</option>
                {images.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title || m.filename}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center justify-between gap-3 border-t border-ink/10 pt-3 text-sm">
              <span>
                noindex
                <span className="block text-[11px] text-muted-foreground">
                  صفحه از موتورهای جستجو و نقشه سایت پنهان می‌شود.
                </span>
              </span>
              <Switch checked={noindex} onCheckedChange={setNoindex} />
            </label>
          </div>

          <div className="card-tech space-y-3 p-4">
            <h2 className="font-display text-base font-bold">انتشار</h2>
            <Button
              type="button"
              variant="outline"
              className="w-full rounded-none border-ink/40"
              disabled={busy !== null}
              onClick={onValidate}
            >
              <Eye className="size-4" />{" "}
              {busy === "validate" ? "در حال بررسی…" : "بررسی پیش از انتشار"}
            </Button>
            {report && (
              <div className="space-y-2 text-xs leading-6">
                {report.errors.length > 0 ? (
                  <div className="border border-destructive/40 bg-destructive/10 p-2.5 text-destructive">
                    <div className="mb-1 font-bold">
                      خطاها ({report.errors.length}) — انتشار مسدود است:
                    </div>
                    <ul className="list-disc space-y-1 ps-4">
                      {report.errors.map((e) => (
                        <li key={e}>{e}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className="border border-success/40 bg-success/10 p-2.5 text-success">
                    خطایی وجود ندارد.
                  </div>
                )}
                {report.warnings.length > 0 && (
                  <div className="border border-warning/40 bg-warning/10 p-2.5 text-warning">
                    <div className="mb-1 font-bold">هشدارها ({report.warnings.length}):</div>
                    <ul className="list-disc space-y-1 ps-4">
                      {report.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              className="w-full rounded-none border-ink/40"
              disabled={busy !== null}
              onClick={onSaveDraft}
            >
              <Save className="size-4" /> {busy === "save" ? "در حال ذخیره…" : "ذخیره پیش‌نویس"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full rounded-none border-ink/40"
              disabled={busy !== null}
              onClick={onSubmitReview}
            >
              {busy === "review" ? "در حال ارسال…" : "ارسال برای بررسی"}
            </Button>
            <Button
              type="button"
              className="w-full rounded-none"
              disabled={busy !== null}
              onClick={onPublish}
            >
              <Send className="size-4" />{" "}
              {busy === "publish" ? "در حال انتشار…" : live ? "انتشار تغییرات" : "انتشار"}
            </Button>
            <div className="border-t border-ink/10 pt-3">
              <Label htmlFor="cms-schedule">زمان‌بندی انتشار</Label>
              <div className="flex gap-2">
                <Input
                  id="cms-schedule"
                  type="datetime-local"
                  dir="ltr"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0 rounded-none border-ink/40"
                  disabled={busy !== null}
                  onClick={onSchedule}
                >
                  {busy === "schedule" ? "…" : "ثبت"}
                </Button>
              </div>
            </div>
            {live && (
              <Button
                type="button"
                variant="outline"
                className="w-full rounded-none border-destructive/50 text-destructive hover:text-destructive"
                disabled={busy !== null}
                onClick={onUnpublish}
              >
                <Undo2 className="size-4" /> {busy === "unpublish" ? "…" : "خروج از انتشار"}
              </Button>
            )}
            {id && (
              <Button
                type="button"
                variant="ghost"
                className="w-full rounded-none text-destructive hover:text-destructive"
                disabled={busy !== null}
                onClick={onDelete}
              >
                <Trash2 className="size-4" /> {busy === "delete" ? "…" : `حذف ${label}`}
              </Button>
            )}
          </div>

          {id && (
            <div className="card-tech p-4">
              <button
                type="button"
                className="flex w-full items-center justify-between text-start"
                onClick={() => setShowRevisions((v) => !v)}
              >
                <span className="flex items-center gap-2 font-display text-base font-bold">
                  <History className="size-4 text-primary" /> نسخه‌ها ({revisions.length})
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {showRevisions ? "HIDE" : "SHOW"}
                </span>
              </button>
              {showRevisions && (
                <div className="mt-3 space-y-1.5">
                  {revisions.length === 0 && (
                    <p className="text-xs text-muted-foreground">نسخه‌ای ثبت نشده است.</p>
                  )}
                  {revisions.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-2 border border-ink/15 bg-background p-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">{r.note || "نسخه"}</div>
                        <div className="font-mono text-[10px] text-muted-foreground" dir="ltr">
                          {formatDate(r.created_at)}
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="shrink-0 rounded-none border-ink/40"
                        disabled={busy !== null}
                        onClick={() => onRestore(r.id)}
                      >
                        بازیابی
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
