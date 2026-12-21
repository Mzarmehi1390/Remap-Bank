import nodemailer from "nodemailer";
import { dbOne } from "./db";

type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  from: string;
};

async function getSmtpConfig(): Promise<SmtpConfig | null> {
  try {
    const row = await dbOne<{ value: any }>("SELECT value FROM site_settings WHERE key = 'smtp'"); // eslint-disable-line @typescript-eslint/no-explicit-any
    const v = row?.value;
    if (v && v.host && v.from) {
      return {
        host: String(v.host),
        port: Number(v.port ?? 587),
        secure: v.secure === true || v.secure === "true" || Number(v.port) === 465,
        user: String(v.user ?? ""),
        password: String(v.password ?? ""),
        from: String(v.from),
      };
    }
  } catch {
    // fall back to env
  }
  const host = process.env["SMTP_HOST"];
  const from = process.env["MAIL_FROM"];
  if (!host || !from) return null;
  const port = Number(process.env["SMTP_PORT"] ?? "587");
  return {
    host,
    port,
    secure: process.env["SMTP_SECURE"] === "true" || port === 465,
    user: process.env["SMTP_USER"] ?? "",
    password: process.env["SMTP_PASS"] ?? "",
    from,
  };
}

export async function isMailConfigured(): Promise<boolean> {
  const c = await getSmtpConfig();
  return !!c?.host && !!c?.from;
}

export async function sendMail(opts: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<void> {
  const c = await getSmtpConfig();
  if (!c) throw new Error("SMTP is not configured");
  const transport = nodemailer.createTransport({
    host: c.host,
    port: c.port,
    secure: c.secure,
    auth: c.user ? { user: c.user, pass: c.password } : undefined,
  });
  await transport.sendMail({
    from: c.from,
    to: opts.to,
    subject: opts.subject,
    text: opts.text,
    html: opts.html,
  });
}
