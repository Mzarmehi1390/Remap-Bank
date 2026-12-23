// Runs Lighthouse (mobile, all four categories) against the local server.
// Writes .ci/lighthouse.json and prints a markdown report with scores plus the
// failing audits. Exits non-zero when a category score is below its threshold.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const BASE = (process.env.LH_BASE || "http://127.0.0.1:3000").replace(/\/+$/, "");
const CATS = ["performance", "accessibility", "best-practices", "seo"];
const DEFAULT_PATHS =
  "/,/shop,/product/zamiad-bifuel-a31szbc2-ca6,/blog,/about,/faq,/contact,/terms,/auth,/cart";
const URLS = (process.env.LH_URLS || DEFAULT_PATHS)
  .split(",")
  .map((p) => p.trim())
  .filter(Boolean)
  .map((p) => BASE + p);
const THRESHOLDS = {
  performance: Number(process.env.LH_MIN_PERFORMANCE || 0.7),
  accessibility: Number(process.env.LH_MIN_ACCESSIBILITY || 0.95),
  "best-practices": Number(process.env.LH_MIN_BEST_PRACTICES || 0.95),
  seo: Number(process.env.LH_MIN_SEO || 0.95),
};
const OUT_DIR = ".ci/lighthouse";
const CHROME_FLAGS = "--headless=new --no-sandbox --disable-dev-shm-usage --disable-gpu";
fs.mkdirSync(OUT_DIR, { recursive: true });

const report = { base: BASE, thresholds: THRESHOLDS, urls: [], failures: [] };

for (let i = 0; i < URLS.length; i++) {
  const url = URLS[i];
  const name = url.replace(BASE, "") || "/";
  const slug = name.replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "") || "home";
  const out = path.join(OUT_DIR, `${String(i).padStart(2, "0")}-${slug}.json`);
  const entry = { url, name, ok: false, scores: {}, failing: [], error: "" };
  // Chrome occasionally fails to record the trace ("Something went wrong with
  // recording the trace over your page load", seen on /cart and /faq); a few
  // retries after a growing pause keep a flaky run from failing the audit.
  const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  const ATTEMPTS = 3;
  for (let attempt = 1; attempt <= ATTEMPTS && !entry.ok; attempt++) {
    try {
      fs.rmSync(out, { force: true });
      execFileSync(
        "lighthouse",
        [
          url,
          "--output=json",
          `--output-path=${out}`,
          "--quiet",
          `--only-categories=${CATS.join(",")}`,
          `--chrome-flags=${CHROME_FLAGS}`,
          "--max-wait-for-load=45000",
        ],
        { stdio: "pipe", timeout: 240_000 },
      );
      const r = JSON.parse(fs.readFileSync(out, "utf8"));
      entry.scores = {};
      entry.failing = [];
      for (const c of CATS) entry.scores[c] = r.categories?.[c]?.score ?? null;
      for (const c of CATS) {
        const cat = r.categories?.[c];
        for (const ref of cat?.auditRefs || []) {
          const a = r.audits?.[ref.id];
          if (!a || a.score == null || a.score >= 0.9) continue;
          if (["notApplicable", "informative", "manual"].includes(a.scoreDisplayMode)) continue;
          entry.failing.push({
            category: c,
            id: ref.id,
            title: a.title,
            score: a.score,
            weight: Number(ref.weight || 0),
            display: a.displayValue || "",
          });
        }
      }
      entry.failing.sort((a, b) => b.weight - a.weight || a.score - b.score);
      entry.ok = true;
      entry.error = "";
      for (const c of CATS) {
        const score = entry.scores[c];
        if (score == null || score < THRESHOLDS[c]) {
          report.failures.push(`${name} ${c} ${score == null ? "n/a" : score.toFixed(2)}`);
        }
      }
    } catch (e) {
      const stderr = e?.stderr ? String(e.stderr).trim().split("\n").slice(-2).join(" ") : "";
      entry.error = `${String(e?.message || e).slice(0, 300)}${stderr ? ` — ${stderr.slice(0, 200)}` : ""}`;
      if (attempt < ATTEMPTS) sleep(attempt * 4000);
    }
  }
  if (!entry.ok && entry.error) report.failures.push(`${name} lighthouse failed: ${entry.error}`);
  report.urls.push(entry);
}

fs.writeFileSync(".ci/lighthouse.json", JSON.stringify(report, null, 2));

const lines = [
  `### Lighthouse (mobile)`,
  "",
  `| Page | Performance | Accessibility | Best practices | SEO |`,
  `| --- | --- | --- | --- | --- |`,
];
for (const u of report.urls) {
  const cell = (c) =>
    u.scores[c] == null ? "—" : `${Math.round(u.scores[c] * 100)} (min ${Math.round(THRESHOLDS[c] * 100)})`;
  lines.push(
    `| ${u.name} | ${cell("performance")} | ${cell("accessibility")} | ${cell("best-practices")} | ${cell("seo")} |`,
  );
}
const byId = new Map();
for (const u of report.urls) {
  for (const f of u.failing) {
    const key = `${f.category}:${f.id}`;
    const prev = byId.get(key);
    if (!prev) byId.set(key, { ...f, pages: [u.name] });
    else prev.pages.push(u.name);
  }
}
const top = [...byId.values()].sort((a, b) => b.weight - a.weight || a.score - b.score).slice(0, 15);
if (top.length) {
  lines.push("", `Top failing audits:`, "");
  for (const f of top) {
    lines.push(
      `- [${f.category}] ${f.title} — score ${Math.round(f.score * 100)}${f.display ? ` — ${f.display}` : ""} (${f.pages.join(", ")})`,
    );
  }
}
if (report.failures.length) {
  lines.push("", `Below threshold:`, ...report.failures.map((f) => `- ${f}`));
}
console.log(lines.join("\n"));
process.exit(report.failures.length ? 1 : 0);
