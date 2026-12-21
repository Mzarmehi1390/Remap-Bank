import * as React from "react";
import { Hydrate } from "@tanstack/react-start";
import { idle } from "@tanstack/react-start/hydration";
import { Link } from "@tanstack/react-router";
import { CalendarDays, ChevronLeft, Tag, User } from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { BlockRenderer } from "./BlockRenderer";
import { breadcrumbItems, type CmsOrganization } from "@/lib/cms-seo";
import type { CmsPayload } from "@/lib/cms.server";
import { formatDate, toFa } from "@/lib/format";

const TEMPLATE_WRAP: Record<string, string> = {
  default: "mx-auto w-full max-w-3xl",
  wide: "mx-auto w-full max-w-6xl",
  landing: "mx-auto w-full max-w-4xl",
};

export function CmsBreadcrumbs({
  payload,
  internal = true,
}: {
  payload: CmsPayload;
  internal?: boolean;
}) {
  const items = breadcrumbItems(payload);
  return (
    <Breadcrumb>
      <BreadcrumbList className="text-xs">
        {items.map((it, i) => {
          const last = i === items.length - 1;
          return (
            <React.Fragment key={`${it.name}-${i}`}>
              {i > 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem>
                {last ? (
                  <BreadcrumbPage className="max-w-[16rem] truncate font-medium text-ink">
                    {it.name}
                  </BreadcrumbPage>
                ) : internal && it.href ? (
                  <BreadcrumbLink asChild className="text-muted-foreground hover:text-primary">
                    <Link to={it.href}>{it.name}</Link>
                  </BreadcrumbLink>
                ) : (
                  <span className="text-muted-foreground">{it.name}</span>
                )}
              </BreadcrumbItem>
            </React.Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

export function CmsContentView({
  payload,
  organization,
  preview = false,
  previewNote,
}: {
  payload: CmsPayload;
  organization: CmsOrganization;
  preview?: boolean;
  previewNote?: string | null;
}) {
  const isPost = payload.entityType === "post";
  const wrap = TEMPLATE_WRAP[payload.template] ?? TEMPLATE_WRAP["default"]!;
  const dateText = payload.publishedAt ? formatDate(payload.publishedAt, false) : "";
  return (
    <article
      className={
        preview
          ? "mx-auto w-full max-w-5xl px-4 py-8"
          : payload.template === "landing"
            ? "container-x py-10 sm:py-12"
            : "container-x py-8 sm:py-10"
      }
      data-cms-template={payload.template}
      data-cms-entity={payload.entityType}
    >
      <div className={preview ? "" : wrap}>
        {preview && (
          <div className="mb-6 border-2 border-dashed border-warning bg-warning/10 px-4 py-3 text-sm leading-6 text-ink">
            <span className="font-bold">پیش‌نمایش پیش‌نویس — </span>
            این نسخه برای عموم نمایش داده نمی‌شود و در نقشه سایت و موتورهای جستجو ایندکس نمی‌شود.
            {previewNote ? (
              <span className="block text-xs text-muted-foreground">{previewNote}</span>
            ) : null}
          </div>
        )}
        <div className="mb-4">
          <CmsBreadcrumbs payload={payload} internal={!preview} />
        </div>

        <header className="border-b-2 border-ink pb-6">
          <div className="eyebrow flex flex-wrap items-center gap-3">
            <span className="h-px w-8 bg-primary" />
            <span className="text-ink">{isPost ? "JOURNAL" : "PAGE"}</span>
            <span>/</span>
            <span dir="ltr">{payload.slug}</span>
          </div>
          <h1 className="mt-3 break-words font-display text-3xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-4xl lg:text-5xl">
            {payload.title}
          </h1>
          {payload.excerpt && (
            <p className="mt-4 max-w-3xl text-base leading-8 text-muted-foreground sm:text-lg">
              {payload.excerpt}
            </p>
          )}
          {isPost && (
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-ink/10 pt-4 text-xs text-muted-foreground">
              {payload.author && (
                <span className="flex items-center gap-1.5">
                  <User className="size-3.5 text-primary" />
                  {payload.author}
                </span>
              )}
              {dateText && (
                <time className="flex items-center gap-1.5" dateTime={payload.publishedAt}>
                  <CalendarDays className="size-3.5 text-primary" />
                  <span className="num">{dateText}</span>
                </time>
              )}
              {payload.category && (
                <Link
                  to="/blog"
                  search={{ category: payload.category.slug }}
                  className="flex items-center gap-1.5 transition hover:text-primary"
                >
                  <Tag className="size-3.5 text-primary" />
                  {payload.category.name}
                </Link>
              )}
            </div>
          )}
        </header>

        {isPost && payload.featured && (
          <figure className="mt-7">
            <img
              src={payload.featured.src}
              srcSet={payload.featured.srcSet || undefined}
              sizes={payload.featured.srcSet ? "(max-width: 768px) 100vw, 900px" : undefined}
              alt={payload.featured.alt}
              width={payload.featured.width ?? undefined}
              height={payload.featured.height ?? undefined}
              loading="eager"
              decoding="sync"
              fetchPriority="high"
              className="block h-auto w-full border border-ink/15 bg-card"
            />
          </figure>
        )}

        <Hydrate when={idle()}>
          <BlockRenderer blocks={payload.blocks} className="mt-6" />
        </Hydrate>

        {isPost && (payload.tags?.length ?? 0) > 0 && (
          <footer className="mt-10 flex flex-wrap items-center gap-2 border-t border-ink pt-5">
            <span className="eyebrow me-1">Tags / برچسب‌ها</span>
            {(payload.tags ?? []).map((t) => (
              <Link
                key={t.slug}
                to="/blog"
                search={{ tag: t.slug }}
                className="border border-ink/30 bg-card px-2.5 py-1 text-xs transition hover:border-primary hover:text-primary"
              >
                {t.name}
              </Link>
            ))}
          </footer>
        )}

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t-2 border-ink pt-5 text-sm">
          <div className="text-xs text-muted-foreground">
            {organization.name ? `منتشرشده در ${organization.name}` : ""}
            {isPost && payload.publishedAt ? (
              <span className="num">
                {" "}
                — {toFa(new Date(payload.publishedAt).toLocaleDateString("fa-IR"))}
              </span>
            ) : null}
          </div>
          {isPost ? (
            <Link
              to="/blog"
              search={{}}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              بازگشت به مجله <ChevronLeft className="size-4" />
            </Link>
          ) : null}
        </footer>
      </div>
    </article>
  );
}
