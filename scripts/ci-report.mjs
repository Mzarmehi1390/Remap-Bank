// Builds the CI report from the step outcomes and the JSON files written by
// e2e-smoke.mjs and lighthouse-audit.mjs. Prints it for the job summary and
// posts it as a commit comment so the results are readable outside the logs.
import fs from "node:fs";

const OUTCOMES = {
  lint: process.env.OUTCOME_LINT || "",
  typecheck: process.env.OUTCOME_TYPECHECK || "",
  tests: process.env.OUTCOME_TESTS || "",
  build: process.env.OUTCOME_BUILD || "",
  smoke: process.env.OUTCOME_SMOKE || "",
  lighthouse: process.env.OUTCOME_LIGHTHOUSE || "",
};

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}
function icon(v) {
  if (v === "success") return "pass";
  if (!v || v === "skipped") return "skipped";
  return v === "cancelled" ? "cancelled" : "FAIL";
}

function fmtKiB(n) {
  return `${Math.round(n / 1024)} KiB`;
}

function sourceText(source) {
  if (!source || typeof source !== "object") return "";
  if (source.type === "source-location" && typeof source.url === "string") {
    const url = source.url.replace(/^https?:\/\/[^/]+/, "");
    return `${url}:${source.line ?? 0}:${source.column ?? 0}`;
  }
  if (source.type === "text" && typeof source.value === "string") return source.value;
  return "";
}

function itemText(it) {
  if (!it || typeof it !== "object") return String(it);
  const parts = [];
  if (typeof it.url === "string") parts.push(it.url.replace(/^https?:\/\/[^/]+/, ""));
  const src = sourceText(it.source);
  if (src) parts.push(src);
  if (it.node) {
    const node = it.node.selector || it.node.snippet || "";
    if (node) parts.push(`node ${node}`.slice(0, 140));
  }
  if (typeof it.selector === "string" && it.selector)
    parts.push(`selector ${it.selector}`.slice(0, 110));
  else if (it.selector && typeof it.selector === "object") {
    const sel = it.selector.selector || it.selector.snippet || "";
    if (sel) parts.push(`selector ${sel}`.slice(0, 110));
  }
  if (it.coverage != null) parts.push(`coverage ${it.coverage}`);
  if (it.fontSize != null) parts.push(`font-size ${it.fontSize}`);
  if (it.phase != null) {
    const timing = it.timing == null ? "" : ` ${Math.round(it.timing)} ms`;
    parts.push(`${it.phase}${timing}${it.percent ? ` (${it.percent})` : ""}`);
  }
  if (it.cacheLifetimeMs != null)
    parts.push(`ttl ${Math.round(it.cacheLifetimeMs / 86400000)}d`);
  if (it.totalBytes != null) parts.push(`total ${fmtKiB(it.totalBytes)}`);
  if (it.wastedBytes != null) parts.push(`wasted ${fmtKiB(it.wastedBytes)}`);
  if (it.wastedMs != null) parts.push(`${Math.round(it.wastedMs)} ms`);
  if (it.reflowTime != null) parts.push(`reflow ${Math.round(it.reflowTime * 10) / 10} ms`);
  return parts.length ? parts.join(" · ") : JSON.stringify(it).slice(0, 180);
}

