import nodemailer from "nodemailer";

export function isMailConfigured(): boolean {
  return !!process.env["SMTP_HOST"] && !!process.env["MAIL_FROM"];
}

export async function sendMail(opts: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<void> {
  const host = process.env["SMTP_HOST"];
  const from = process.env["MAIL_FROM"];
  if (!host || !from) throw new Error("SMTP is not configured");
  const port = Number(process.env["SMTP_PORT"] ?? "587");
  const secure = process.env["SMTP_SECURE"] === "true" || port === 465;
  const user = process.env["SMTP_USER"];
  const transport = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user ? { user, pass: process.env["SMTP_PASS"] ?? "" } : undefined,
  });
  await transport.sendMail({
    from,
    to: opts.to,
    subject: opts.subject,
    text: opts.text,
    html: opts.html,
  });
}
