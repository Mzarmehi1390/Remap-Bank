import { createServerFn } from "@tanstack/react-start";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { dbOne, dbQuery } from "./db";
import {
  clearSessionCookie,
  clearThrottle,
  clientIp,
  createSession,
  hashSessionToken,
  isThrottled,
  recordThrottle,
  sessionTokenFromRequestHeaders,
  setSessionCookie,
  userFromRequest,
} from "./custom-auth.server";
import { requireCustomAuth } from "./custom-auth.middleware";
import { mobileSchema } from "./validation";

const LOGIN_MAX = 8;
const LOGIN_WINDOW_MIN = 15;

// Compared against when the email is unknown so a missing account takes the same
// time as a wrong password (no user enumeration by timing).
let dummyPasswordHash: string | null = null;
function timingHash(): string {
  dummyPasswordHash ??= bcrypt.hashSync("remap-bank-timing-dummy", 10);
  return dummyPasswordHash;
}

export const customSignUp = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({
        email: z.string().email(),
        password: z.string().min(8).max(72),
        fullName: z.string().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const ip = await clientIp();
    const throttleKeys = ip ? [`signup:${ip}`] : [];
    if (await isThrottled(throttleKeys, 5, 60)) {
      throw new Error("تعداد ثبت‌نام‌ها از این اتصال زیاد است. کمی بعد تلاش کنید.");
    }
    await recordThrottle(throttleKeys, 60);

    const email = data.email.trim().toLowerCase();
    const existing = await dbOne("SELECT id FROM users WHERE email = $1", [email]);
    if (existing) throw new Error("این ایمیل قبلاً ثبت شده است");
    const hash = await bcrypt.hash(data.password, 10);
    const row = await dbOne<{ id: string }>(
      "INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id",
      [email, hash, data.fullName ?? null],
    );
    if (!row) throw new Error("ثبت‌نام ناموفق بود");
    await dbQuery(
      "INSERT INTO profiles (id, email, full_name, is_active) VALUES ($1, $2, $3, true) ON CONFLICT (id) DO NOTHING",
      [row.id, email, data.fullName ?? null],
    );
    await dbQuery(
      "INSERT INTO user_roles (user_id, role) VALUES ($1, 'user') ON CONFLICT DO NOTHING",
      [row.id],
    );
    const admins = await dbQuery("SELECT 1 FROM user_roles WHERE role = 'admin' LIMIT 1");
    if (admins.length === 0) {
      await dbQuery(
        "INSERT INTO user_roles (user_id, role) VALUES ($1, 'admin') ON CONFLICT DO NOTHING",
        [row.id],
      );
    }
    const token = await createSession(row.id);
    await setSessionCookie(token);
    return { ok: true, userId: row.id };
  });

export const customSignIn = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z.object({ email: z.string().email(), password: z.string().min(1) }).parse(d),
  )
  .handler(async ({ data }) => {
    const email = data.email.trim().toLowerCase();
    const ip = await clientIp();
    const keys = [`login:${email}`, ...(ip ? [`login-ip:${ip}`] : [])];
    if (await isThrottled(keys, LOGIN_MAX, LOGIN_WINDOW_MIN)) {
      throw new Error("تعداد تلاش‌های ناموفق زیاد است. ۱۵ دقیقه دیگر دوباره تلاش کنید.");
    }
    const row = await dbOne<{ id: string; password_hash: string; is_active: boolean }>(
      "SELECT id, password_hash, is_active FROM users WHERE email = $1",
      [email],
    );
    const ok = await bcrypt.compare(data.password, row?.password_hash ?? timingHash());
    if (!row || !ok || !row.is_active) {
      await recordThrottle(keys, LOGIN_WINDOW_MIN);
      if (row && !row.is_active) throw new Error("حساب کاربری غیرفعال است");
      throw new Error("ایمیل یا رمز عبور اشتباه است");
    }
    // A successful sign-in resets the email and IP failure counters so shared
    // IPs are not locked out after other users' failed attempts.
    await clearThrottle(keys);
    const token = await createSession(row.id);
    await setSessionCookie(token);
    return { ok: true, userId: row.id };
  });

export const customSignOut = createServerFn({ method: "POST" }).handler(async () => {
  const { getRequest } = await import("@tanstack/react-start/server");
  const token = sessionTokenFromRequestHeaders(getRequest().headers.get("cookie") ?? "");
  if (token)
    await dbQuery("DELETE FROM sessions WHERE token = $1 OR token = $2", [
      hashSessionToken(token),
      token,
    ]);
  await clearSessionCookie();
  return { ok: true };
});

export const customMe = createServerFn({ method: "GET" }).handler(async () => {
  const u = await userFromRequest();
  if (!u) return { user: null, roles: [] as string[] };
  const roles = await dbQuery<{ role: string }>("SELECT role FROM user_roles WHERE user_id = $1", [
    u.id,
  ]);
  return {
    user: { id: u.id, email: u.email, is_active: u.is_active },
    roles: roles.map((r) => r.role),
  };
});

