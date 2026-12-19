import { z } from "zod";

export const mobileRegex = /^09\d{9}$/;

export const normalizeDigits = (s: string) =>
  s
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

export const emailSchema = z.string().trim().email("ایمیل معتبر نیست").max(255);
export const passwordSchema = z.string().min(8, "رمز عبور حداقل ۸ کاراکتر باشد").max(72);
export const mobileSchema = z
  .string()
  .trim()
  .transform(normalizeDigits)
  .refine((v) => mobileRegex.test(v), "شماره موبایل باید با 09 شروع شود و ۱۱ رقم باشد");
export const nameSchema = z.string().trim().min(2, "نام حداقل ۲ کاراکتر باشد").max(100);

export const signUpSchema = z.object({
  fullName: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});
export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "رمز عبور را وارد کنید"),
});

export const checkoutSchema = z.object({
  customerName: nameSchema,
  customerMobile: mobileSchema,
  customerEmail: emailSchema.optional().or(z.literal("")),
  note: z.string().trim().max(500).optional(),
  couponCode: z.string().trim().max(40).optional(),
});

export const contactSchema = z.object({
  name: nameSchema,
  email: emailSchema.optional().or(z.literal("")),
  mobile: z.union([mobileSchema, z.literal("")]).optional(),
  subject: z.string().trim().max(150).optional(),
  message: z.string().trim().min(10, "پیام حداقل ۱۰ کاراکتر باشد").max(2000),
});

export const productSchema = z.object({
  title: z.string().trim().min(3).max(200),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9\u0600-\u06FF-]+$/, "اسلاگ فقط حروف کوچک، عدد و خط تیره"),
  description: z.string().trim().max(5000).optional().or(z.literal("")),
  category_id: z.string().uuid("دسته‌بندی را انتخاب کنید"),
  brand_id: z.string().uuid("برند را انتخاب کنید"),
  model: z.string().trim().max(120).optional().or(z.literal("")),
  vehicle: z.string().trim().max(120).optional().or(z.literal("")),
  group_slugs: z.array(z.string()).default([]),
  price: z.coerce.number().int().min(0),
  compare_at_price: z.coerce.number().int().min(0).optional().nullable(),
  stock: z.coerce.number().int().min(0).optional().nullable(),
  status: z.enum(["draft", "published", "archived"]),
  is_featured: z.boolean().default(false),
  download_limit: z.coerce.number().int().min(1).max(100),
  download_days: z.coerce.number().int().min(1).max(3650),
});

export const couponSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .transform((s) => s.toUpperCase()),
  type: z.enum(["percent", "fixed"]),
  value: z.coerce.number().int().min(1),
  min_total: z.coerce.number().int().min(0).default(0),
  max_uses: z.coerce.number().int().min(1).optional().nullable(),
  starts_at: z.string().optional().nullable(),
  expires_at: z.string().optional().nullable(),
  is_active: z.boolean().default(true),
});
