import { describe, expect, test } from "bun:test";
import {
  checkoutSchema,
  contactSchema,
  couponSchema,
  mobileSchema,
  normalizeDigits,
  productSchema,
  signInSchema,
  signUpSchema,
} from "./validation";

const ID1 = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";

describe("normalizeDigits", () => {
  test("converts Persian digits to Latin", () => {
    expect(normalizeDigits("۰۹۱۲۱۲۳۴۵۶۷")).toBe("09121234567");
  });
  test("converts Arabic-Indic digits to Latin", () => {
    expect(normalizeDigits("٠٩١٢")).toBe("0912");
  });
});

describe("mobileSchema", () => {
  test("accepts Persian digits and normalizes them", () => {
    expect(mobileSchema.parse("۰۹۱۲۱۲۳۴۵۶۷")).toBe("09121234567");
  });
  test("rejects invalid numbers", () => {
    expect(mobileSchema.safeParse("0912").success).toBe(false);
    expect(mobileSchema.safeParse("07121234567").success).toBe(false);
  });
});

describe("signUpSchema", () => {
  const base = { fullName: "علی رضایی", email: "ali@example.com", password: "12345678" };
  test("accepts a valid signup", () => {
    expect(signUpSchema.parse(base).email).toBe("ali@example.com");
  });
  test("rejects short passwords", () => {
    expect(signUpSchema.safeParse({ ...base, password: "1234567" }).success).toBe(false);
  });
  test("rejects short names and bad emails", () => {
    expect(signUpSchema.safeParse({ ...base, fullName: "ع" }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...base, email: "not-an-email" }).success).toBe(false);
  });
});

describe("signInSchema", () => {
  test("requires a password", () => {
    expect(signInSchema.safeParse({ email: "a@b.com", password: "" }).success).toBe(false);
    expect(signInSchema.safeParse({ email: "a@b.com", password: "x" }).success).toBe(true);
  });
});

describe("checkoutSchema", () => {
  test("accepts an empty optional email", () => {
    const r = checkoutSchema.parse({
      customerName: "رضا احمدی",
      customerMobile: "09121234567",
      customerEmail: "",
    });
    expect(r.customerMobile).toBe("09121234567");
  });
  test("rejects an invalid mobile", () => {
    expect(
      checkoutSchema.safeParse({ customerName: "رضا احمدی", customerMobile: "123" }).success,
    ).toBe(false);
  });
});

describe("contactSchema", () => {
  test("requires a message of at least 10 characters", () => {
    expect(contactSchema.safeParse({ name: "رضا", message: "کوتاه" }).success).toBe(false);
    expect(
      contactSchema.safeParse({ name: "رضا", message: "این یک پیام تست معتبر است" }).success,
    ).toBe(true);
  });
});

describe("couponSchema", () => {
  test("uppercases the code and coerces the value", () => {
    const r = couponSchema.parse({ code: " off10 ", type: "percent", value: "10" });
    expect(r.code).toBe("OFF10");
    expect(r.value).toBe(10);
  });
  test("rejects zero values and unknown types", () => {
    expect(couponSchema.safeParse({ code: "A", type: "percent", value: 0 }).success).toBe(false);
    expect(couponSchema.safeParse({ code: "ABC", type: "other", value: 5 }).success).toBe(false);
  });
});

describe("productSchema", () => {
  const valid = {
    title: "فایل ریمپ تست",
    slug: "test-remap-file",
    category_id: ID1,
    brand_id: ID2,
    group_slugs: ["peugeot"],
    price: "380000",
    status: "published",
    is_featured: false,
    download_limit: "5",
    download_days: "30",
  };
  test("coerces numeric strings", () => {
    const r = productSchema.parse(valid);
    expect(r.price).toBe(380000);
    expect(r.download_days).toBe(30);
  });
  test("rejects invalid slugs and statuses", () => {
    expect(productSchema.safeParse({ ...valid, slug: "Bad Slug!" }).success).toBe(false);
    expect(productSchema.safeParse({ ...valid, status: "active" }).success).toBe(false);
  });
  test("requires valid category and brand ids", () => {
    expect(productSchema.safeParse({ ...valid, category_id: "abc" }).success).toBe(false);
  });
});
