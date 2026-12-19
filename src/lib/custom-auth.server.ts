/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn, createMiddleware } from "@tanstack/react-start";

import { z } from "zod";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { dbOne, dbQuery } from "./db";

const SESSION_COOKIE = "remap_session";
const SESSION_DAYS = 30;

async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await dbQuery("INSERT INTO sessions (user_id, token, expires_at) VALUES ($1, $2, $3)", [
    userId,
    token,
    expires.toISOString(),
  ]);
  return token;
}

async function setSessionCookie(token: string) {
  const { setResponseHeaders } = await import("@tanstack/react-start/server");
  const maxAge = SESSION_DAYS * 86400;
  setResponseHeaders({
    "Set-Cookie": `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`,
  } as any);
}

async function clearSessionCookie() {
  const { setResponseHeaders } = await import("@tanstack/react-start/server");
  setResponseHeaders({ "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; Max-Age=0` } as any);
}

export async function userFromRequest(): Promise<{
  id: string;
  email: string;
  is_active: boolean;
} | null> {
  const { getRequest } = await import("@tanstack/react-start/server");
  const req = getRequest();
  const cookie = req.headers.get("cookie") ?? "";
  const m = cookie.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`));
  if (!m) return null;
  const token = m[1];
  const row = await dbOne<{
    user_id: string;
    expires_at: string;
    is_active: boolean;
    email: string;
  }>(
    `SELECT s.user_id, s.expires_at, u.is_active, u.email
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = $1`,
    [token],
  );
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  if (!row.is_active) return null;
  return { id: row.user_id, email: row.email, is_active: row.is_active };
}

export const requireCustomAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const u = await userFromRequest();
  if (!u) throw new Error("Unauthorized");
  const roles = await dbQuery<{ role: string }>("SELECT role FROM user_roles WHERE user_id = $1", [
    u.id,
  ]);
  const isAdmin = roles.some((r) => r.role === "admin");
  return next({ context: { userId: u.id, isAdmin } });
});

export const customSignUp = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        email: z.string().email(),
        password: z.string().min(6),
        fullName: z.string().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const existing = await dbOne("SELECT id FROM users WHERE email = $1", [data.email]);
    if (existing) throw new Error("این ایمیل قبلاً ثبت شده است");
    const hash = await bcrypt.hash(data.password, 10);
    const row = await dbOne<{ id: string }>(
      "INSERT INTO users (email, password_hash, full_name) VALUES ($1, $2, $3) RETURNING id",
      [data.email, hash, data.fullName ?? null],
    );
    if (!row) throw new Error("ثبت‌نام ناموفق بود");
    await dbQuery(
      "INSERT INTO profiles (id, email, full_name, is_active) VALUES ($1, $2, $3, true) ON CONFLICT (id) DO NOTHING",
      [row.id, data.email, data.fullName ?? null],
    );
    // ensure user role
    await dbQuery(
      "INSERT INTO user_roles (user_id, role) VALUES ($1, 'user') ON CONFLICT DO NOTHING",
      [row.id],
    );
    // first user becomes admin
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
  .inputValidator((d: unknown) =>
    z.object({ email: z.string().email(), password: z.string().min(1) }).parse(d),
  )
  .handler(async ({ data }) => {
    const row = await dbOne<{ id: string; password_hash: string; is_active: boolean }>(
      "SELECT id, password_hash, is_active FROM users WHERE email = $1",
      [data.email],
    );
    if (!row) throw new Error("ایمیل یا رمز عبور اشتباه است");
    if (!row.is_active) throw new Error("حساب کاربری غیرفعال است");
    const ok = await bcrypt.compare(data.password, row.password_hash);
    if (!ok) throw new Error("ایمیل یا رمز عبور اشتباه است");
    const token = await createSession(row.id);
    await setSessionCookie(token);
    return { ok: true, userId: row.id };
  });

export const customSignOut = createServerFn({ method: "POST" }).handler(async () => {
  const { getRequest } = await import("@tanstack/react-start/server");
  const req = getRequest();
  const cookie = req.headers.get("cookie") ?? "";
  const m = cookie.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`));
  if (m) {
    await dbQuery("DELETE FROM sessions WHERE token = $1", [m[1]]);
  }
  await clearSessionCookie();
  return { ok: true };
});

export const customMe = createServerFn({ method: "GET" }).handler(async () => {
  const u = await userFromRequest();
  if (!u) return { user: null, roles: [] as string[] };
  const roles = await dbQuery<{ role: string }>("SELECT role FROM user_roles WHERE user_id = $1", [
    u.id,
  ]);
  return { user: u, roles: roles.map((r) => r.role) };
});

export const customGetProfile = createServerFn({ method: "GET" })
  .middleware([requireCustomAuth])
  .handler(async ({ context }) => {
    const row = await dbOne<{
      id: string;
      email: string | null;
      full_name: string | null;
      mobile: string | null;
      is_active: boolean;
    }>("SELECT id, email, full_name, mobile, is_active FROM profiles WHERE id = $1", [
      context.userId,
    ]);
    return row;
  });

export const customUpdateProfile = createServerFn({ method: "POST" })
  .middleware([requireCustomAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        fullName: z.string().max(100).optional(),
        mobile: z.string().max(20).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await dbQuery(
      "UPDATE profiles SET full_name = COALESCE($1, full_name), mobile = COALESCE($2, mobile), updated_at = now() WHERE id = $3",
      [data.fullName ?? null, data.mobile ?? null, context.userId],
    );
    return { ok: true };
  });
