#!/usr/bin/env node
/**
 * scripts/architecture/arch.js
 *
 * Keeps docs/architecture/ honest. No dependencies, runs in seconds.
 *
 *   node scripts/architecture/arch.js status        What changed since the docs were last verified, and which docs it affects
 *   node scripts/architecture/arch.js check         Fail if a doc references a path, link, model or npm script that no longer exists
 *   node scripts/architecture/arch.js find <term>   Locate models, routes, lib modules and doc sections for a task
 *   node scripts/architecture/arch.js facts         Current counts (models, pages, API routes, ...)
 *   node scripts/architecture/arch.js stamp         Run check, then record HEAD as the verified commit
 *
 * Git tree diffs are used on purpose: walking history with --name-only is very slow in this repository.
 */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "../..");
const MAP = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/architecture/doc-map.json"), "utf8"));
const DOCS = MAP.docsDir;
const STAMP = path.join(ROOT, DOCS, ".verified.json");
const SCHEMA = "prisma/schema.prisma";

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const git = (...args) =>
  execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });

/** Tracked files plus new files that are not ignored, minus files deleted in the working tree. */
function repoFiles() {
  const list = git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0").filter(Boolean);
  const deleted = new Set(git("ls-files", "-z", "--deleted").split("\0").filter(Boolean));
  return [...new Set(list)].filter((f) => !deleted.has(f));
}

const parseModels = (schema) =>
  schema.split(/\r?\n/).reduce((map, line, i) => {
    const m = line.match(/^model (\w+)/);
    if (m) map.set(m[1], i + 1);
    return map;
  }, new Map());

const isPage = (f) => /^app\/(.*\/)?page\.(tsx|jsx|ts|js)$/.test(f);
const isApi = (f) => /^app\/.*\/route\.(ts|tsx|js)$/.test(f);
const toUrl = (f) => "/" + f.replace(/^app\//, "").replace(/\/?(page|route)\.\w+$/, "").replace(/\([^)]+\)\/?/g, "");

/** The files the architecture reference owns: AGENTS.md plus the docs listed in PROJECT_MAP.md's index. */
function managedDocs() {
  const linked = [...read(`${DOCS}/PROJECT_MAP.md`).matchAll(/\]\(([A-Z_]+\.md)\)/g)].map((m) => `${DOCS}/${m[1]}`);
  return [...new Set(["AGENTS.md", `${DOCS}/PROJECT_MAP.md`, ...linked])];
}

function docsForFile(file, status) {
  return MAP.rules.filter((r) => {
    if (r.structural && status === "M") return false; // editing a page body does not change the route map
    const inPath = r.paths.some((p) => file === p || file.startsWith(p));
    return inPath && (!r.suffixes || r.suffixes.some((s) => file.endsWith(s)));
  });
}