function subItemText(sub) {
  const parts = [String(sub.source ?? "").replace(/^.*node_modules\//, "node_modules/")];
  if (sub.sourceBytes != null) parts.push(`total ${fmtKiB(sub.sourceBytes)}`);
  if (sub.sourceWastedBytes != null) parts.push(`unused ${fmtKiB(sub.sourceWastedBytes)}`);
  return parts.join(" · ").slice(0, 170);
}

// Reads the saved Lighthouse reports and lists, for every failing audit that
// carries details, which URLs, images, scripts or source locations they are
// about (so the next fix does not have to guess from the audit title).
function networkTreeText(node, depth = 0) {
  const pad = "  ".repeat(depth);
  const head = `${pad}${String(node.url ?? "").replace(/^https?:\/\/[^/]+/, "")} ${fmtKiB(node.transferSize ?? 0)} ${Math.round(node.navStartToEndTime ?? 0)} ms`;
  const lines = [head];
  if (depth < 3) {
    for (const child of Object.values(node.children ?? {})) {
      lines.push(...networkTreeText(child, depth + 1).split("\n").slice(0, 8));
    }
  }
  return lines.join("\n");
}

function lighthouseDetails(lh) {
  const dir = ".ci/lighthouse";
  if (!fs.existsSync(dir)) return [];
  const byId = new Map();
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const r = readJson(`${dir}/${file}`);
    if (!r || !r.audits) continue;
    const page = (r.finalDisplayedUrl || r.requestedUrl || "").replace(lh.base || "", "") || "/";
    for (const [id, audit] of Object.entries(r.audits)) {
      if (!audit || audit.score == null || audit.score >= 0.9) continue;
      if (["notApplicable", "informative", "manual"].includes(audit.scoreDisplayMode)) continue;
      const d = audit.details;
      if (!d) continue;
      const rows = [];
      const items = Array.isArray(d.items) ? d.items : [];
      for (const item of items) {
        // Some insights wrap a sub-table (forced reflow lists a row per source,
        // the LCP element has an element table and a phase table).
        if (item && Array.isArray(item.items)) {
          for (const row of item.items.slice(0, 5)) rows.push(itemText(row));
        } else {
          rows.push(itemText(item));
          if (item && item.subItems && Array.isArray(item.subItems.items)) {
            for (const sub of item.subItems.items.slice(0, 5)) rows.push(`↳ ${subItemText(sub)}`);
          }
        }
      }
      if (rows.length === 0) rows.push(JSON.stringify(d).slice(0, 200));
      if (id === "network-dependency-tree-insight") {
        const trees = [];
        for (const item of items) {
          const chains = item && item.value && item.value.chains;
          if (!chains) continue;
          for (const node of Object.values(chains)) {
            if (trees.length < 4) trees.push(networkTreeText(node, 0));
          }
        }
        if (trees.length) {
          rows.length = 0;
          for (const tree of trees) for (const line of tree.split("\n").slice(0, 8)) rows.push(line);
        }
      }
      let entry = byId.get(id);
      if (!entry) {
        entry = { title: audit.title, pages: new Set(), rows: new Set() };
        byId.set(id, entry);
      }
      entry.pages.add(page);
      for (const row of rows) if (entry.rows.size < 8) entry.rows.add(row);
    }
  }
  const out = [];
  for (const [id, e] of byId) {
    out.push(`- [${id}] ${e.title} (${[...e.pages].slice(0, 4).join(", ")})`);
    for (const row of e.rows) out.push(`  - ${row}`);
    if (out.length > 70) break;
  }
  return out;
}

// Observed (unthrottled) and simulated timings, main-thread work, script
// bootup time and the request timeline for the pages still being optimized,
// read from the saved Lighthouse reports.
function diagnostics(lh) {
  const dir = ".ci/lighthouse";
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const r = readJson(`${dir}/${file}`);
    if (!r || !r.audits) continue;
    const page = (r.finalDisplayedUrl || r.requestedUrl || "").replace(lh.base || "", "") || "/";
    const m = r.audits["metrics"]?.details?.items?.[0];
    if (m) {
      const n = (v) => (v == null ? "—" : String(Math.round(v)));
      const bytes = m.totalByteWeight == null ? "—" : fmtKiB(m.totalByteWeight);
      out.push(
        `- ${page} observed ms: FCP ${n(m.observedFirstContentfulPaint)} · LCP ${n(m.observedLargestContentfulPaint)} · DCL ${n(m.observedDomContentLoaded)} · load ${n(m.observedLoad)} · SI ${n(m.observedSpeedIndex)}`,
      );
      out.push(
        `  simulated ms: FCP ${n(m.firstContentfulPaint)} · LCP ${n(m.largestContentfulPaint)} · TBT ${n(m.totalBlockingTime)} · SI ${n(m.speedIndex)} · TTI ${n(m.interactive)} · bytes ${bytes}`,
      );
    }
    if (!(page === "/" || page.startsWith("/product/") || page === "/faq")) continue;
    const mt = r.audits["mainthread-work-breakdown"]?.details?.items;
    if (Array.isArray(mt) && mt.length) {
      out.push(
        `  main thread: ${mt.map((i) => `${i.groupLabel} ${Math.round(i.duration)}ms`).join(" · ")}`,
      );
    }
    const bt = r.audits["bootup-time"]?.details?.items;
    if (Array.isArray(bt) && bt.length) {
      const rows = bt
        .slice(0, 4)
        .map(
          (i) =>
            `${String(i.url ?? "").replace(/^https?:\/\/[^/]+/, "")} total ${Math.round(i.total ?? 0)}ms eval ${Math.round(i.scripting ?? 0)}ms`,
        );
      out.push(`  scripts: ${rows.join(" · ")}`);
    }
    const reqs = r.audits["network-requests"]?.details?.items;
    if (Array.isArray(reqs) && reqs.length) {
      const http = reqs.filter((q) => typeof q.url === "string" && /^https?:/.test(q.url));
      out.push(`  requests (${http.length}):`);
      for (const q of http.slice(0, 24)) {
        const path = String(q.url).replace(/^https?:\/\/[^/]+/, "");
        out.push(
          `    - ${path} ${q.resourceType ?? ""} ${fmtKiB(q.transferSize ?? 0)} @${Math.round(q.networkRequestTime ?? 0)}-${Math.round(q.networkEndTime ?? 0)}ms ${q.statusCode ?? ""}${q.priority ? ` priority ${q.priority}` : ""}`,
        );
      }
    }
  }
  return out;
}

