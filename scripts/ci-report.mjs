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
    const tail = text.split("\n").slice(-maxLines).join("\n");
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
