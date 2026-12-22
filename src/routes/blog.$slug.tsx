import { createFileRoute, notFound } from "@tanstack/react-router";
import { CmsContentView } from "@/components/cms/CmsContentView";
import { buildCmsHead } from "@/lib/cms-seo";
import { cmsGetPost, cmsGetSiteSeo } from "@/lib/cms.functions";

export const Route = createFileRoute("/blog/$slug")({
  loader: async ({ params }) => {
    const [payload, site] = await Promise.all([
      cmsGetPost({ data: { slug: params.slug } }),
      cmsGetSiteSeo(),
    ]);
    if (!payload) throw notFound();
    return { payload, site };
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return {
        meta: [{ title: "نوشته پیدا نشد | بانک ریمپ" }, { name: "robots", content: "noindex" }],
      };
    }
    return buildCmsHead({
      payload: loaderData.payload,
      baseUrl: loaderData.site.baseUrl,
      organization: loaderData.site.organization,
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
      <h1 className="mt-2 font-display text-2xl font-bold">نوشته پیدا نشد</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        ممکن است این نوشته حذف شده یا هنوز منتشر نشده باشد.
      </p>
    </div>
  ),
  component: BlogPostPage,
});

function BlogPostPage() {
  const { payload, site } = Route.useLoaderData();
  return <CmsContentView payload={payload} organization={site.organization} />;
}
