import { describe, expect, test } from "bun:test";
import { Client } from "pg";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { beforeAll, afterAll } = (await import("bun:test")) as any;

process.env["DATABASE_URL"] ??= "postgres://remap:remap@127.0.0.1:55432/remapbank";
process.env["PUBLIC_URL"] ??= "http://127.0.0.1:3001";

import bcrypt from "bcryptjs";
import { getDb, dbQuery } from "./db";
import { cmsRoleFromRoles } from "./custom-auth.server";
import {
  saveDraft,
  submitForReview,
  publishEntity,
  scheduleEntity,
  promoteScheduled,
  getLiveBySlug,
  getEntityRow,
} from "./cms.server";

// These tests need a migrated database (CI provides one). Without a database,
// e.g. a bare local `bun test`, they are skipped instead of failing.
async function databaseReady(): Promise<boolean> {
  const client = new Client({
    connectionString: process.env["DATABASE_URL"],
    connectionTimeoutMillis: 2000,
  });
  try {
    await client.connect();
    await client.query("SELECT 1 FROM cms_pages LIMIT 1");
    return true;
  } catch {
    return false;
  } finally {
    await client.end().catch(() => {});
  }
}
const HAS_DB = await databaseReady();
// bun:test's typings do not declare `test.skipIf`, so register the database
// tests only when a migrated database is reachable.
const dbTest = (label: string, fn: () => void | Promise<void>) => {
  if (HAS_DB) test(label, fn);
};

const suffix = Date.now().toString(36);
const emails = {
  author: `cms-author-${suffix}@test.local`,
  editor: `cms-editor-${suffix}@test.local`,
  admin: `cms-admin-${suffix}@test.local`,
};

let authorId = "";
let editorId = "";
let adminId = "";
let pageId = "";
let scheduledPageId = "";
const pageSlug = `cms-role-test-${suffix}`;
const scheduledSlug = `cms-scheduled-test-${suffix}`;

function validPageInput(title: string, slug: string) {
  return {
    type: "page" as const,
    title,
    slug,
    blocks: [
      { type: "heading" as const, level: 2 as const, text: "مقدمه" },
      {
        type: "paragraph" as const,
        text: "متن نمونه برای تست نقش‌ها با پیوند به [فروشگاه](/shop).",
      },
    ],
    seo_title: "راهنمای کامل انتخاب فایل ایسیو خودرو | بانک ریمپ",
    seo_description:
      "در این راهنما یاد می‌گیرید چگونه فایل ریمپ، داموس یا دامپ مناسب ایسیو خودروی خود را انتخاب کنید و از خرید مطمئن شوید.",
    canonical_url: "",
  };
}

async function createUser(email: string, role: string) {
  const hash = await bcrypt.hash("TestPass123", 10);
  const row = await (
    await getDb().query(
      "INSERT INTO users (email, password_hash, full_name, is_active) VALUES ($1,$2,$3,true) RETURNING id",
      [email, hash, role],
    )
  ).rows[0];
  const id = row.id as string;
  await getDb().query(
    "INSERT INTO profiles (id, email, full_name, is_active) VALUES ($1,$2,$3,true)",
    [id, email, role],
  );
  await getDb().query("INSERT INTO user_roles (user_id, role) VALUES ($1,$2)", [id, role]);
  return id;
}

beforeAll(async () => {
  if (!HAS_DB) return;
  authorId = await createUser(emails.author, "author");
  editorId = await createUser(emails.editor, "editor");
  adminId = await createUser(emails.admin, "admin");

  const created = await saveDraft("page", validPageInput("صفحه تست نقش‌ها", pageSlug), authorId);
  pageId = created.id;

  const sched = await saveDraft(
    "page",
    validPageInput("صفحه زمان‌بندی تست", scheduledSlug),
    adminId,
  );
  scheduledPageId = sched.id;
});

