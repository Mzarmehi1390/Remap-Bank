// Shared CMS types and pure validation rules. Used by the admin editor and by
// the server-side publish pipeline. No server imports here.

export const APPROVED_TEMPLATES = ["default", "wide", "landing"] as const;
export type CmsTemplate = (typeof APPROVED_TEMPLATES)[number];

export const TEMPLATE_LABELS: Record<CmsTemplate, string> = {
  default: "پیش‌فرض (ستون خوانا)",
  wide: "پهن (عرض کامل)",
  landing: "لندینگ (متن بلند)",
};

export const RESERVED_SLUGS = [
  "admin",
  "api",
  "auth",
  "account",
  "shop",
  "product",
  "cart",
  "checkout",
  "payment",
  "blog",
  "preview",
  "about",
  "faq",
  "contact",
  "terms",
  "reset-password",
  "sitemap.xml",
  "robots.txt",
  "cms",
  "media",
];

export type CmsBlock =
  | { type: "paragraph"; text: string }
  | { type: "heading"; level: 2 | 3 | 4; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "quote"; text: string }
  | { type: "code"; language?: string; text: string }
  | { type: "image"; mediaId: string; alt?: string; caption?: string }
  | { type: "table"; headers: string[]; rows: string[][] };

export type ResolvedImage = {
  mediaId: string;
  src: string;
  srcSet?: string;
  width: number | null;
  height: number | null;
  alt: string;
  caption?: string;
  format: string;
};

export type ResolvedBlock =
  | Exclude<CmsBlock, { type: "image" }>
  | {
      type: "image";
      mediaId: string;
      src: string;
      srcSet?: string;
      width: number | null;
      height: number | null;
      alt: string;
      caption?: string;
      format?: string;
    };

export type CmsSeoFields = {
  seo_title?: string | null;
  seo_description?: string | null;
  canonical_url?: string | null;
  og_image_id?: string | null;
  noindex?: boolean;
};

export type CmsDraftInput = CmsSeoFields & {
  type: "page" | "post";
  id?: string | null;
  title: string;
  slug: string;
  excerpt?: string | null;
  template?: string;
  blocks: CmsBlock[];
  category_id?: string | null;
  featured_media_id?: string | null;
  tags?: string[];
  author_name?: string | null;
};

export type CmsMediaLite = {
  id: string;
  title: string | null;
  alt: string;
  format: string;
  mime: string;
  width: number | null;
  height: number | null;
  size: number;
  variants?: { width: number; path: string }[];
};

export type CmsExistingRef = {
  type: "page" | "post";
  id: string;
  title: string;
  slug: string;
  live: boolean;
};

export type ValidationContext = {
  media: Record<string, CmsMediaLite>;
  existing: CmsExistingRef[];
  /** Validate an internal path (e.g. "/about" or "/product/xyz"). */
  linkOk: (url: string) => boolean;
  baseUrl: string;
  /** Current published slug of this item, when it already has a live row. */
  liveSlug?: string | null;
};

export type ValidationResult = { errors: string[]; warnings: string[] };

const MAX_MEDIA_BYTES = 5 * 1024 * 1024;
const MAX_BLOCKS = 200;
const MAX_TOTAL_TEXT = 40000;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "gif", "webp", "avif"]);
const MODERN_FORMATS = new Set(["webp", "avif"]);

export const SLUG_RE = /^[a-z0-9\u0600-\u06FF-]+$/;

export function isValidSlug(slug: string): boolean {
  return slug.length >= 2 && slug.length <= 120 && SLUG_RE.test(slug);
}

export function slugify(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9\u0600-\u06FF-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Inline markup supported in text: **bold**, `code`, [label](url). No HTML. */
const LINK_RE = /\[([^\]]*)\]\(([^)\s]+)\)/g;

export function extractLinks(text: string): { label: string; url: string }[] {
  const out: { label: string; url: string }[] = [];
  let m: RegExpExecArray | null;
  LINK_RE.lastIndex = 0;
  while ((m = LINK_RE.exec(text))) out.push({ label: m[1] ?? "", url: m[2] ?? "" });
  return out;
}

