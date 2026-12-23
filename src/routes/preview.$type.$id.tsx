import { createFileRoute, notFound } from "@tanstack/react-router";
import { CmsContentView } from "@/components/cms/CmsContentView";
import { buildCmsHead } from "@/lib/cms-seo";
import { cmsGetPreview, cmsGetSiteSeo } from "@/lib/cms.functions";

// Draft / scheduled / published preview. CMS users only: authors can preview their
// own drafts, editors and admins can preview every item. Always noindex, never
// loaded from cms_live unless already live.
export const Route = createFileRoute("/preview/$type/$id")({
  loader: async ({ params }) => {
    const type = params.type === "post" ? "post" : params.type === "page" ? "page" : null;
    if (!type || !/^[0-9a-f-]{36}$/i.test(params.id)) throw notFound();
    const [preview, site] = await Promise.all([
      cmsGetPreview({ data: { type, id: params.id } }).catch(() => null),
      cmsGetSiteSeo(),
    ]);
    if (!preview) throw notFound();
    return { preview, site };
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return {
        meta: [
          { title: "پیش‌نمایش | بانک ریمپ" },
          { name: "robots", content: "noindex, nofollow" },
        ],
      };
    }
    return buildCmsHead({
      payload: loaderData.preview.payload,
      baseUrl: loaderData.site.baseUrl,
      organization: loaderData.site.organization,
      preview: true,
    });
  },
  errorComponent: () => (
    <div role="alert" className="container-x py-20 text-center text-destructive">
      بارگذاری این بخش ناموفق بود. دوباره تلاش کنید.
    </div>
  ),
  notFoundComponent: () => (
    <div className="container-x py-24 text-center">
      <p className="eyebrow text-primary">404 / NOT FOUND</p>
      <h1 className="mt-2 font-display text-2xl font-bold">پیش‌نمایش در دسترس نیست</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        فقط مدیران می‌توانند پیش‌نویس‌ها را ببینند. اگر وارد نشده‌اید، ابتدا وارد حساب مدیر شوید.
      </p>
    </div>
  ),
  component: PreviewRoute,
});

function PreviewRoute() {
  const { preview, site } = Route.useLoaderData();
  const p = preview.payload;
  return (
    <CmsContentView
      payload={p}
      organization={site.organization}
      preview
      previewNote={
        preview.isLive
          ? "این مورد نسخه منتشرشده هم دارد؛ نسخه منتشرشده تا انتشار مجدد تغییر نمی‌کند."
          : "این مورد هنوز منتشر نشده است."
      }
    />
  );
}