afterAll(async () => {
  if (!HAS_DB) return;
  for (const id of [pageId, scheduledPageId]) {
    if (id) {
      await getDb().query("DELETE FROM cms_live WHERE entity_type='page' AND entity_id=$1", [id]);
      await getDb().query("DELETE FROM cms_revisions WHERE entity_type='page' AND entity_id=$1", [
        id,
      ]);
      await getDb().query("DELETE FROM cms_pages WHERE id=$1", [id]);
    }
  }
  for (const email of Object.values(emails)) {
    const r = await dbQuery<{ id: string }>("SELECT id FROM users WHERE email=$1", [email]);
    if (r[0]) {
      const id = r[0].id;
      await getDb().query("DELETE FROM sessions WHERE user_id=$1", [id]);
      await getDb().query("DELETE FROM user_roles WHERE user_id=$1", [id]);
      await getDb().query("DELETE FROM profiles WHERE id=$1", [id]);
      await getDb().query("DELETE FROM users WHERE id=$1", [id]);
    }
  }
});

describe("CMS role mapping", () => {
  test("author/editor/admin map correctly", () => {
    expect(cmsRoleFromRoles(["author"])).toBe("author");
    expect(cmsRoleFromRoles(["editor"])).toBe("editor");
    expect(cmsRoleFromRoles(["admin"])).toBe("admin");
  });

  test("author is not allowed to publish by role", () => {
    const role = cmsRoleFromRoles(["author"]);
    expect(role === "editor" || role === "admin").toBe(false);
  });
});

describe("CMS review workflow", () => {
  dbTest("author can submit own draft for review", async () => {
    const res = await submitForReview("page", pageId, authorId, "author");
    expect(res.ok).toBe(true);
    const row = await getEntityRow("page", pageId);
    expect(row?.status).toBe("pending_review");
  });

  dbTest("author cannot submit another author's draft", async () => {
    const other = await saveDraft("page", validPageInput("صفحه دیگر", `other-${suffix}`), authorId);
    // reassign created_by to a different user by updating directly
    await getDb().query("UPDATE cms_pages SET created_by=$1 WHERE id=$2", [adminId, other.id]);
    let threw = false;
    try {
      await submitForReview("page", other.id, authorId, "author");
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
    await getDb().query("DELETE FROM cms_revisions WHERE entity_type='page' AND entity_id=$1", [
      other.id,
    ]);
    await getDb().query("DELETE FROM cms_pages WHERE id=$1", [other.id]);
  });

  dbTest("editor can publish a pending_review entity", async () => {
    const res = await publishEntity("page", pageId, { actorId: editorId });
    expect(res.ok).toBe(true);
    const row = await getEntityRow("page", pageId);
    expect(row?.status).toBe("published");
  });

  dbTest("admin can publish", async () => {
    // unpublish then publish as admin
    await getDb().query("UPDATE cms_pages SET status='draft', published_at=NULL WHERE id=$1", [
      pageId,
    ]);
    await getDb().query("DELETE FROM cms_live WHERE entity_type='page' AND entity_id=$1", [pageId]);
    const res = await publishEntity("page", pageId, { actorId: adminId });
    expect(res.ok).toBe(true);
  });
});

describe("scheduled publish", () => {
  dbTest("scheduled content is not live before its time", async () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    const r = await scheduleEntity("page", scheduledPageId, future, adminId);
    expect(r.ok).toBe(true);
    const row = await getEntityRow("page", scheduledPageId);
    expect(row?.status).toBe("scheduled");
    await promoteScheduled();
    const live = await getLiveBySlug("page", scheduledSlug);
    expect(live === null).toBe(true);
  });

  dbTest("scheduled content goes live after its time", async () => {
    // move scheduled_at into the past
    await getDb().query(
      "UPDATE cms_pages SET scheduled_at = now() - interval '1 second' WHERE id=$1",
      [scheduledPageId],
    );
    await promoteScheduled();
    const live = await getLiveBySlug("page", scheduledSlug);
    expect(live !== null).toBe(true);
    const row = await getEntityRow("page", scheduledPageId);
    expect(row?.status).toBe("published");
  });
});
