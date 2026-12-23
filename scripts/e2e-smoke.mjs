// End-to-end HTTP smoke test for the running server.
// Covers every public route family, the security headers, the auth guards on
// the API routes, path traversal on file serving, 404 handling, robots.txt,
// sitemap.xml, text compression, self-hosted fonts and asset caching. Writes
// .ci/smoke.json and prints a markdown report.
import fs from "node:fs";
import http from "node:http";

const BASE = (process.env.E2E_BASE || "http://127.0.0.1:3000").replace(/\/+$/, "");
const results = [];

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function check(name, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail: detail || "", ms: Date.now() - started });
  } catch (e) {
    results.push({ name, ok: false, detail: e?.message || String(e), ms: Date.now() - started });
  }
}

function get(path, init = {}) {
  return fetch(BASE + path, { redirect: "manual", ...init });
}

// Raw GET so the checks can see the wire headers (content-encoding, vary, length)
// before the fetch client transparently decodes a compressed body.
function rawGet(path, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(BASE + path);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port || 80,
        path: u.pathname + u.search,
        method: "GET",
        headers,
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () =>
          resolve({ status: res.statusCode || 0, headers: res.headers, body: Buffer.concat(chunks) }),
        );
      },
    );
    req.on("error", reject);
    req.end();
  });
}

await check("GET /api/health → 200, DB connected, no-store", async () => {
  const r = await get("/api/health");
  assert(r.status === 200, `status ${r.status}`);
  assert((r.headers.get("cache-control") || "").includes("no-store"), "Cache-Control no-store");
  const j = await r.json();
  assert(j.status === "ok" && j.db === "connected", JSON.stringify(j));
  return `db=${j.db} ${j.responseTimeMs}ms`;
});

const SECURITY_ROUTES = ["/", "/shop", "/api/health", "/sitemap.xml", "/robots.txt"];
await check("Security headers on HTML, API, sitemap and robots", async () => {
  const need = {
    "x-content-type-options": "nosniff",
    "x-frame-options": "SAMEORIGIN",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
    "cross-origin-opener-policy": "same-origin",
  };
  const missing = [];
  for (const path of SECURITY_ROUTES) {
    const r = await get(path);
    for (const [h, v] of Object.entries(need)) {
      const got = (r.headers.get(h) || "").toLowerCase();
      if (got !== v.toLowerCase()) missing.push(`${path} ${h}=${got || "<missing>"}`);
    }
  }
  assert(missing.length === 0, missing.join("; "));
  return `${SECURITY_ROUTES.length} routes checked`;
});

const PAGES = [
  "/",
  "/shop",
  "/about",
  "/faq",
  "/contact",
  "/terms",
  "/blog",
  "/cart",
  "/auth",
  "/checkout",
  "/product/zamiad-bifuel-a31szbc2-ca6",
];
await check("SSR pages render with 200 text/html", async () => {
  const bad = [];
  for (const path of PAGES) {
    const r = await get(path);
    const ct = r.headers.get("content-type") || "";
    if (r.status !== 200 || !ct.includes("text/html")) bad.push(`${path} → ${r.status} ${ct}`);
  }
  assert(bad.length === 0, bad.join("; "));
  return `${PAGES.length} pages`;
});

await check("Home head: lang/dir, canonical, og:title, description", async () => {
  const r = await get("/");
  const html = await r.text();
  assert(/<html[^>]*lang="fa"/.test(html), "missing lang=fa");
  assert(/<html[^>]*dir="rtl"/.test(html), "missing dir=rtl");
  assert(
    /rel="canonical"[^>]*href="https?:\/\/[^"]+"/.test(html) ||
      /href="https?:\/\/[^"]+"[^>]*rel="canonical"/.test(html),
    "canonical link missing",
  );
  assert(html.includes('property="og:title"'), "og:title missing");
  assert(html.includes('name="description"'), "meta description missing");
  return "";
});

