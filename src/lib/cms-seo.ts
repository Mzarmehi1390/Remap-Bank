// Shared <head> builder for CMS-rendered pages and posts.
import type { CmsPayload } from "./cms.server";

export type CmsOrganization = {
  name: string;
  logo: string;
  sameAs: string[];
  phone?: string;
  email?: string;
};

function abs(base: string, pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${base.replace(/\/+$/, "")}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}

function safeJson(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}

export function buildCmsHead(opts: {
  payload: CmsPayload;
  baseUrl: string;
  organization: CmsOrganization;
  preview?: boolean;
}) {
  const { payload, baseUrl, organization, preview } = opts;
  const seo = payload.seo;
  const isPost = payload.entityType === "post";
  const noindex = preview || seo.noindex;
  const robots = noindex ? "noindex, nofollow" : "index, follow";
  const canonical = seo.canonical;
  const ogImage = seo.ogImage || undefined;
  const pageUrl = canonical;

  const meta: Record<string, string>[] = [
    { title: seo.title },
    { name: "description", content: seo.description },
    { name: "robots", content: robots },
    { property: "og:title", content: seo.title },
    { property: "og:description", content: seo.description },
    { property: "og:type", content: isPost ? "article" : "website" },
    { property: "og:site_name", content: organization.name },
    { property: "og:url", content: pageUrl },
    { name: "twitter:card", content: ogImage ? "summary_large_image" : "summary" },
    { name: "twitter:title", content: seo.title },
    { name: "twitter:description", content: seo.description },
  ];
  if (ogImage) {
    meta.push({ property: "og:image", content: ogImage });
    meta.push({ name: "twitter:image", content: ogImage });
  }
  if (isPost && payload.publishedAt) {
    meta.push({ property: "article:published_time", content: payload.publishedAt });
    if (payload.category)
      meta.push({ property: "article:section", content: payload.category.name });
    for (const t of payload.tags ?? []) meta.push({ property: "article:tag", content: t.name });
  }

  const links: Record<string, string>[] = [];
  if (!preview) links.push({ rel: "canonical", href: canonical });

  // Structured data: Organization + BreadcrumbList (+ Article for posts)
  const orgLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: organization.name,
    url: baseUrl,
    logo: abs(baseUrl, organization.logo || "/favicon.svg"),
    ...(organization.sameAs?.length ? { sameAs: organization.sameAs } : {}),
    ...(organization.phone ? { telephone: organization.phone } : {}),
    ...(organization.email ? { email: organization.email } : {}),
  };

  const crumbs = isPost
    ? [
        { name: "خانه", item: abs(baseUrl, "/") },
        { name: "مجله", item: abs(baseUrl, "/blog") },
        { name: payload.title, item: pageUrl },
      ]
    : [
        { name: "خانه", item: abs(baseUrl, "/") },
        { name: payload.title, item: pageUrl },
      ];
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: c.item,
    })),
  };

  const articleLd = isPost
    ? {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: payload.title,
        description: seo.description,
        ...(ogImage ? { image: [ogImage] } : {}),
        datePublished: payload.publishedAt,
        dateModified: payload.publishedAt,
        author: { "@type": "Person", name: payload.author || organization.name },
        publisher: {
          "@type": "Organization",
          name: organization.name,
          ...(organization.logo
            ? { logo: { "@type": "ImageObject", url: abs(baseUrl, organization.logo) } }
            : {}),
        },
        mainEntityOfPage: { "@type": "WebPage", "@id": pageUrl },
        ...(payload.category ? { articleSection: payload.category.name } : {}),
        ...(payload.tags?.length ? { keywords: payload.tags.map((t) => t.name).join(", ") } : {}),
      }
    : {
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: payload.title,
        description: seo.description,
        url: pageUrl,
        isPartOf: { "@type": "WebSite", name: organization.name, url: baseUrl },
      };

  const scripts = [
    { type: "application/ld+json", children: safeJson(orgLd) },
    { type: "application/ld+json", children: safeJson(breadcrumbLd) },
    { type: "application/ld+json", children: safeJson(articleLd) },
  ];

  return { meta, links, scripts };
}

export function breadcrumbItems(payload: CmsPayload): { name: string; href?: string }[] {
  if (payload.entityType === "post") {
    return [{ name: "خانه", href: "/" }, { name: "مجله", href: "/blog" }, { name: payload.title }];
  }
  return [{ name: "خانه", href: "/" }, { name: payload.title }];
}
