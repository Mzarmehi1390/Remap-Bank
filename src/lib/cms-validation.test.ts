import { describe, expect, test } from "bun:test";
import {
  isValidSlug,
  slugify,
  validateCmsContent,
  validateResolvedPayload,
  type CmsDraftInput,
  type ValidationContext,
} from "./cms-validation";

const media = {
  m1: {
    id: "m1",
    title: "تصویر تست",
    alt: "برد ایسیو",
    format: "webp",
    mime: "image/webp",
    width: 1200,
    height: 800,
    size: 120_000,
    variants: [{ width: 480, path: "media/a.webp" }],
  },
  noalt: {
    id: "noalt",
    title: "بدون متن",
    alt: "",
    format: "png",
    mime: "image/png",
    width: 1200,
    height: 800,
    size: 120_000,
    variants: [],
  },
};

const ctx: ValidationContext = {
  media,
  existing: [{ type: "page", id: "other", title: "صفحه دیگر", slug: "other-page", live: true }],
  linkOk: (url) => url === "/" || url === "/shop" || url === "/about" || url === "/other-page",
  baseUrl: "https://remapbank.test",
};

function validPage(overrides: Partial<CmsDraftInput> = {}): CmsDraftInput {
  return {
    type: "page",
    title: "راهنمای کامل انتخاب فایل ایسیو خودرو",
    slug: "ecu-guide",
    blocks: [
      { type: "heading", level: 2, text: "مقدمه" },
      {
        type: "paragraph",
        text: "این یک متن نمونه درباره فایل ایسیو است که به [فروشگاه](/shop) پیوند دارد و طول کافی برای توضیحات متا دارد.",
      },
      { type: "heading", level: 3, text: "جزئیات" },
      { type: "image", mediaId: "m1", alt: "" },
    ],
    seo_title: "راهنمای کامل انتخاب فایل ایسیو خودرو | بانک ریمپ",
    seo_description:
      "در این راهنما یاد می‌گیرید چگونه فایل ریمپ، داموس یا دامپ مناسب ایسیو خودروی خود را انتخاب کنید و از خرید مطمئن شوید.",
    canonical_url: "",
    ...overrides,
  };
}

describe("cms validation pipeline", () => {
  test("valid page passes without errors", () => {
    const r = validateCmsContent(validPage(), ctx);
    expect(r.errors).toEqual([]);
  });

  test("missing title is blocked", () => {
    const r = validateCmsContent(validPage({ title: "" }), ctx);
    expect(r.errors.some((e) => e.includes("عنوان"))).toBe(true);
  });

  test("duplicate slug is blocked", () => {
    const r = validateCmsContent(validPage({ slug: "other-page" }), ctx);
    expect(r.errors.some((e) => e.includes("اسلاگ"))).toBe(true);
  });

  test("reserved slug and invalid slug are blocked", () => {
    expect(
      validateCmsContent(validPage({ slug: "admin" }), ctx).errors.some((e) => e.includes("رزرو")),
    ).toBe(true);
    expect(
      validateCmsContent(validPage({ slug: "Bad Slug!" }), ctx).errors.some((e) =>
        e.includes("نامعتبر"),
      ),
    ).toBe(true);
    expect(isValidSlug("ok-slug")).toBe(true);
    expect(slugify("سلام دنیا!")).toBe("سلام-دنیا");
  });

  test("missing image alt is blocked", () => {
    const r = validateCmsContent(
      validPage({ blocks: [{ type: "image", mediaId: "noalt", alt: "" }] }),
      ctx,
    );
    expect(r.errors.some((e) => e.includes("alt"))).toBe(true);
  });

  test("broken internal link is blocked", () => {
    const r = validateCmsContent(
      validPage({
        blocks: [{ type: "paragraph", text: "متن با [لینک شکسته](/no-such-page) در محتوا." }],
      }),
      ctx,
    );
    expect(r.errors.some((e) => e.includes("لینک داخلی نامعتبر"))).toBe(true);
  });

  test("heading hierarchy (single H1, no skipped levels) is enforced", () => {
    const r = validateCmsContent(
      validPage({
        blocks: [
          { type: "heading", level: 1 as unknown as 2, text: "عنوان دوم" },
          { type: "heading", level: 4, text: "پرش سطح" },
        ],
      }),
      ctx,
    );
    expect(r.errors.some((e) => e.includes("H1"))).toBe(true);
    expect(r.errors.some((e) => e.includes("ترتیب سرفصل"))).toBe(true);
  });

  test("raw HTML, scripts and iframes are blocked", () => {
    const r = validateCmsContent(
      validPage({
        blocks: [
          { type: "paragraph", text: '<div onclick="x()">متن</div>' },
          { type: "paragraph", text: "<script>alert(1)</script>" },
          { type: "paragraph", text: '<iframe src="https://example.com"></iframe>' },
          { type: "paragraph", text: '<span style="color:#f00">رنگ</span>' },
        ],
      }),
      ctx,
    );
    expect(r.errors.some((e) => e.includes("HTML خام"))).toBe(true);
    expect(r.errors.some((e) => e.includes("اسکریپت"))).toBe(true);
    expect(r.errors.some((e) => e.includes("iframe"))).toBe(true);
    expect(r.errors.some((e) => e.includes("استایل"))).toBe(true);
  });

  test("SEO length checks are blocked", () => {
    const r = validateCmsContent(validPage({ seo_title: "کوتاه", seo_description: "کوتاه" }), ctx);
    expect(r.errors.some((e) => e.includes("عنوان سئو"))).toBe(true);
    expect(r.errors.some((e) => e.includes("توضیحات متا"))).toBe(true);
  });

  test("duplicate title is blocked", () => {
    const r = validateCmsContent(validPage({ title: "صفحه دیگر" }), ctx);
    expect(r.errors.some((e) => e.includes("تکراری"))).toBe(true);
  });

  test("broken canonical format is blocked", () => {
    const r = validateCmsContent(validPage({ canonical_url: "not-a-url" }), ctx);
    expect(r.errors.some((e) => e.includes("کنونیکال"))).toBe(true);
  });

  test("post requires excerpt", () => {
    const r = validateCmsContent(validPage({ type: "post", excerpt: "" }), ctx);
    expect(r.errors.some((e) => e.includes("خلاصه"))).toBe(true);
  });

  test("resolved payload check catches images without dimensions", () => {
    const errors = validateResolvedPayload({
      title: "x",
      seo: { title: "x", description: "y", canonical: "https://a/b" },
      blocks: [
        {
          type: "image",
          mediaId: "m",
          src: "/api/files/media/a.webp",
          width: null,
          height: null,
          alt: "a",
        },
      ],
    });
    expect(errors.some((e) => e.includes("ابعاد"))).toBe(true);
  });
});