export const customRequestPasswordReset = createServerFn({ method: "POST" })
  .validator((d: unknown) => z.object({ email: z.string().trim().email().max(255) }).parse(d))
  .handler(async ({ data }) => {
    const { isMailConfigured, sendMail } = await import("./mail.server");
    const mailConfigured = await isMailConfigured();
    const email = data.email.trim().toLowerCase();
    const ip = await clientIp();
    const keys = [`reset:${email}`, ...(ip ? [`reset-ip:${ip}`] : [])];
    if (await isThrottled(keys, 3, 60)) return { ok: true as const, mailConfigured };
    await recordThrottle(keys, 60);
    if (!mailConfigured) return { ok: true as const, mailConfigured };

    const user = await dbOne<{ id: string; is_active: boolean }>(
      "SELECT id, is_active FROM users WHERE email = $1",
      [email],
    );
    // Always answer the same way so the endpoint does not reveal which emails exist.
    if (!user || !user.is_active) return { ok: true as const, mailConfigured };

    const token = randomBytes(32).toString("hex");
    const expires = new Date(Date.now() + 60 * 60_000);
    await dbQuery(
      "UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL",
      [user.id],
    );
    await dbQuery(
      "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1,$2,$3)",
      [user.id, hashSessionToken(token), expires.toISOString()],
    );
    const { requestOrigin } = await import("./origin.server");
    const link = `${await requestOrigin()}/reset-password?token=${token}`;
    try {
      await sendMail({
        to: email,
        subject: "بازیابی رمز عبور — بانک ریمپ",
        text: `برای تعیین رمز جدید، لینک زیر را باز کنید (اعتبار ۶۰ دقیقه):\n${link}\nاگر شما این درخواست را نداده‌اید، این ایمیل را نادیده بگیرید.`,
        html: `<div dir="rtl" style="font-family:Tahoma,sans-serif;line-height:1.9"><p>سلام،</p><p>برای تعیین رمز جدید حساب بانک ریمپ روی لینک زیر بزنید. این لینک ۶۰ دقیقه معتبر است.</p><p><a href="${link}">تعیین رمز جدید</a></p><p>اگر شما این درخواست را نداده‌اید، این ایمیل را نادیده بگیرید.</p></div>`,
      });
    } catch (e) {
      console.error("[mail] password reset email failed", e);
    }
    return { ok: true as const, mailConfigured };
  });

export const customResetPassword = createServerFn({ method: "POST" })
  .validator((d: unknown) =>
    z
      .object({
        token: z.string().min(32).max(200),
        newPassword: z.string().min(8).max(72),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const row = await dbOne<{ id: string; user_id: string; is_active: boolean }>(
      `SELECT t.id, t.user_id, u.is_active
       FROM password_reset_tokens t JOIN users u ON u.id = t.user_id
       WHERE t.token_hash = $1 AND t.used_at IS NULL AND t.expires_at > now()`,
      [hashSessionToken(data.token)],
    );
    if (!row || !row.is_active) throw new Error("لینک بازیابی نامعتبر یا منقضی شده است");
    const hash = await bcrypt.hash(data.newPassword, 10);
    await dbQuery("UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2", [
      hash,
      row.user_id,
    ]);
    await dbQuery("UPDATE password_reset_tokens SET used_at = now() WHERE id = $1", [row.id]);
    // Force a fresh sign-in on every device after a password reset.
    await dbQuery("DELETE FROM sessions WHERE user_id = $1", [row.user_id]);
    return { ok: true };
  });

export const customGetProfile = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    return dbOne<{
      id: string;
      email: string | null;
      full_name: string | null;
      mobile: string | null;
      is_active: boolean;
    }>("SELECT id, email, full_name, mobile, is_active FROM profiles WHERE id = $1", [
      context.userId,
    ]);
  });

export const customUpdateProfile = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z
      .object({
        fullName: z.string().trim().min(2).max(100),
        mobile: z.preprocess(
          (v) => (typeof v === "string" ? v.trim() : v),
          z.union([z.literal(""), mobileSchema]).transform((v) => v || null).nullable(),
        ),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await dbQuery(
      "UPDATE profiles SET full_name = $1, mobile = $2, updated_at = now() WHERE id = $3",
      [data.fullName, data.mobile, context.userId],
    );
    await dbQuery(
      "UPDATE users SET full_name = $1, mobile = $2, updated_at = now() WHERE id = $3",
      [data.fullName, data.mobile, context.userId],
    );
    return { ok: true };
  });

export const customChangePassword = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .validator((d: unknown) =>
    z
      .object({ currentPassword: z.string().min(1), newPassword: z.string().min(8).max(72) })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const row = await dbOne<{ password_hash: string }>(
      "SELECT password_hash FROM users WHERE id = $1",
      [context.userId],
    );
    if (!row) throw new Error("کاربر یافت نشد");
    const ok = await bcrypt.compare(data.currentPassword, row.password_hash);
    if (!ok) throw new Error("رمز فعلی اشتباه است");
    const hash = await bcrypt.hash(data.newPassword, 10);
    await dbQuery("UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2", [
      hash,
      context.userId,
    ]);
    // keep the current session, drop other sessions
    const { getRequest } = await import("@tanstack/react-start/server");
    const token = sessionTokenFromRequestHeaders(getRequest().headers.get("cookie") ?? "");
    const current = token ? [hashSessionToken(token), token] : [];
    await dbQuery("DELETE FROM sessions WHERE user_id = $1 AND NOT (token = ANY($2::text[]))", [
      context.userId,
      current,
    ]);
    return { ok: true };
  });