await check("Product page: 200, Product JSON-LD, canonical, price", async () => {
  const r = await get("/product/zamiad-bifuel-a31szbc2-ca6");
  assert(r.status === 200, `status ${r.status}`);
  const html = await r.text();
  assert(html.includes("application/ld+json"), "JSON-LD missing");
  assert(html.includes('"@type":"Product"'), "Product structured data missing");
  assert(html.includes('"priceCurrency":"IRR"'), "priceCurrency missing");
  assert(html.includes('rel="canonical"'), "canonical missing");
  return "";
});

await check("Unknown page and unknown product return 404", async () => {
  const a = await get("/no-such-page-xyz-123");
  const b = await get("/product/no-such-product-xyz-123");
  assert(a.status === 404, `/no-such-page → ${a.status}`);
  assert(b.status === 404, `/product/no-such → ${b.status}`);
  return "";
});

await check("robots.txt: allows crawling, blocks admin, ships sitemap URL", async () => {
  const r = await get("/robots.txt");
  assert(r.status === 200, `status ${r.status}`);
  const body = await r.text();
  assert(body.includes("User-agent: *"), "missing User-agent");
  assert(body.includes("Allow: /"), "missing Allow: /");
  assert(body.includes("Disallow: /admin"), "missing Disallow: /admin");
  assert(!/Disallow: \/cart\b/.test(body), "/cart must stay indexable");
  assert(/Sitemap: https?:\/\/\S+\/sitemap\.xml/.test(body), "missing Sitemap line");
  assert((r.headers.get("cache-control") || "").includes("max-age=300"), "cache-control");
  return "";
});

await check("sitemap.xml: 200 XML with static and product URLs, no admin", async () => {
  const r = await get("/sitemap.xml");
  assert(r.status === 200, `status ${r.status}`);
  assert((r.headers.get("content-type") || "").includes("application/xml"), "content-type");
  const xml = await r.text();
  assert(xml.startsWith("<?xml"), "not XML");
  assert(xml.includes("<urlset"), "missing urlset");
  for (const p of ["/shop", "/about", "/product/zamiad-bifuel-a31szbc2-ca6"]) {
    assert(xml.includes(p), `missing ${p}`);
  }
  assert(!xml.includes("/admin"), "/admin must not be listed");
  return "";
});

await check("Public files: prefixes enforced, traversal blocked", async () => {
  const cases = [
    "/api/files/README.md",
    "/api/files/product-files/anything.zip",
    "/api/files/product-images/missing.jpg",
    "/api/files/product-images/%2e%2e/%2e%2e/package.json",
  ];
  const bad = [];
  for (const p of cases) {
    const r = await get(p);
    if (r.status !== 404) bad.push(`${p} → ${r.status}`);
  }
  assert(bad.length === 0, bad.join("; "));
  return `${cases.length} cases`;
});

await check("Protected endpoints reject anonymous requests", async () => {
  const cases = [
    ["GET", "/api/download/00000000-0000-4000-8000-000000000000", 401],
    ["GET", "/api/download/not-a-uuid", 400],
    ["POST", "/api/admin-upload", 401],
    ["POST", "/api/cms-media", 401],
  ];
  const bad = [];
  for (const [method, p, want] of cases) {
    const init = { method };
    if (method === "POST") init.body = new FormData();
    const r = await get(p, init);
    if (r.status !== want) bad.push(`${method} ${p} → ${r.status} (want ${want})`);
  }
  assert(bad.length === 0, bad.join("; "));
  return `${cases.length} endpoints`;
});

await check("Draft preview is not public (404 without a CMS session)", async () => {
  const r = await get("/preview/page/00000000-0000-4000-8000-000000000000");
  assert(r.status === 404, `status ${r.status}`);
  return "";
});

await check("/admin responds (auth guard runs on the client shell)", async () => {
  const r = await get("/admin");
  assert([200, 302, 303, 307].includes(r.status), `status ${r.status}`);
  return `status ${r.status}`;
});

