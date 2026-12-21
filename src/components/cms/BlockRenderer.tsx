import type { ReactNode } from "react";
import type { ResolvedBlock } from "@/lib/cms-validation";

// Safe inline markup renderer: plain text, **bold**, `code`, [label](url).
// HTML is never interpreted.
const INLINE_RE = /(\[[^\]]*\]\([^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`)/g;

function safeHref(url: string): string | null {
  const u = url.trim();
  if (u.startsWith("/") && !u.startsWith("//")) return u;
  if (u.startsWith("#")) return u;
  if (/^https:\/\//i.test(u)) return u;
  if (/^mailto:[^@\s]+@[^@\s]+$/i.test(u)) return u;
  return null;
}

export function InlineText({ text }: { text: string }) {
  const parts = String(text ?? "").split(INLINE_RE);
  const nodes: ReactNode[] = [];
  parts.forEach((part, i) => {
    if (!part) return;
    const link = part.match(/^\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (link) {
      const href = safeHref(link[2] ?? "");
      const label = link[1] ?? "";
      if (!href) {
        nodes.push(<span key={i}>{label}</span>);
      } else {
        const external = /^https:\/\//i.test(href);
        nodes.push(
          <a
            key={i}
            href={href}
            className="font-medium text-primary underline decoration-primary/40 underline-offset-4 transition hover:decoration-primary"
            {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
          >
            {label || href}
          </a>,
        );
      }
      return;
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      nodes.push(<strong key={i}>{part.slice(2, -2)}</strong>);
      return;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      nodes.push(
        <code key={i} className="bg-muted px-1.5 py-0.5 font-mono text-[0.9em]" dir="ltr">
          {part.slice(1, -1)}
        </code>,
      );
      return;
    }
    nodes.push(<span key={i}>{part}</span>);
  });
  return <>{nodes}</>;
}

/**
 * Renders CMS blocks with the Remap Bank design system.
 * Images always carry width/height (no layout shift). Below-fold images lazy-load.
 */
export function BlockRenderer({
  blocks,
  className = "",
}: {
  blocks: ResolvedBlock[];
  className?: string;
}) {
  if (!blocks?.length) return null;
  let firstImageSeen = false;
  return (
    <div className={`cms-content ${className}`}>
      {blocks.map((b, i) => {
        switch (b.type) {
          case "heading": {
            const Tag = b.level === 2 ? "h2" : b.level === 3 ? "h3" : "h4";
            const cls =
              b.level === 2
                ? "mt-10 mb-4 border-b border-ink/15 pb-2 font-display text-2xl font-bold leading-snug sm:text-3xl"
                : b.level === 3
                  ? "mt-8 mb-3 font-display text-xl font-bold leading-snug sm:text-2xl"
                  : "mt-6 mb-2 font-display text-lg font-bold leading-snug";
            return (
              <Tag key={i} className={cls}>
                <InlineText text={b.text} />
              </Tag>
            );
          }
          case "paragraph":
            return (
              <p key={i} className="my-4 text-base leading-9 text-foreground/90">
                <InlineText text={b.text} />
              </p>
            );
          case "list": {
            const Tag = b.ordered ? "ol" : "ul";
            return (
              <Tag
                key={i}
                className={`my-4 space-y-2 ps-6 text-base leading-8 text-foreground/90 ${
                  b.ordered ? "list-decimal" : "list-disc"
                } marker:text-primary`}
              >
                {b.items.map((it, j) => (
                  <li key={j}>
                    <InlineText text={it} />
                  </li>
                ))}
              </Tag>
            );
          }
          case "quote":
            return (
              <blockquote
                key={i}
                className="my-6 border-s-4 border-primary bg-card px-5 py-4 text-base leading-8 text-foreground/85"
              >
                <InlineText text={b.text} />
              </blockquote>
            );
          case "code":
            return (
              <div key={i} className="my-6 overflow-hidden border border-ink bg-ink">
                {b.language && (
                  <div
                    className="border-b border-paper/15 px-4 py-1.5 font-mono text-[10px] tracking-widest text-paper/55"
                    dir="ltr"
                  >
                    {b.language}
                  </div>
                )}
                <pre
                  className="overflow-x-auto p-4 text-left font-mono text-[13px] leading-6 text-paper"
                  dir="ltr"
                >
                  <code>{b.text}</code>
                </pre>
              </div>
            );
          case "image": {
            const priority = !firstImageSeen && i <= 1;
            firstImageSeen = true;
            const w = b.width ?? undefined;
            const h = b.height ?? undefined;
            return (
              <figure key={i} className="my-6">
                <img
                  src={b.src}
                  srcSet={b.srcSet || undefined}
                  sizes={
                    b.srcSet
                      ? "(max-width: 768px) 100vw, (max-width: 1280px) 80vw, 900px"
                      : undefined
                  }
                  alt={b.alt}
                  width={w}
                  height={h}
                  loading={priority ? "eager" : "lazy"}
                  decoding={priority ? "sync" : "async"}
                  {...(priority ? { fetchPriority: "high" as const } : {})}
                  className="block h-auto w-full max-w-full border border-ink/15 bg-card"
                />
                {b.caption && (
                  <figcaption className="mt-2 border-s-2 border-primary ps-2 text-xs leading-6 text-muted-foreground">
                    {b.caption}
                  </figcaption>
                )}
              </figure>
            );
          }
          case "table":
            return (
              <div key={i} className="my-6 overflow-x-auto border border-ink/20">
                <table className="w-full border-collapse text-sm">
                  <thead className="bg-muted/60">
                    <tr>
                      {b.headers.map((hd, j) => (
                        <th
                          key={j}
                          scope="col"
                          className="border-b border-ink/20 px-3 py-2.5 text-start font-display font-semibold"
                        >
                          <InlineText text={hd} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((row, r) => (
                      <tr key={r} className="border-b border-ink/10 last:border-b-0">
                        {row.map((cell, c) => (
                          <td key={c} className="px-3 py-2.5 align-top leading-7">
                            <InlineText text={cell} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