const lines = [];
lines.push("## CI report");
lines.push("");
const runUrl = process.env.RUN_URL || "";
const commit = (process.env.COMMIT_MSG || "").split("\n")[0];
if (commit) lines.push(`Commit: ${commit}`);
if (runUrl) lines.push(`Run: ${runUrl}`);
lines.push("");
lines.push("| Step | Result |");
lines.push("| --- | --- |");
for (const [name, outcome] of Object.entries(OUTCOMES)) {
  if (!outcome) continue;
  lines.push(`| ${name} | ${icon(outcome)} |`);
}

const smoke = readJson(".ci/smoke.json");
if (smoke) {
  lines.push("", `### HTTP smoke — ${smoke.total - smoke.failed}/${smoke.total} passed`);
  for (const r of smoke.results) {
    if (!r.ok) lines.push(`- FAIL — ${r.name}${r.detail ? ` (${r.detail})` : ""}`);
  }
  if (smoke.failed === 0) lines.push("- all checks passed");
}

const lh = readJson(".ci/lighthouse.json");
if (lh) {
  lines.push("", "### Lighthouse (mobile)");
  lines.push("| Page | Perf | A11y | Best practices | SEO |");
  lines.push("| --- | --- | --- | --- | --- |");
  for (const u of lh.urls) {
    const cell = (c) =>
      u.scores?.[c] == null
        ? "—"
        : `${Math.round(u.scores[c] * 100)} (min ${Math.round((lh.thresholds?.[c] ?? 0) * 100)})`;
    lines.push(
      `| ${u.name} | ${cell("performance")} | ${cell("accessibility")} | ${cell("best-practices")} | ${cell("seo")} |`,
    );
  }
  const byId = new Map();
  for (const u of lh.urls || []) {
    for (const f of u.failing || []) {
      const key = `${f.category}:${f.id}`;
      const prev = byId.get(key);
      if (!prev) byId.set(key, { ...f, pages: [u.name] });
      else prev.pages.push(u.name);
    }
  }
  const top = [...byId.values()]
    .sort((a, b) => b.weight - a.weight || a.score - b.score)
    .slice(0, 12);
  if (top.length) {
    lines.push("", "Top failing audits:");
    for (const f of top) {
      lines.push(
        `- [${f.category}] ${f.title} — score ${Math.round(f.score * 100)}${f.display ? ` — ${f.display}` : ""} (${f.pages.slice(0, 4).join(", ")})`,
      );
    }
  }
  const details = lighthouseDetails(lh);
  if (details.length) lines.push("", "Performance audit details:", ...details);
  const diag = diagnostics(lh);
  if (diag.length) lines.push("", "Timing and request diagnostics:", ...diag.slice(0, 110));
  if (lh.failures?.length) {
    lines.push("", "Below threshold:", ...lh.failures.map((f) => `- ${f}`));
  }
  for (const u of lh.urls || []) {
    if (u.error) lines.push(`- ${u.name}: ${u.error}`);
  }
}