await check("Warm SSR latency under 2 s", async () => {
  await get("/shop");
  const t = Date.now();
  const r = await get("/shop");
  const ms = Date.now() - t;
  assert(r.status === 200, `status ${r.status}`);
  assert(ms < 2000, `${ms}ms`);
  return `${ms}ms`;
});

await check("HTML is compressed (br/gzip) with correct headers", async () => {
  const bad = [];
  for (const path of ["/", "/shop"]) {
    const res = await rawGet(path, { "Accept-Encoding": "gzip, br" });
    const enc = String(res.headers["content-encoding"] || "");
    const cc = String(res.headers["cache-control"] || "");
    if (!["br", "gzip"].includes(enc)) bad.push(`${path} content-encoding=${enc || "<none>"}`);
    if (!String(res.headers["vary"] || "").toLowerCase().includes("accept-encoding"))
      bad.push(`${path} vary`);
    if (Number(res.headers["content-length"]) !== res.body.byteLength)
      bad.push(`${path} content-length ${res.headers["content-length"]} != ${res.body.byteLength}`);
    if (cc.includes("immutable")) bad.push(`${path} HTML cached as immutable`);
  }
  assert(bad.length === 0, bad.join("; "));
  return "br/gzip";
});

await check("CSS is inlined in the HTML (no render-blocking stylesheet)", async () => {
  const html = await (await get("/")).text();
  if (!html.includes("data-tsr-inline-css")) throw new Error("inline CSS style tag missing");
  if (/<link[^>]+rel="stylesheet"/.test(html))
    throw new Error("render-blocking stylesheet link still present");
  if (/<link[^>]+rel="preload"[^>]+as="style"/.test(html))
    throw new Error("stylesheet preload still requested");
  return "";
});

await check("Fonts are self-hosted with long cache and correct MIME", async () => {
  const bad = [];
  const files = [
    "/fonts/vazirmatn-arabic.woff2",
    "/fonts/plex-arabic-700.woff2",
    "/fonts/mono-latin.woff2",
  ];
  for (const f of files) {
    const res = await rawGet(f, {});
    const cc = String(res.headers["cache-control"] || "");
    const ct = String(res.headers["content-type"] || "");
    if (res.status !== 200 || !ct.includes("font/woff2") || !cc.includes("max-age="))
      bad.push(`${f} → ${res.status} ${ct} ${cc || "<no cache>"}`);
  }
  const html = await (await get("/")).text();
  if (html.includes("fonts.googleapis.com") || html.includes("fonts.gstatic.com"))
    bad.push("Google Fonts still referenced from HTML");
  assert(bad.length === 0, bad.join("; "));
  return `${files.length} files`;
});

await check("Hashed assets are immutable and compressed", async () => {
  const html = await (await get("/")).text();
  const m = html.match(/src="(\/[^"]+\.js)"/) || html.match(/href="(\/[^"]+\.css)"/);
  if (!m || !m[1]) return "no hashed asset referenced in HTML";
  const asset = m[1];
  const res = await rawGet(asset, { "Accept-Encoding": "gzip, br" });
  const cc = String(res.headers["cache-control"] || "");
  const enc = String(res.headers["content-encoding"] || "");
  assert(res.status === 200, `${asset} → ${res.status}`);
  assert(cc.includes("immutable"), `${asset} cache-control: ${cc || "<none>"}`);
  assert(["br", "gzip"].includes(enc), `${asset} content-encoding: ${enc || "<none>"}`);
  return `${asset} ${enc}`;
});

const failed = results.filter((r) => !r.ok);
fs.mkdirSync(".ci", { recursive: true });
fs.writeFileSync(
  ".ci/smoke.json",
  JSON.stringify({ base: BASE, total: results.length, failed: failed.length, results }, null, 2),
);
const md = [
  `### HTTP smoke — ${results.length - failed.length}/${results.length} passed`,
  ...results.map((r) => `- ${r.ok ? "PASS" : "FAIL"} — ${r.name}${r.detail ? ` (${r.detail})` : ""}`),
].join("\n");
console.log(md);
process.exit(failed.length ? 1 : 0);