function status() {
  if (!fs.existsSync(STAMP)) return fail("No verified commit recorded. Run: node scripts/architecture/arch.js stamp");
  const { commit, date } = JSON.parse(fs.readFileSync(STAMP, "utf8"));
  try {
    git("cat-file", "-e", `${commit}^{commit}`);
  } catch {
    return fail(`Verified commit ${commit} is not in this clone (shallow clone or rewritten history).`);
  }

  // Working tree against the verified commit, so uncommitted work counts too.
  const changes = git("diff", "--name-status", "-M", "-z", commit).split("\0").filter(Boolean);
  const files = [];
  for (let i = 0; i < changes.length; ) {
    const s = changes[i++][0];
    if (s === "R" || s === "C") files.push({ s, from: changes[i++], file: changes[i++] });
    else files.push({ s, file: changes[i++] });
  }
  for (const f of git("ls-files", "-z", "--others", "--exclude-standard").split("\0").filter(Boolean)) files.push({ s: "A", file: f });

  console.log(`Docs verified at ${commit.slice(0, 9)} (${date}). Files changed since: ${files.length}`);
  if (!files.length) return console.log("Reference is current.");

  const list = (title, items) => items.length && console.log(`\n${title} (${items.length})\n${items.slice(0, 40).map((x) => `  ${x}`).join("\n")}${items.length > 40 ? `\n  ... ${items.length - 40} more` : ""}`);
  const label = { A: "+", D: "-", R: ">", C: "+" };
  for (const [title, test] of [["Pages added, removed or moved", isPage], ["API routes added, removed or moved", isApi]]) {
    list(title, files.filter((f) => label[f.s] && (test(f.file) || (f.from && test(f.from)))).map((f) => `${label[f.s]} ${toUrl(f.file)}${f.from ? `  (was ${toUrl(f.from)})` : ""}`));
  }

  if (files.some((f) => f.file === SCHEMA)) {
    const before = parseModels(git("show", `${commit}:${SCHEMA}`));
    const now = parseModels(read(SCHEMA));
    list("Prisma models", [
      ...[...now.keys()].filter((m) => !before.has(m)).map((m) => `+ ${m}`),
      ...[...before.keys()].filter((m) => !now.has(m)).map((m) => `- ${m}`),
    ]);
  }
  if (files.some((f) => f.file === "package.json")) {
    const deps = (s) => { const p = JSON.parse(s.replace(/^\uFEFF/, "")); return { ...p.dependencies, ...p.devDependencies }; };
    const a = deps(git("show", `${commit}:package.json`)), b = deps(read("package.json"));
    list("Dependencies", [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).map((k) => `${k}: ${a[k] || "none"} -> ${b[k] || "removed"}`));
  }

  const byDoc = {};
  for (const f of files) for (const rule of docsForFile(f.file, f.s)) for (const d of rule.docs) (((byDoc[d] ??= {})[rule.topic] ??= new Set()).add(f.file));
  const touched = new Set(files.map((f) => f.file));
  console.log("\nDocs to review");
  if (!Object.keys(byDoc).length) console.log("  none: no architectural paths changed");
  for (const [doc, topics] of Object.entries(byDoc)) {
    console.log(`  ${doc}${touched.has(`${DOCS}/${doc}`) ? "  (already edited)" : ""}`);
    for (const [topic, set] of Object.entries(topics)) {
      const s = [...set];
      console.log(`    ${topic}: ${s.slice(0, 4).join(", ")}${s.length > 4 ? ` and ${s.length - 4} more` : ""}`);
    }
  }
}