function logTail(file, maxLines = 30, maxChars = 5000) {
  try {
    const text = fs.readFileSync(file, "utf8");
    // Drop only the newline the file ends with, not the first line of a short file.
    const lines = text.replace(/\n$/, "").split("\n");
    const tail = lines.slice(-maxLines).join("\n");
    // Strip ANSI colours so the comment is readable.
    return tail.replace(/\u001b\[[0-9;]*m/g, "").slice(-maxChars);
  } catch {
    return "";
  }
}
const LOGS = {
  lint: ".ci/lint.txt",
  typecheck: ".ci/typecheck.txt",
  tests: ".ci/test.txt",
  smoke: ".ci/smoke.txt",
  lighthouse: ".ci/lighthouse.txt",
};
for (const [name, outcome] of Object.entries(OUTCOMES)) {
  if (!outcome || outcome === "success" || outcome === "skipped") continue;
  const file = LOGS[name];
  const tail = file ? logTail(file) : "";
  if (tail) lines.push("", `${name} output (tail):`, "```", tail, "```");
}

if (OUTCOMES.smoke && OUTCOMES.smoke !== "success" && fs.existsSync(".ci/server.log")) {
  const tail = fs.readFileSync(".ci/server.log", "utf8").split("\n").slice(-20).join("\n");
  lines.push("", "Server log (last lines):", "```", tail.slice(-4000), "```");
}

if (fs.existsSync(".ci/bundle.txt")) {
  const sizes = logTail(".ci/bundle.txt", 20, 3000)
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^(\d+)\s+(.*)$/);
      return m ? `- ${Math.round(Number(m[1]) / 1024)} KiB — ${m[2]}` : null;
    })
    .filter(Boolean);
  if (sizes.length) lines.push("", "Largest client assets (uncompressed):", ...sizes);
}

const body = lines.join("\n").slice(0, 60_000);
console.log(body);
try {
  fs.mkdirSync(".ci", { recursive: true });
  fs.writeFileSync(".ci/report.md", body);
} catch (e) {
  console.error("[report] could not write .ci/report.md:", e?.message || e);
}

const token = process.env.GITHUB_TOKEN;
const repo = process.env.GITHUB_REPOSITORY;
const sha = process.env.GITHUB_SHA;
if (token && repo && sha) {
  const payload = JSON.stringify({ body });
  let posted = false;
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/commits/${sha}/comments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        // The GitHub API rejects requests without a User-Agent header.
        "User-Agent": "remap-bank-ci",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: payload,
    });
    posted = res.ok;
    if (!res.ok) console.error(`[report] comment failed: ${res.status} ${await res.text()}`);
  } catch (e) {
    console.error("[report] comment request failed:", e?.message || e);
  }
  if (!posted) {
    // Fallback: the gh CLI sends its own User-Agent and reads the same token.
    try {
      const { execFileSync } = await import("node:child_process");
      fs.writeFileSync(".ci/comment.json", payload);
      execFileSync(
        "gh",
        [
          "api",
          "--method",
          "POST",
          `repos/${repo}/commits/${sha}/comments`,
          "--input",
          ".ci/comment.json",
        ],
        { stdio: "inherit", env: { ...process.env, GH_TOKEN: token } },
      );
      posted = true;
    } catch (e) {
      console.error("[report] gh fallback failed:", e?.message || e);
    }
  }
  console.log(posted ? "[report] posted as a commit comment" : "[report] could not post a comment");
}
