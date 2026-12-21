/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomBytes } from "node:crypto";
import { dbOne, dbQuery } from "./db";

export const SESSION_COOKIE = "remap_session";
const SESSION_DAYS = 30;

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await dbQuery("INSERT INTO sessions (user_id, token, expires_at) VALUES ($1, $2, $3)", [
    userId,
    token,
    expires.toISOString(),
  ]);
  return token;
}

export async function setSessionCookie(token: string) {
  const { setResponseHeaders } = await import("@tanstack/react-start/server");
  const maxAge = SESSION_DAYS * 86400;
  setResponseHeaders({
    "Set-Cookie": `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`,
  } as any);
}

export async function clearSessionCookie() {
  const { setResponseHeaders } = await import("@tanstack/react-start/server");
  setResponseHeaders({ "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; Max-Age=0` } as any);
}

export function sessionTokenFromRequestHeaders(cookie: string): string | null {
  const m = cookie.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`));
  return m ? (m[1] ?? null) : null;
}

export async function userFromRequest(): Promise<{
  id: string;
  email: string;
  is_active: boolean;
} | null> {
  const { getRequest } = await import("@tanstack/react-start/server");
  const req = getRequest();
  const token = sessionTokenFromRequestHeaders(req.headers.get("cookie") ?? "");
  if (!token) return null;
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

export async function isAdminUser(userId: string): Promise<boolean> {
  const roles = await dbQuery<{ role: string }>("SELECT role FROM user_roles WHERE user_id = $1", [
    userId,
  ]);
  return roles.some((r) => r.role === "admin");
}

export async function getUserRoles(userId: string): Promise<string[]> {
  const rows = await dbQuery<{ role: string }>("SELECT role FROM user_roles WHERE user_id = $1", [
    userId,
  ]);
  return rows.map((r) => r.role);
}

export function cmsRoleFromRoles(roles: string[]): "admin" | "editor" | "author" | null {
  if (roles.includes("admin")) return "admin";
  if (roles.includes("editor")) return "editor";
  if (roles.includes("author")) return "author";
  return null;
}

export async function clientIp(): Promise<string | null> {
  const { getRequest } = await import("@tanstack/react-start/server");
  const h = getRequest().headers;
  const fwd = h.get("x-forwarded-for");
  return fwd?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

// Simple DB-backed throttle used by login, signup and password reset.
export async function isThrottled(
  keys: string[],
  max: number,
  windowMinutes: number,
): Promise<boolean> {
  if (!keys.length) return false;
  const rows = await dbQuery<{ key: string; attempts: number }>(
    `SELECT key, attempts FROM auth_throttle
     WHERE key = ANY($1::text[]) AND window_start > now() - make_interval(mins => $2::int)`,
    [keys, windowMinutes],
  );
  return rows.some((r) => Number(r.attempts) >= max);
}

export async function recordThrottle(keys: string[], windowMinutes: number): Promise<void> {
  for (const key of keys) {
    await dbQuery(
      `INSERT INTO auth_throttle (key, attempts, window_start) VALUES ($1, 1, now())
       ON CONFLICT (key) DO UPDATE SET
         attempts = CASE WHEN auth_throttle.window_start < now() - make_interval(mins => $2::int)
           THEN 1 ELSE auth_throttle.attempts + 1 END,
         window_start = CASE WHEN auth_throttle.window_start < now() - make_interval(mins => $2::int)
           THEN now() ELSE auth_throttle.window_start END`,
      [key, windowMinutes],
    );
  }
}

export async function clearThrottle(keys: string[]): Promise<void> {
  if (!keys.length) return;
  await dbQuery("DELETE FROM auth_throttle WHERE key = ANY($1::text[])", [keys]);
}
