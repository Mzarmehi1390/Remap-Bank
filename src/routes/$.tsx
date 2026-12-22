import { createFileRoute, notFound } from "@tanstack/react-router";
import { CmsContentView } from "@/components/cms/CmsContentView";
import { buildCmsHead } from "@/lib/cms-seo";
import { cmsGetPage, cmsGetSiteSeo } from "@/lib/cms.functions";

// Catch-all dynamic page route: resolves a published CMS slug ("/<slug>")
// with the existing design system. Unknown slugs fall through to 404.
export const Route = createFileRoute("/$")({
  loader: async ({ params }) => {
    const raw = (params as { _splat?: string })._splat ?? "";
    let slug = raw;
    try {
      slug = decodeURIComponent(raw);
    } catch {
      /* keep raw */
    }
    slug = slug.replace(/^\/+|\/+$/g, "");
    if (!slug || slug.includes("/")) throw notFound();
    const [payload, site] = await Promise.all([cmsGetPage({ data: { slug } }), cmsGetSiteSeo()]);
    if (!payload) throw notFound();
    return { payload, site };
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return {
        meta: [{ title: "صفحه پیدا نشد | بانک ریمپ" }, { name: "robots", content: "noindex" }],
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
  component: CmsPageRoute,
});

function CmsPageRoute() {
  const { payload, site } = Route.useLoaderData();
  return <CmsContentView payload={payload} organization={site.organization} />;
}
