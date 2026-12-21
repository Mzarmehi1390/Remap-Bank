import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  apiCmsDeleteMedia,
  apiCmsListMedia,
  apiCmsMediaUsage,
  apiCmsUpdateMedia,
  apiCmsUploadMedia,
  makeImageVariants,
  type CmsMedia,
} from "@/lib/cms-api";
import { formatBytes, formatDate, toFa } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/cms/media")({
  component: AdminCmsMedia,
});

function urlOf(m: { path?: string; url?: string }) {
  return m.url || `/api/files/${m.path}`;
}

function AdminCmsMedia() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<"all" | "image">("all");
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState({ title: "", alt: "", caption: "" });
  const [uploading, setUploading] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editMeta, setEditMeta] = useState({ title: "", alt: "", caption: "" });
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [deletePrompt, setDeletePrompt] = useState<{
    media: CmsMedia;
    usage: { kind: string; label: string; detail: string }[];
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ["cms-media", q, kind],
    queryFn: () => apiCmsListMedia(q, kind),
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["cms-media"] });
    void qc.invalidateQueries({ queryKey: ["cms-media-all"] });
    void qc.invalidateQueries({ queryKey: ["cms-overview"] });
  };

  async function onUpload(e: FormEvent) {
    e.preventDefault();
    if (!file) return void toast.error("فایلی انتخاب نشده است");
    if (file.size > 5 * 1024 * 1024) return void toast.error("حجم فایل حداکثر ۵ مگابایت است");
    setUploading(true);
    try {
      // Browser-generated responsive variants (WebP 480/960) when possible.
      const variants = await makeImageVariants(file);
      await apiCmsUploadMedia(file, meta, { variants });
      toast.success("فایل بارگذاری شد");
      setFile(null);
      setMeta({ title: "", alt: "", caption: "" });
      const input = document.getElementById("cms-media-file") as HTMLInputElement | null;
      if (input) input.value = "";
      refresh();
    } catch (err) {
      toast.error((err as Error).message || "بارگذاری ناموفق بود");
    } finally {
      setUploading(false);
    }
  }

  async function saveMeta(id: string) {
    setBusyId(id);
    try {
      await apiCmsUpdateMedia(id, editMeta);
      toast.success("اطلاعات فایل ذخیره شد");
      setEditId(null);
      refresh();
    } catch (e) {
      toast.error((e as Error).message || "ذخیره ناموفق بود");
    } finally {
      setBusyId(null);
    }
  }

  async function replace(m: CmsMedia) {
    if (!replaceFile) return void toast.error("فایل جایگزین را انتخاب کنید");
    if (replaceFile.size > 5 * 1024 * 1024)
      return void toast.error("حجم فایل حداکثر ۵ مگابایت است");
    setBusyId(m.id);
    try {
      const variants = await makeImageVariants(replaceFile);
      await apiCmsUploadMedia(replaceFile, editMeta, { id: m.id, variants });
      toast.success("فایل جایگزین شد");
      setReplaceFile(null);
      setEditId(null);
      refresh();
    } catch (e) {
      toast.error((e as Error).message || "جایگزینی ناموفق بود");
    } finally {
      setBusyId(null);
    }
  }

  async function askDelete(m: CmsMedia) {
    try {
      const usage = await apiCmsMediaUsage(m.id);
      if (usage.length) {
        setDeletePrompt({ media: m, usage });
        return;
      }
      if (!confirm(`حذف فایل «${m.title || m.filename}»؟`)) return;
      await apiCmsDeleteMedia(m.id, false);
      toast.success("حذف شد");
      refresh();
    } catch (e) {
      toast.error((e as Error).message || "حذف ناموفق بود");
    }
  }

  async function confirmForceDelete() {
    if (!deletePrompt) return;
    setBusyId(deletePrompt.media.id);
    try {
      await apiCmsDeleteMedia(deletePrompt.media.id, true);
      toast.success("فایل حذف شد و ارجاع‌ها پاک شد");
      setDeletePrompt(null);
      refresh();
    } catch (e) {
      toast.error((e as Error).message || "حذف ناموفق بود");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="border-b-2 border-ink pb-4">
        <div className="eyebrow flex items-center gap-3">
          <span className="h-px w-8 bg-primary" /> CMS / MEDIA LIBRARY
        </div>
        <h1 className="mt-1.5 font-display text-3xl font-bold">کتابخانه رسانه</h1>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
          فایل‌ها در همان فضای ذخیره‌سازی فعلی (پوشه media) نگهداری می‌شوند. حداکثر حجم هر فایل ۵
          مگابایت و حداکثر ابعاد ۶۰۰۰ پیکسل است. فرمت‌های WebP و AVIF ترجیح داده می‌شوند.
        </p>
      </div>

      {deletePrompt && (
        <div
          role="alertdialog"
          aria-label="گزارش استفاده فایل"
          className="border-2 border-destructive bg-destructive/10 p-4"
        >
          <div className="font-display text-base font-bold text-destructive">
            این فایل در جاهای دیگر استفاده شده است
          </div>
          <p className="mt-1 text-sm leading-7">
            «{deletePrompt.media.title || deletePrompt.media.filename}» در{" "}
            {toFa(deletePrompt.usage.length)} مورد استفاده شده است. حذف بدون تأیید انجام نمی‌شود.
          </p>
          <ul className="mt-2 list-disc space-y-1 ps-5 text-sm leading-7">
            {deletePrompt.usage.map((u, i) => (
              <li key={i}>
                {u.label} — {u.detail}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs leading-6 text-muted-foreground">
            با حذف با تأیید، تصویر از بلوک‌های محتوای صفحه‌ها/نوشته‌ها حذف می‌شود و ارجاع تصویر شاخص
            و Open Graph پاک می‌شود؛ نسخه‌های منتشرشده هم بازسازی می‌شوند.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="destructive"
              className="rounded-none"
              disabled={busyId !== null}
              onClick={confirmForceDelete}
            >
              حذف با تأیید
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-none border-ink/40"
              onClick={() => setDeletePrompt(null)}
            >
              انصراف
            </Button>
          </div>
        </div>
      )}

      <form onSubmit={onUpload} className="card-tech grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <h2 className="font-display text-lg font-bold sm:col-span-2 lg:col-span-4">
          بارگذاری فایل جدید
        </h2>
        <div>
          <Label htmlFor="cms-media-file">فایل تصویر (حداکثر ۵MB)</Label>
          <Input
            id="cms-media-file"
            type="file"
            accept="image/webp,image/avif,image/png,image/jpeg,image/gif"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFile(f);
              if (f && !meta.title)
                setMeta((m) => ({ ...m, title: f.name.replace(/\.[^.]+$/, "") }));
            }}
          />
        </div>
        <div>
          <Label htmlFor="cms-media-title">عنوان</Label>
          <Input
            id="cms-media-title"
            value={meta.title}
            onChange={(e) => setMeta({ ...meta, title: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="cms-media-alt">متن جایگزین (alt)</Label>
          <Input
            id="cms-media-alt"
            value={meta.alt}
            onChange={(e) => setMeta({ ...meta, alt: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="cms-media-caption">توضیح (caption)</Label>
          <Input
            id="cms-media-caption"
            value={meta.caption}
            onChange={(e) => setMeta({ ...meta, caption: e.target.value })}
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-4">
          <Button type="submit" className="rounded-none" disabled={uploading}>
            {uploading ? "در حال بارگذاری…" : "بارگذاری"}
          </Button>
        </div>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="جستجوی رسانه"
          placeholder="جستجوی عنوان، alt یا نام فایل…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="w-64 rounded-none border-ink/40 bg-card"
        />
        <select
          aria-label="فیلتر نوع فایل"
          className="h-9 rounded-none border border-ink/40 bg-card px-2 text-sm"
          value={kind}
          onChange={(e) => setKind(e.target.value as "all" | "image")}
        >
          <option value="all">همه فایل‌ها</option>
          <option value="image">فقط تصاویر</option>
        </select>
        <span className="font-mono text-[11px] text-muted-foreground num">
          {toFa(list.data?.length ?? 0)} فایل
        </span>
      </div>

      {list.error ? (
        <p className="text-destructive">بارگذاری کتابخانه ناموفق بود.</p>
      ) : list.isLoading ? (
        <Skeleton className="h-64 rounded-none" />
      ) : !list.data?.length ? (
        <div className="card-tech p-8 text-center text-muted-foreground">فایلی یافت نشد.</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.data.map((m) => (
            <div key={m.id} className="card-tech overflow-hidden">
              <div className="grid aspect-[16/9] place-items-center border-b border-ink/15 bg-surface">
                {m.mime.startsWith("image/") ? (
                  <img
                    src={urlOf(m)}
                    alt={m.alt || m.title || ""}
                    loading="lazy"
                    decoding="async"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span className="font-mono text-xs text-muted-foreground">
                    {m.format || "FILE"}
                  </span>
                )}
              </div>
              <div className="space-y-2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{m.title || m.filename}</div>
                    <div className="truncate font-mono text-[10px] text-muted-foreground" dir="ltr">
                      {m.filename}
                    </div>
                  </div>
                  <span className="shrink-0 border border-ink/25 px-1.5 py-0.5 font-mono text-[10px] uppercase">
                    {m.format || "?"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] text-muted-foreground">
                  <span>
                    {m.width && m.height ? `${toFa(m.width)}×${toFa(m.height)}` : "ابعاد نامشخص"}
                  </span>
                  <span>{formatBytes(m.size)}</span>
                  <span>{formatDate(m.created_at, false)}</span>
                  {m.variants?.length > 0 && <span className="text-success">srcset ✓</span>}
                </div>
                {m.alt ? (
                  <p className="text-xs leading-6 text-muted-foreground">alt: {m.alt}</p>
                ) : (
                  <p className="text-xs leading-6 text-warning">alt ثبت نشده است</p>
                )}

                {editId === m.id ? (
                  <div className="space-y-2 border-t border-ink/10 pt-2">
                    <Input
                      aria-label="عنوان"
                      placeholder="عنوان"
                      value={editMeta.title}
                      onChange={(e) => setEditMeta({ ...editMeta, title: e.target.value })}
                    />
                    <Input
                      aria-label="متن جایگزین"
                      placeholder="متن جایگزین (alt)"
                      value={editMeta.alt}
                      onChange={(e) => setEditMeta({ ...editMeta, alt: e.target.value })}
                    />
                    <Input
                      aria-label="توضیح"
                      placeholder="توضیح"
                      value={editMeta.caption}
                      onChange={(e) => setEditMeta({ ...editMeta, caption: e.target.value })}
                    />
                    <div>
                      <Label htmlFor={`cms-replace-${m.id}`} className="text-xs">
                        جایگزینی فایل (اختیاری)
                      </Label>
                      <Input
                        id={`cms-replace-${m.id}`}
                        type="file"
                        accept="image/webp,image/avif,image/png,image/jpeg,image/gif"
                        onChange={(e) => setReplaceFile(e.target.files?.[0] ?? null)}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        size="sm"
                        className="rounded-none"
                        disabled={busyId === m.id}
                        onClick={() => saveMeta(m.id)}
                      >
                        ذخیره مشخصات
                      </Button>
                      {replaceFile && (
                        <Button
                          size="sm"
                          variant="secondary"
                          className="rounded-none"
                          disabled={busyId === m.id}
                          onClick={() => replace(m)}
                        >
                          جایگزینی فایل
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="rounded-none"
                        onClick={() => {
                          setEditId(null);
                          setReplaceFile(null);
                        }}
                      >
                        انصراف
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5 border-t border-ink/10 pt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-none border-ink/40"
                      onClick={() => {
                        setEditId(m.id);
                        setEditMeta({
                          title: m.title ?? "",
                          alt: m.alt ?? "",
                          caption: m.caption ?? "",
                        });
                        setReplaceFile(null);
                      }}
                    >
                      ویرایش / جایگزینی
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-none"
                      onClick={() => {
                        void navigator.clipboard
                          ?.writeText(`${window.location.origin}${urlOf(m)}`)
                          .then(
                            () => toast.success("آدرس کپی شد"),
                            () => toast.error("کپی ناموفق بود"),
                          );
                      }}
                    >
                      کپی آدرس
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-none text-destructive hover:text-destructive"
                      disabled={busyId === m.id}
                      onClick={() => askDelete(m)}
                    >
                      حذف
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
