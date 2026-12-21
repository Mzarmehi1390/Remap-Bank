import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { apiCmsGetSeoSettings, apiCmsSaveSeoSettings } from "@/lib/cms-api";
import { toFa } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/cms/settings")({
  component: AdminCmsSettings,
});

function AdminCmsSettings() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["cms-seo"], queryFn: apiCmsGetSeoSettings });
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [perPage, setPerPage] = useState("9");
  const [author, setAuthor] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!q.data) return;
    setTitle(q.data.blog.title);
    setDescription(q.data.blog.description);
    setPerPage(String(q.data.blog.perPage));
    setAuthor(q.data.blog.defaultAuthor);
  }, [q.data]);

  async function save() {
    if (!q.data) return;
    setSaving(true);
    try {
      await apiCmsSaveSeoSettings({
        robots: q.data.robots,
        organization: q.data.organization,
        defaults: q.data.defaults,
        blog: {
          title: title.trim() || "مجله بانک ریمپ",
          description: description.trim(),
          perPage: Number(perPage) || 9,
          defaultAuthor: author.trim() || "تیم بانک ریمپ",
        },
      });
      toast.success("تنظیمات بلاگ ذخیره شد");
      void qc.invalidateQueries({ queryKey: ["cms-seo"] });
      void qc.invalidateQueries({ queryKey: ["cms-blog-meta"] });
    } catch (e) {
      toast.error((e as Error).message || "ذخیره ناموفق بود");
    } finally {
      setSaving(false);
    }
  }

  if (q.isLoading || !q.data) return <Skeleton className="h-80 rounded-none" />;
  if (q.isError) return <p className="text-destructive">بارگذاری تنظیمات ناموفق بود.</p>;

  return (
    <div className="space-y-5">
      <div className="border-b-2 border-ink pb-4">
        <div className="eyebrow flex items-center gap-3">
          <span className="h-px w-8 bg-primary" /> CMS / SETTINGS
        </div>
        <h1 className="mt-1.5 font-display text-3xl font-bold">تنظیمات محتوا</h1>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
          تنظیمات عمومی بلاگ و اطلاعات محدودیت‌های CMS. تنظیمات فروشگاه، درگاه پرداخت و سوالات
          متداول همچنان در بخش «تنظیمات سایت» پنل مدیریت است.
        </p>
      </div>

      <div className="card-tech grid gap-3 p-4 sm:grid-cols-2">
        <h2 className="font-display text-lg font-bold sm:col-span-2">تنظیمات مجله (بلاگ)</h2>
        <div>
          <Label htmlFor="cms-blog-title">عنوان مجله</Label>
          <Input id="cms-blog-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="cms-blog-author">نویسنده پیش‌فرض</Label>
          <Input id="cms-blog-author" value={author} onChange={(e) => setAuthor(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="cms-blog-desc">توضیحات مجله</Label>
          <Textarea
            id="cms-blog-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="cms-blog-per">تعداد نوشته در هر صفحه (۳ تا ۲۴)</Label>
          <Input
            id="cms-blog-per"
            type="number"
            min={3}
            max={24}
            value={perPage}
            onChange={(e) => setPerPage(e.target.value)}
          />
          <p className="mt-1 text-[11px] text-muted-foreground num">
            فعلی: {toFa(Number(perPage) || 9)}
          </p>
        </div>
        <div className="flex items-end sm:col-span-2">
          <Button className="rounded-none" disabled={saving} onClick={save}>
            {saving ? "در حال ذخیره…" : "ذخیره تنظیمات بلاگ"}
          </Button>
        </div>
      </div>

      <div className="card-tech p-4">
        <h2 className="font-display text-lg font-bold">محدودیت‌های ثابت CMS (غیرقابل تغییر)</h2>
        <ul className="mt-2 space-y-1.5 text-sm leading-7 text-muted-foreground">
          <li>
            • ساختار قالب‌ها، کامپوننت‌ها و استایل سراسری از CMS ویرایش نمی‌شود؛ فقط قالب‌های
            تأییدشده قابل انتخاب‌اند.
          </li>
          <li>
            • CSS سراسری، فونت‌ها و متغیرهای رنگی سایت در CMS وجود ندارند و قابل ویرایش نیستند.
          </li>
          <li>• HTML خام، اسکریپت، استایل دلخواه و iframe در محتوا مسدود است.</li>
          <li>
            • حداکثر حجم هر فایل رسانه ۵ مگابایت، حداکثر ابعاد ۶۰۰۰ پیکسل و فرمت‌های مجاز
            WebP/AVIF/PNG/JPG/GIF است.
          </li>
          <li>
            • صفحه‌ها و نوشته‌ها فقط از طریق خط اعتبارسنجی سرور منتشر می‌شوند؛ در صورت خطا، نسخه
            منتشرشده قبلی روی سایت می‌ماند.
          </li>
        </ul>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-ink/10 pt-3">
          <Button variant="outline" size="sm" className="rounded-none border-ink/40" asChild>
            <Link to="/admin/cms/seo">تنظیمات سئو، robots و نقشه سایت</Link>
          </Button>
          <Button variant="outline" size="sm" className="rounded-none border-ink/40" asChild>
            <Link to="/admin/settings">تنظیمات سایت (فروشگاه، پرداخت، FAQ)</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
