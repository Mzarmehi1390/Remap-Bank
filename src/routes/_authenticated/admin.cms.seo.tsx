import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  apiCmsGetSeoSettings,
  apiCmsRegenerateSitemap,
  apiCmsSaveSeoSettings,
} from "@/lib/cms-api";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/cms/seo")({
  component: AdminCmsSeo,
});

const sel = "h-9 w-full rounded-none border border-ink/40 bg-background px-2 text-sm";
const lines = (s: string) =>
  s
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);

function AdminCmsSeo() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["cms-seo"], queryFn: apiCmsGetSeoSettings });
  const [index, setIndex] = useState(true);
  const [disallowText, setDisallowText] = useState("");
  const [orgName, setOrgName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [sameAsText, setSameAsText] = useState("");
  const [titleSuffix, setTitleSuffix] = useState("");
  const [ogImageId, setOgImageId] = useState("");
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);

  useEffect(() => {
    if (!q.data) return;
    setIndex(q.data.robots.index !== false);
    setDisallowText((q.data.robots.disallow ?? []).join("\n"));
    setOrgName(q.data.organization.name ?? "");
    setLogoUrl(q.data.organization.logoUrl ?? "");
    setSameAsText((q.data.organization.sameAs ?? []).join("\n"));
    setTitleSuffix(q.data.defaults.titleSuffix ?? "");
    setOgImageId(q.data.defaults.ogImageId ?? "");
    setGeneratedAt(q.data.sitemap.generatedAt);
  }, [q.data]);

  async function save() {
    if (!q.data) return;
    setSaving(true);
    try {
      await apiCmsSaveSeoSettings({
        robots: { index, disallow: lines(disallowText) },
        organization: {
          name: orgName.trim() || "بانک ریمپ",
          logoUrl: logoUrl.trim(),
          sameAs: lines(sameAsText),
        },
        defaults: { titleSuffix: titleSuffix.trim() || "بانک ریمپ", ogImageId: ogImageId || null },
        blog: q.data.blog,
      });
      toast.success("تنظیمات سئو ذخیره شد");
      void qc.invalidateQueries({ queryKey: ["cms-seo"] });
      void qc.invalidateQueries({ queryKey: ["site-seo"] });
    } catch (e) {
      toast.error((e as Error).message || "ذخیره ناموفق بود");
    } finally {
      setSaving(false);
    }
  }

  async function regenerate() {
    setRegenerating(true);
    try {
      const r = await apiCmsRegenerateSitemap();
      setGeneratedAt(r.generatedAt);
      toast.success("نقشه سایت بازسازی شد");
      void qc.invalidateQueries({ queryKey: ["cms-seo"] });
    } catch (e) {
      toast.error((e as Error).message || "بازسازی ناموفق بود");
    } finally {
      setRegenerating(false);
    }
  }

  if (q.isLoading || !q.data) return <Skeleton className="h-96 rounded-none" />;
  if (q.isError) return <p className="text-destructive">بارگذاری تنظیمات سئو ناموفق بود.</p>;

  const imageMedia = q.data.media.filter(
    (m) => /\.(png|jpe?g|webp|avif|gif)$/i.test(m.filename) || m.width,
  );

  return (
    <div className="space-y-5">
      <div className="border-b-2 border-ink pb-4">
        <div className="eyebrow flex items-center gap-3">
          <span className="h-px w-8 bg-primary" /> CMS / SEO
        </div>
        <h1 className="mt-1.5 font-display text-3xl font-bold">سئو</h1>
        <p className="mt-2 max-w-3xl text-sm leading-7 text-muted-foreground">
          نقشه سایت از محصولات منتشرشده و صفحه‌ها/نوشته‌های منتشرشده CMS ساخته می‌شود و در هر انتشار
          خودکار بازسازی می‌شود. برای هر صفحه و نوشته، عنوان سئو، توضیحات متا، کنونیکال، تصویر Open
          Graph، Twitter Card و داده ساختاریافته (Organization، BreadcrumbList و Article) تولید
          می‌شود.
        </p>
      </div>

      <div className="card-tech grid gap-3 p-4 sm:grid-cols-2">
        <h2 className="font-display text-lg font-bold sm:col-span-2">robots.txt و ایندکس</h2>
        <label className="flex items-start justify-between gap-4 border border-ink/15 bg-background p-3 text-sm sm:col-span-2">
          <span>
            اجازه ایندکس کل سایت
            <span className="block text-xs leading-6 text-muted-foreground">
              با خاموش کردن این گزینه، robots.txt کل سایت را از موتورهای جستجو می‌بندد (Disallow:
              /). بخش‌های /admin، /account، /cart، /checkout و /preview همیشه بسته هستند.
            </span>
          </span>
          <Switch checked={index} onCheckedChange={setIndex} aria-label="اجازه ایندکس کل سایت" />
        </label>
        <div className="sm:col-span-2">
          <Label htmlFor="seo-disallow">مسیرهای اضافه برای Disallow (هر خط یک مسیر با /)</Label>
          <Textarea
            id="seo-disallow"
            dir="ltr"
            rows={3}
            value={disallowText}
            onChange={(e) => setDisallowText(e.target.value)}
            placeholder="/private&#10;/draft-"
          />
        </div>
        <div className="sm:col-span-2 flex flex-wrap items-center gap-2 border-t border-ink/10 pt-3 text-sm">
          <Button variant="outline" size="sm" className="rounded-none border-ink/40" asChild>
            <a href="/robots.txt" target="_blank" rel="noreferrer">
              مشاهده robots.txt
            </a>
          </Button>
          <Button variant="outline" size="sm" className="rounded-none border-ink/40" asChild>
            <a href="/sitemap.xml" target="_blank" rel="noreferrer">
              مشاهده sitemap.xml
            </a>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="rounded-none border-ink/40"
            disabled={regenerating}
            onClick={regenerate}
          >
            {regenerating ? "در حال بازسازی…" : "بازسازی نقشه سایت"}
          </Button>
          <span className="font-mono text-[11px] text-muted-foreground" dir="ltr">
            {generatedAt ? `LAST GENERATED: ${formatDate(generatedAt)}` : "NOT GENERATED YET"}
          </span>
        </div>
      </div>

      <div className="card-tech grid gap-3 p-4 sm:grid-cols-2">
        <h2 className="font-display text-lg font-bold sm:col-span-2">
          داده ساختاریافته Organization و پیش‌فرض‌ها
        </h2>
        <div>
          <Label htmlFor="seo-org">نام سازمان</Label>
          <Input id="seo-org" value={orgName} onChange={(e) => setOrgName(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="seo-logo">آدرس لوگو (https یا /)</Label>
          <Input
            id="seo-logo"
            dir="ltr"
            value={logoUrl}
            onChange={(e) => setLogoUrl(e.target.value)}
            placeholder="/favicon.svg"
          />
        </div>
        <div>
          <Label htmlFor="seo-sameas">شبکه‌های اجتماعی (هر خط یک نشانی https)</Label>
          <Textarea
            id="seo-sameas"
            dir="ltr"
            rows={3}
            value={sameAsText}
            onChange={(e) => setSameAsText(e.target.value)}
            placeholder="https://t.me/remapbank_ir"
          />
        </div>
        <div className="space-y-3">
          <div>
            <Label htmlFor="seo-suffix">پسوند عنوان سئو</Label>
            <Input
              id="seo-suffix"
              value={titleSuffix}
              onChange={(e) => setTitleSuffix(e.target.value)}
              placeholder="بانک ریمپ"
            />
          </div>
          <div>
            <Label htmlFor="seo-og">تصویر پیش‌فرض Open Graph</Label>
            <select
              id="seo-og"
              className={sel}
              value={ogImageId}
              onChange={(e) => setOgImageId(e.target.value)}
            >
              <option value="">— بدون تصویر پیش‌فرض —</option>
              {imageMedia.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title || m.filename}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="sm:col-span-2">
          <Button className="rounded-none" disabled={saving} onClick={save}>
            {saving ? "در حال ذخیره…" : "ذخیره تنظیمات سئو"}
          </Button>
        </div>
      </div>

      <div className="ink-panel p-5 text-sm leading-7 text-paper/80">
        <div className="eyebrow text-paper/55">SEO / PERFORMANCE GUARANTEES</div>
        <ul className="mt-3 space-y-1.5">
          <li>
            • انتشار بدون عبور از بررسی عنوان، توضیحات متا، اسلاگ، کنونیکال، alt تصویر، پیوندهای
            داخلی و ترتیب سرفصل‌ها مسدود است.
          </li>
          <li>
            • تصاویر همیشه با عرض و ارتفاع واقعی و بارگذاری تنبل (lazy) برای بخش‌های پایین صفحه رندر
            می‌شوند؛ جهش چیدمان نداریم.
          </li>
          <li>
            • صفحه‌های noindex از نقشه سایت حذف می‌شوند و متای robots آن‌ها noindex, nofollow است.
          </li>
          <li>• محتوای دارای HTML خام، اسکریپت، استایل دلخواه یا iframe قابل انتشار نیست.</li>
        </ul>
      </div>
    </div>
  );
}
