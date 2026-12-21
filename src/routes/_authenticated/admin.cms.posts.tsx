import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { CmsEditor } from "@/components/cms/CmsEditor";
import {
  apiCmsCreateCategory,
  apiCmsDelete,
  apiCmsDuplicate,
  apiCmsGetPost,
  apiCmsListCategories,
  apiCmsListMedia,
  apiCmsListPosts,
  apiCmsPublish,
  apiCmsUnpublish,
  apiCmsUsage,
  type CmsAdminItem,
  type CmsListItem,
} from "@/lib/cms-api";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/cms/posts")({
  component: AdminCmsPosts,
});

const statusFa: Record<string, string> = {
  draft: "پیش‌نویس",
  pending_review: "در انتظار بررسی",
  published: "منتشرشده",
  scheduled: "زمان‌بندی‌شده",
};

function AdminCmsPosts() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<CmsAdminItem | null | undefined>(undefined);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [newCat, setNewCat] = useState("");
  const [showCats, setShowCats] = useState(false);
  const list = useQuery({ queryKey: ["cms-posts"], queryFn: apiCmsListPosts });
  const media = useQuery({
    queryKey: ["cms-media-all"],
    queryFn: () => apiCmsListMedia("", "all"),
  });
  const cats = useQuery({ queryKey: ["cms-categories"], queryFn: apiCmsListCategories });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["cms-posts"] });
    void qc.invalidateQueries({ queryKey: ["cms-overview"] });
  };

  async function addCategory() {
    if (newCat.trim().length < 2) return void toast.error("نام دسته‌بندی را وارد کنید");
    try {
      await apiCmsCreateCategory(newCat.trim());
      setNewCat("");
      toast.success("دسته‌بندی اضافه شد");
      void qc.invalidateQueries({ queryKey: ["cms-categories"] });
    } catch (e) {
      toast.error((e as Error).message || "ثبت ناموفق بود");
    }
  }

  async function openEdit(id: string) {
    const item = await apiCmsGetPost(id).catch(() => null);
    if (!item) return void toast.error("بارگذاری نوشته ناموفق بود");
    setEditing(item);
  }

  async function publish(row: CmsListItem) {
    setBusyId(row.id);
    try {
      const r = await apiCmsPublish("post", row.id);
      if (!r.ok) toast.error("انتشار مسدود شد: " + r.errors.join(" | "));
      else toast.success("نوشته منتشر شد");
      refresh();
    } catch (e) {
      toast.error((e as Error).message || "انتشار ناموفق بود");
    } finally {
      setBusyId(null);
    }
  }

  async function unpublish(row: CmsListItem) {
    if (!confirm(`خروج «${row.title}» از انتشار؟`)) return;
    setBusyId(row.id);
    try {
      await apiCmsUnpublish("post", row.id);
      toast.success("از انتشار خارج شد");
      refresh();
    } catch (e) {
      toast.error((e as Error).message || "انجام نشد");
    } finally {
      setBusyId(null);
    }
  }

  async function duplicate(row: CmsListItem) {
    setBusyId(row.id);
    try {
      await apiCmsDuplicate("post", row.id);
      toast.success("کپی ساخته شد (پیش‌نویس)");
      refresh();
    } catch (e) {
      toast.error((e as Error).message || "کپی ناموفق بود");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(row: CmsListItem) {
    setBusyId(row.id);
    try {
      const usage = await apiCmsUsage("post", row.id);
      const usageText = usage.length
        ? `\n\nدر این موارد استفاده شده:\n${usage.map((u) => `• ${u.label}${u.detail ? ` (${u.detail})` : ""}`).join("\n")}\n\nبا تأیید، ارجاع‌های منو و پیوندهای داخلی به آن حذف می‌شوند.`
        : "";
      if (!confirm(`حذف «${row.title}»؟${usageText}`)) return;
      await apiCmsDelete("post", row.id, usage.length > 0);
      toast.success("حذف شد");
      refresh();
    } catch (e) {
      toast.error((e as Error).message || "حذف ناموفق بود");
    } finally {
      setBusyId(null);
    }
  }

  if (editing !== undefined) {
    if (media.isLoading) return <Skeleton className="h-96 rounded-none" />;
    return (
      <CmsEditor
        key={editing?.id ?? "new-post"}
        type="post"
        initial={editing}
        media={media.data ?? []}
        categories={cats.data ?? []}
        onDone={() => {
          setEditing(undefined);
          refresh();
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-ink pb-4">
        <div>
          <div className="eyebrow flex items-center gap-3">
            <span className="h-px w-8 bg-primary" /> CMS / BLOG
          </div>
          <h1 className="mt-1.5 font-display text-3xl font-bold">نوشته‌های بلاگ</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="rounded-none border-ink/40"
            onClick={() => setShowCats((v) => !v)}
          >
            دسته‌بندی‌ها
          </Button>
          <Button className="rounded-none" onClick={() => setEditing(null)}>
            نوشته جدید
          </Button>
        </div>
      </div>

      {showCats && (
        <div className="card-tech space-y-3 p-4">
          <div className="flex flex-wrap gap-2">
            {(cats.data ?? []).map((c) => (
              <span key={c.id} className="border border-ink/25 bg-background px-2.5 py-1 text-xs">
                {c.name} <span className="text-muted-foreground num">({c.post_count})</span>
              </span>
            ))}
            {!cats.data?.length && (
              <span className="text-xs text-muted-foreground">دسته‌بندی‌ای ثبت نشده است.</span>
            )}
          </div>
          <div className="flex max-w-md gap-2">
            <Input
              aria-label="نام دسته‌بندی جدید"
              value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
              placeholder="نام دسته‌بندی جدید"
            />
            <Button size="sm" className="shrink-0 rounded-none" onClick={addCategory}>
              افزودن
            </Button>
          </div>
        </div>
      )}

      {list.error ? (
        <p className="text-destructive">بارگذاری نوشته‌ها ناموفق بود.</p>
      ) : list.isLoading ? (
        <Skeleton className="h-64 rounded-none" />
      ) : !list.data?.length ? (
        <div className="card-tech p-8 text-center text-muted-foreground">
          هنوز نوشته‌ای ثبت نشده است.
        </div>
      ) : (
        <div className="card-tech overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-ink/30 font-mono text-[11px] text-muted-foreground">
              <tr>
                <th className="p-3 text-right">عنوان</th>
                <th className="text-right">اسلاگ</th>
                <th className="text-right">دسته‌بندی</th>
                <th className="text-right">وضعیت</th>
                <th className="text-right">به‌روزرسانی</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.data.map((p) => (
                <tr key={p.id} className="border-t border-border align-top">
                  <td className="max-w-56 p-3">
                    <div className="break-words font-medium [overflow-wrap:anywhere]">
                      {p.title || "بدون عنوان"}
                    </div>
                    {p.last_publish_error && (
                      <div className="mt-1 text-[11px] leading-5 text-destructive">
                        آخرین انتشار ناموفق: {p.last_publish_error.slice(0, 140)}
                      </div>
                    )}
                  </td>
                  <td className="p-3 font-mono text-xs" dir="ltr">
                    /blog/{p.slug}
                  </td>
                  <td className="p-3 text-xs text-muted-foreground">{p.category_name ?? "—"}</td>
                  <td className="p-3 text-xs">
                    <span
                      className={
                        p.live
                          ? "border border-success px-1.5 py-0.5 text-success"
                          : p.status === "scheduled"
                            ? "border border-warning px-1.5 py-0.5 text-warning"
                            : "border border-ink/30 px-1.5 py-0.5 text-muted-foreground"
                      }
                    >
                      {p.live ? "منتشرشده" : (statusFa[p.status] ?? p.status)}
                    </span>
                  </td>
                  <td className="p-3 text-xs text-muted-foreground">
                    {formatDate(p.updated_at, false)}
                  </td>
                  <td className="whitespace-nowrap p-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-none border-ink/40"
                        onClick={() => openEdit(p.id)}
                      >
                        ویرایش
                      </Button>
                      {p.live ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="rounded-none"
                          disabled={busyId === p.id}
                          onClick={() => unpublish(p)}
                        >
                          خروج از انتشار
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          className="rounded-none"
                          disabled={busyId === p.id}
                          onClick={() => publish(p)}
                        >
                          انتشار
                        </Button>
                      )}
                      {p.live && (
                        <Button size="sm" variant="ghost" className="rounded-none" asChild>
                          <a href={`/blog/${p.slug}`} target="_blank" rel="noreferrer">
                            مشاهده
                          </a>
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="rounded-none"
                        disabled={busyId === p.id}
                        onClick={() => duplicate(p)}
                      >
                        کپی
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="rounded-none text-destructive hover:text-destructive"
                        disabled={busyId === p.id}
                        onClick={() => remove(p)}
                      >
                        حذف
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