function check() {
  const files = repoFiles();
  const fileSet = new Set(files);
  const dirs = new Set();
  for (const f of files) for (let d = path.posix.dirname(f); d !== "."; d = path.posix.dirname(d)) dirs.add(d);
  const roots = new Set([...dirs].filter((d) => !d.includes("/")));
  const stampPath = `${DOCS}/.verified.json`; // written by stamp, which runs this check first
  const exists = (p) => { if (p === stampPath) return true; const c = p.replace(/\/+$/, ""); return fileSet.has(c) || dirs.has(c); };
  const models = parseModels(read(SCHEMA));
  const scripts = JSON.parse(read("package.json").replace(/^\uFEFF/, "")).scripts;
  const errors = [];
  let refs = 0;

  for (const doc of managedDocs()) {
    if (!fileSet.has(doc)) { errors.push(`${doc}: listed in PROJECT_MAP.md but missing`); continue; }
    read(doc).replace(/```[\s\S]*?```/g, (b) => b.replace(/[^\n]/g, "")).split(/\r?\n/).forEach((line, i) => {
      const at = `${doc}:${i + 1}`;
      for (const [, target] of line.matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^(https?:|mailto:|#)/.test(target)) continue;
        refs++;
        if (!exists(path.posix.normalize(path.posix.join(path.posix.dirname(doc), decodeURI(target.split("#")[0]))))) errors.push(`${at}: broken link ${target}`);
      }
      for (const [, token] of line.matchAll(/`([^`]+)`/g)) {
        const npm = token.match(/^npm run ([\w:-]+)/);
        if (npm) { if (token.includes("<")) continue; refs++; if (!scripts[npm[1]]) errors.push(`${at}: npm script "${npm[1]}" does not exist`); continue; }
        const model = token.match(/^model:(\w+)$/);
        if (model) { refs++; if (!models.has(model[1])) errors.push(`${at}: Prisma model "${model[1]}" does not exist`); continue; }
        const p = token.replace(/:\d+(-\d+)?$/, "");
        if (/\s/.test(p) || !(p.includes("/") ? roots.has(p.split("/")[0]) : /^[\w.-]+\.(ts|js|json|yml)$/.test(p) && !p.includes("*"))) continue;
        refs++;
        const glob = p.search(/[*{<]/);
        if (glob >= 0 ? !exists(p.slice(0, glob).replace(/[^/]*$/, "")) : p.includes("/") ? !exists(p) : !fileSet.has(p) && !files.some((f) => f.endsWith(`/${p}`))) errors.push(`${at}: path does not exist: ${p}`);
      }
      // In the database doc, every table row starting with a backticked name is a model.
      const row = doc.endsWith("DATABASE_ARCHITECTURE.md") && line.match(/^\| `(\w+)` \|/);
      if (row) { refs++; if (!models.has(row[1])) errors.push(`${at}: Prisma model "${row[1]}" does not exist`); }
    });
  }
  for (const rule of MAP.rules) {
    for (const d of rule.docs) if (!fileSet.has(`${DOCS}/${d}`)) errors.push(`doc-map.json: missing doc ${d}`);
    for (const p of rule.paths) { refs++; if (!files.some((f) => f === p || f.startsWith(p))) errors.push(`doc-map.json: no files match ${p}`); }
  }
  console.log(`Checked ${refs} references in ${managedDocs().length} documents.`);
  if (errors.length) { errors.forEach((e) => console.error(`  ${e}`)); fail(`${errors.length} stale reference(s).`); return false; }
  console.log("All references resolve.");
  return true;
}

function find(term) {
  if (!term) return fail("Usage: arch.js find <term>");
  const t = term.toLowerCase();
  const files = repoFiles();
  const show = (title, items, max = 25) => items.length && console.log(`\n${title} (${items.length})\n${items.slice(0, max).map((x) => `  ${x}`).join("\n")}${items.length > max ? `\n  ... ${items.length - max} more` : ""}`);
  show("Read first", MAP.rules.filter((r) => r.topic.toLowerCase().includes(t) || r.paths.some((p) => p.toLowerCase().includes(t))).map((r) => `${r.topic}: ${r.docs.join(", ")}`));
  show("Doc mentions", managedDocs().filter((d) => fs.existsSync(path.join(ROOT, d))).flatMap((d) => read(d).split(/\r?\n/).map((l, i) => [l, i]).filter(([l]) => /^#|^\|/.test(l) && l.toLowerCase().includes(t)).map(([l, i]) => `${d}:${i + 1}  ${l.slice(0, 140)}`)), 15);
  show("Prisma models", [...parseModels(read(SCHEMA))].filter(([m]) => m.toLowerCase().includes(t)).map(([m, l]) => `${m}  ${SCHEMA}:${l}`));
  show("Library modules", files.filter((f) => /^(lib|server|workers|hooks|contexts)\//.test(f) && f.toLowerCase().includes(t)));
  show("API routes", files.filter((f) => isApi(f) && f.toLowerCase().includes(t)));
  show("Pages", files.filter((f) => isPage(f) && f.toLowerCase().includes(t)));
  show("Tests", files.filter((f) => f.startsWith("tests/") && f.toLowerCase().includes(t)));
}

function facts() {
  const files = repoFiles();
  const schema = read(SCHEMA);
  console.log(JSON.stringify({
    prismaModels: parseModels(schema).size,
    prismaEnums: (schema.match(/^enum /gm) || []).length,
    pages: files.filter(isPage).length,
    adminPages: files.filter((f) => isPage(f) && f.startsWith("app/admin/")).length,
    storefrontPages: files.filter((f) => isPage(f) && f.startsWith("app/site/")).length,
    apiRouteFiles: files.filter(isApi).length,
    adminApiRouteFiles: files.filter((f) => isApi(f) && f.startsWith("app/api/admin/")).length,
    libModules: files.filter((f) => f.startsWith("lib/")).length,
    testFiles: files.filter((f) => /^tests\/.*\.test\.ts$/.test(f)).length,
  }, null, 2));
}

function stamp() {
  if (!check()) return;
  const commit = git("rev-parse", "HEAD").trim();
  fs.writeFileSync(STAMP, JSON.stringify({ commit, date: new Date().toISOString().slice(0, 10) }, null, 2) + "\n");
  console.log(`Recorded ${commit.slice(0, 9)} as the verified commit.`);
}

function fail(msg) { console.error(msg); process.exitCode = 1; }

const [cmd, ...rest] = process.argv.slice(2);
const commands = { status, check, find: () => find(rest.join(" ")), facts, stamp };
if (commands[cmd]) commands[cmd]();
else fail(`Usage: node scripts/architecture/arch.js <${Object.keys(commands).join("|")}>`);
