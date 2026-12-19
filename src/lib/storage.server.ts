import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const ROOT = process.env["STORAGE_DIR"] || path.join(process.cwd(), "storage");

export async function ensureDir(sub: string) {
  const dir = path.join(ROOT, sub);
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

export async function saveFile(sub: string, data: Buffer, filename: string) {
  const dir = await ensureDir(sub);
  const ext = path.extname(filename);
  const name = `${randomUUID()}${ext}`;
  const full = path.join(dir, name);
  await fs.writeFile(full, data);
  return `${sub}/${name}`.replace(/\\/g, "/");
}

export async function readFile(rel: string): Promise<Buffer> {
  return fs.readFile(path.join(ROOT, rel));
}

export async function deleteFile(rel: string) {
  try {
    await fs.unlink(path.join(ROOT, rel));
  } catch {
    /* ignore */
  }
}

export function storageUrl(rel: string) {
  return `/api/files/${rel}`;
}
