import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const ROOT = path.resolve(process.env["STORAGE_DIR"] || path.join(process.cwd(), "storage"));

function resolveInside(rel: string) {
  const full = path.resolve(ROOT, rel);
  if (full !== ROOT && !full.startsWith(ROOT + path.sep)) {
    throw new Error("Invalid storage path");
  }
  return full;
}

export async function ensureDir(sub: string) {
  const dir = path.join(ROOT, sub);
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

export async function saveFile(sub: string, data: Buffer, filename: string) {
  const dir = await ensureDir(sub);
  const rawExt = path.extname(filename).toLowerCase();
  const ext = /^\.[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : "";
  const name = `${randomUUID()}${ext}`;
  const full = path.join(dir, name);
  await fs.writeFile(full, data);
  return `${sub}/${name}`.replace(/\\/g, "/");
}

export async function readFile(rel: string): Promise<Buffer> {
  return fs.readFile(resolveInside(rel));
}

export async function deleteFile(rel: string) {
  try {
    await fs.unlink(resolveInside(rel));
  } catch {
    /* ignore */
  }
}

export function storageUrl(rel: string) {
  return `/api/files/${rel}`;
}