/** Remove internal [label](url) markup and return plain text. */
export function stripInline(text: string): string {
  return text
    .replace(LINK_RE, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1");
}

const HTML_RE = /<\/?[a-zA-Z!/][^>]*>/;
const SCRIPT_RE = /<\s*script\b|javascript\s*:|on[a-z]+\s*=/i;
const IFRAME_RE = /<\s*(iframe|object|embed)\b/i;
const STYLE_RE = /\bstyle\s*=\s*["']|\bcolor\s*:\s*#|\bfont-family\s*:/i;

export function hasRawHtml(text: string): boolean {
  return HTML_RE.test(text);
}

export function isSafeUrl(url: string): boolean {
  const u = url.trim();
  if (!u || /\s/.test(u)) return false;
  if (u.startsWith("/") && !u.startsWith("//")) return true;
  if (u.startsWith("#")) return true;
  if (/^https:\/\//i.test(u)) return true;
  if (/^mailto:[^@\s]+@[^@\s]+$/i.test(u)) return true;
  return false;
}

function normalizeInternal(url: string): string | null {
  if (!url.startsWith("/") || url.startsWith("//")) return null;
  const clean = url.split("#")[0]!.split("?")[0]!;
  if (!clean || clean === "/") return "/";
  return clean.replace(/\/+$/, "") || "/";
}

function blockTexts(b: CmsBlock): string[] {
  switch (b.type) {
    case "paragraph":
    case "quote":
    case "heading":
      return [b.text ?? ""];
    case "code":
      return [b.text ?? ""];
    case "list":
      return b.items ?? [];
    case "image":
      return [b.alt ?? "", b.caption ?? ""];
    case "table":
      return [...(b.headers ?? []), ...(b.rows ?? []).flat()];
    default:
      return [];
  }
}

function allTextCandidates(input: CmsDraftInput): string[] {
  const out: string[] = [
    input.title ?? "",
    input.excerpt ?? "",
    input.seo_title ?? "",
    input.seo_description ?? "",
    input.canonical_url ?? "",
  ];
  for (const b of input.blocks ?? []) out.push(...blockTexts(b));
  return out.filter((t) => typeof t === "string");
}

export function validateCmsContent(input: CmsDraftInput, ctx: ValidationContext): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (m: string) => {
    if (!errors.includes(m)) errors.push(m);
  };
  const warn = (m: string) => {
    if (!warnings.includes(m)) warnings.push(m);
  };

  const isPost = input.type === "post";
  const label = isPost ? "نوشته" : "صفحه";
  const blocks = Array.isArray(input.blocks) ? input.blocks : [];

  // ---------- SEO ----------
  const title = (input.title ?? "").trim();
  if (title.length < 3) err(`عنوان ${label} خالی است یا کوتاه است (حداقل ۳ کاراکتر).`);

  const seoTitle =
    (input.seo_title ?? "").trim() ||
    (title ? `${title} | ${ctx.baseUrl ? "بانک ریمپ" : "بانک ریمپ"}` : "");
  if (seoTitle.length < 30)
    err(`عنوان سئو کوتاه است (${seoTitle.length} کاراکتر). طول مجاز: ۳۰ تا ۷۰ کاراکتر.`);
  if (seoTitle.length > 70)
    err(`عنوان سئو بلند است (${seoTitle.length} کاراکتر). طول مجاز: ۳۰ تا ۷۰ کاراکتر.`);

  const firstText = blocks
    .filter((b): b is Extract<CmsBlock, { type: "paragraph" }> => b.type === "paragraph")
    .map((b) => stripInline(b.text ?? ""))
    .join(" ");
  const seoDesc =
    (input.seo_description ?? "").trim() || (input.excerpt ?? "").trim() || firstText.slice(0, 160);
  if (seoDesc.length < 70)
    err(`توضیحات متا کوتاه است (${seoDesc.length} کاراکتر). طول مجاز: ۷۰ تا ۱۶۰ کاراکتر.`);
  if (seoDesc.length > 160)
    err(`توضیحات متا بلند است (${seoDesc.length} کاراکتر). طول مجاز: ۷۰ تا ۱۶۰ کاراکتر.`);

  const slug = (input.slug ?? "").trim();
  if (!slug) err("اسلاگ (آدرس) خالی است.");
  else if (!isValidSlug(slug))
    err(
      "اسلاگ نامعتبر است. فقط حروف کوچک انگلیسی، عدد، حروف فارسی و خط تیره مجاز است (۲ تا ۱۲۰ کاراکتر).",
    );
  else if (RESERVED_SLUGS.includes(slug)) err(`اسلاگ «${slug}» رزرو شده است و قابل استفاده نیست.`);

  if (slug) {
    const dup = ctx.existing.find(
      (e) =>
        e.slug.toLowerCase() === slug.toLowerCase() &&
        e.id !== (input.id ?? "") &&
        (e.type === input.type || e.live),
    );
    if (dup)
      err(
        `اسلاگ «${slug}» قبلاً برای ${dup.type === "post" ? "نوشته" : "صفحه"} «${dup.title}» استفاده شده است.`,
      );
  }

  if (title) {
    const dupTitle = ctx.existing.find(
      (e) =>
        e.title.trim() === title && e.id !== (input.id ?? "") && (e.type === input.type || e.live),
    );
    if (dupTitle) err(`عنوان «${title}» تکراری است و قبلاً استفاده شده است.`);
  }

  const canonical = (input.canonical_url ?? "").trim();
  if (canonical && !/^https?:\/\/[^\s]+$/i.test(canonical)) {
    err("آدرس کنونیکال (canonical) باید یک نشانی کامل با https:// باشد.");
  }

  // ---------- Content integrity ----------
  for (const t of allTextCandidates(input)) {
    if (SCRIPT_RE.test(t)) err("کد اسکریپت یا رویداد جاوااسکریپت در محتوا مجاز نیست.");
    if (IFRAME_RE.test(t))
      err("iframe، object و embed در محتوا مجاز نیستند (هیچ دامنه‌ای در فهرست مجاز نیست).");
    if (STYLE_RE.test(t))
      err("تعیین رنگ یا استایل دلخواه در محتوا مجاز نیست؛ ظاهر فقط از سیستم طراحی سایت می‌آید.");
    if (hasRawHtml(t)) err("HTML خام در محتوا مجاز نیست. از ویرایشگر بلوکی استفاده کنید.");
  }

  // ---------- Performance / content sanity ----------
  if (blocks.length === 0) err("محتوای صفحه خالی است. حداقل یک بلوک اضافه کنید.");
  if (blocks.length > MAX_BLOCKS)
    err(`تعداد بلوک‌ها بیش از حد مجاز است (${blocks.length} از ${MAX_BLOCKS}).`);
  const totalText = blocks
    .flatMap((b) => blockTexts(b))
    .join(" ")
    .replace(/\s+/g, " ").length;
  if (totalText > MAX_TOTAL_TEXT)
    err(`حجم متن محتوا بیش از حد مجاز است (${totalText} کاراکتر؛ سقف ${MAX_TOTAL_TEXT}).`);

  // ---------- Heading hierarchy (page title is the only H1) ----------
  let prevLevel = 1;
  let h2Count = 0;
  for (const b of blocks) {
    if (b.type !== "heading") continue;
    const lvl = Number(b.level);
    if (lvl === 1) {
      err("فقط یک H1 مجاز است و آن هم عنوان صفحه است. در محتوا از H2، H3 و H4 استفاده کنید.");
      continue;
    }
    if (![2, 3, 4].includes(lvl)) {
      err("سطح سرفصل نامعتبر است. سطوح مجاز: H2، H3، H4.");
      continue;
    }
    if (lvl > prevLevel + 1)
      err(`ترتیب سرفصل‌ها نامعتبر است: پرش از H${prevLevel} به H${lvl} مجاز نیست.`);
    prevLevel = lvl;
    if (lvl === 2) h2Count++;
  }
  if (blocks.length > 0 && h2Count === 0) warn("هیچ سرفصل H2 در محتوا وجود ندارد.");

  // ---------- Images, alt text, media rules ----------
  let imageCount = 0;
  for (const b of blocks) {
    if (b.type !== "image") continue;
    imageCount++;
    const media = ctx.media[b.mediaId];
    if (!media) {
      err("یکی از تصاویر به فایل رسانه‌ای حذف‌شده اشاره می‌کند.");
      continue;
    }
    const alt = (b.alt ?? "").trim() || (media.alt ?? "").trim();
    if (!alt) err(`متن جایگزین (alt) برای تصویر «${media.title || media.id}» وارد نشده است.`);
    if (!ALLOWED_FORMATS.has(media.format))
      err(`فرمت تصویر «${media.format || "نامشخص"}» مجاز نیست.`);
    if (media.size > MAX_MEDIA_BYTES)
      err(`حجم تصویر «${media.title || media.id}» بیش از ۵ مگابایت است.`);
    if (!media.width || !media.height) err(`ابعاد تصویر «${media.title || media.id}» مشخص نیست.`);
    if (media.width && media.width > 6000)
      err(`عرض تصویر «${media.title || media.id}» بیش از ۶۰۰۰ پیکسل است.`);
    if (!MODERN_FORMATS.has(media.format))
      warn(`فرمت تصویر «${media.title || media.id}» بهینه نیست؛ WebP یا AVIF ترجیح داده می‌شود.`);
    if (!media.variants || media.variants.length === 0)
      warn(`تصویر «${media.title || media.id}» نسخه واکنش‌گرا (srcset) ندارد.`);
    if (media.format === "gif")
      warn(`تصویر متحرک «${media.title || media.id}» می‌تواند سرعت صفحه را کم کند.`);
  }
  if (isPost && !input.featured_media_id) warn("تصویر شاخص برای نوشته انتخاب نشده است.");
  if (input.featured_media_id && !ctx.media[input.featured_media_id])
    err("تصویر شاخص انتخاب‌شده وجود ندارد.");
  if (input.og_image_id && !ctx.media[input.og_image_id])
    err("تصویر Open Graph انتخاب‌شده وجود ندارد.");

  // ---------- Links + accessibility ----------
  for (const b of blocks) {
    const texts =
      b.type === "paragraph" || b.type === "quote"
        ? [b.text]
        : b.type === "list"
          ? b.items
          : b.type === "heading"
            ? [b.text]
            : [];
    for (const t of texts) {
      if (typeof t !== "string") continue;
      // bare URL check
      const bare = t.match(/\b(?:https?:\/\/|javascript:)[^\s)\]]+/gi) ?? [];
      for (const raw of bare) {
        if (/^javascript:/i.test(raw)) err("لینک جاوااسکریپت در محتوا مجاز نیست.");
        else if (!/^https:\/\//i.test(raw)) err(`لینک خارجی باید با https باشد: ${raw}`);
      }
      for (const { label: linkLabel, url } of extractLinks(t)) {
        if (!linkLabel.trim())
          err("متن لینک خالی است؛ برای خوانایی و دسترس‌پذیری متن لینک وارد کنید.");
        if (!isSafeUrl(url)) {
          err(`آدرس لینک مجاز نیست: ${url}`);
          continue;
        }
        const internal = normalizeInternal(url);
        if (internal && !ctx.linkOk(internal)) {
          if (internal === (input.type === "post" ? `/blog/${slug}` : `/${slug}`)) continue;
          err(`لینک داخلی نامعتبر است (صفحه پیدا نشد): ${url}`);
        }
      }
    }
    if (b.type === "list" && b.items.some((i) => !i.trim())) warn("یکی از آیتم‌های لیست خالی است.");
    if (b.type === "table") {
      if (!b.headers?.length || b.rows?.some((r) => r.length !== b.headers.length)) {
        err("ساختار جدول نامعتبر است؛ تعداد ستون‌های هر ردیف باید با سرستون‌ها برابر باشد.");
      }
      if (b.headers?.some((h) => !h.trim())) warn("یکی از سرستون‌های جدول خالی است.");
    }
  }

  // ---------- Post specifics ----------
  if (isPost) {
    const excerpt = (input.excerpt ?? "").trim();
    if (excerpt.length < 20) err("خلاصه نوشته خالی است یا کوتاه است (حداقل ۲۰ کاراکتر).");
    if (excerpt.length > 400) err("خلاصه نوشته بیش از ۴۰۰ کاراکتر است.");
    if (!input.category_id) warn("دسته‌بندی برای نوشته انتخاب نشده است.");
  }

  return { errors, warnings };
}

/** Structural check of the resolved live payload (runs after media resolution). */
export function validateResolvedPayload(payload: {
  title: string;
  blocks: ResolvedBlock[];
  seo: { title: string; description: string; canonical: string };
}): string[] {
  const errors: string[] = [];
  if (!payload.title) errors.push("عنوان در نسخه منتشرشده خالی است.");
  if (!payload.seo.canonical) errors.push("کنونیکال در نسخه منتشرشده خالی است.");
  if (!payload.seo.title || !payload.seo.description)
    errors.push("فیلدهای سئو در نسخه منتشرشده کامل نیستند.");
  if (!Array.isArray(payload.blocks)) errors.push("بلوک‌های محتوا نامعتبر است.");
  for (const b of payload.blocks ?? []) {
    if (b.type === "image") {
      if (!b.src || !b.alt) errors.push("تصویر بدون منبع یا متن جایگزین در نسخه منتشرشده.");
      if (!b.width || !b.height) errors.push("تصویر بدون ابعاد در نسخه منتشرشده (خطر جهش چیدمان).");
    }
  }
  return errors;
}
