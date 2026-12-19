/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { getRequest, setResponseHeaders } from "@tanstack/react-start/server";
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

function setSessionCookie(token: string) {
  const maxAge = SESSION_DAYS * 86400;
  setResponseHeaders({
    "Set-Cookie": `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`,
  } as any);
}

function clearSessionCookie() {
  setResponseHeaders({ "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; Max-Age=0` } as any);
}

async function userFromRequest(): Promise<{
  id: string;
  email: string;
  is_active: boolean;
} | null> {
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
    setSessionCookie(token);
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
    setSessionCookie(token);
    return { ok: true, userId: row.id };
  });

export const customSignOut = createServerFn({ method: "POST" }).handler(async () => {
  const req = getRequest();
  const cookie = req.headers.get("cookie") ?? "";
  const m = cookie.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`));
  if (m) {
    await dbQuery("DELETE FROM sessions WHERE token = $1", [m[1]]);
  }
  clearSessionCookie();
  return { ok: true };
});

export const customMe = createServerFn({ method: "GET" }).handler(async () => {
  const u = await userFromRequest();
  if (!u) return { user: null };
  const roles = await dbQuery<{ role: string }>("SELECT role FROM user_roles WHERE user_id = $1", [
    u.id,
  ]);
  return { user: u, roles: roles.map((r) => r.role) };
});
