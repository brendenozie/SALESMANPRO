#!/usr/bin/env node
/**
 * Checks that every admin page which loads company data on the server calls `requireAdminPage` first.
 *
 *   node scripts/architecture/admin-page-guard.js          Fail if a page breaks the rule
 *   node scripts/architecture/admin-page-guard.js --list   Also say what each page was taken for
 *
 * A page is let off only when it is a client component, shows another page, or does nothing on the server
 * beyond reading the session, the address and a few plain fields of its company.
 */
const fs = require("fs");
const path = require("path");
const ts = require("typescript");

const ROOT = path.resolve(__dirname, "../..");
const PAGES = "app/admin/[slug]";
const GUARD = "requireAdminPage";

/** Awaited calls that say who is asking or which business this is. Nothing they return is shown by itself. */
const HARMLESS_CALLS = new Set([
  "getAuthSession", "getServerSession", "getCurrentUser", "findCompanyCached", "cookies", "headers", "Promise.resolve",
  "resolveAuthorizationContext", "resolveAuthorizedCompany", "authorizeSchoolDocumentAccess", "requirePlatformStaff", GUARD,
]);
/** Fields of a company that its public website shows too. Passing the whole company, or any other field, counts as data. */
const PLAIN_COMPANY_FIELDS = new Set(["id", "slug", "name", "category", "currency", "logoUrl", "userId", "industry", "subCategory", "businessType"]);
const COMPANY_LOOKUPS = /^(findCompanyCached|loadStore|prisma\.company\.find(Unique|First)(OrThrow)?)$/;

const parse = (file, text = fs.readFileSync(file, "utf8")) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const isClient = (sf) => {
  const first = sf.statements[0];
  return !!first && ts.isExpressionStatement(first) && ts.isStringLiteral(first.expression) && first.expression.text === "use client";
};
const strip = (node) => {
  while (ts.isParenthesizedExpression(node) || ts.isAwaitExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node)) node = node.expression;
  return node;
};
const calleeOf = (node) => (ts.isCallExpression(node) ? node.expression.getText().replace(/\s|\?/g, "") : "");
const isFunction = (n) => ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isMethodDeclaration(n);
const has = (node, kind) => !!ts.getModifiers?.(node)?.some((m) => m.kind === kind);

function resolveImport(spec, from) {
  const base = spec.startsWith("@/") ? path.join(ROOT, spec.slice(2)) : spec.startsWith(".") ? path.resolve(path.dirname(from), spec) : null;
  if (!base) return null;
  return [base + ".tsx", base + ".ts", path.join(base, "index.tsx"), path.join(base, "index.ts"), base].find((f) => fs.existsSync(f) && fs.statSync(f).isFile()) || null;
}
const serverChildren = new Map();
/** Whether a component runs on the server and loads something itself. */
function loadsItself(file) {
  if (!serverChildren.has(file)) {
    const text = fs.readFileSync(file, "utf8");
    serverChildren.set(file, !isClient(parse(file, text)) && /\bprisma\.|\bawait\s|\bfetch\(/.test(text));
  }
  return serverChildren.get(file);
}

/** What a page does on the server: `client`, `alias` (shows another page), `plain`, or `data`, with every place that loads. */
function readPage(file, text) {
  const sf = parse(file, text);
  if (isClient(sf)) return { kind: "client", sf };
  const imports = new Map();
  const functions = new Map();
  let alias = null;
  let main = null;
  for (const s of sf.statements) {
    if (ts.isImportDeclaration(s) && !s.importClause?.isTypeOnly) {
      const from = s.moduleSpecifier.text;
      if (s.importClause?.name) imports.set(s.importClause.name.text, from);
      const named = s.importClause?.namedBindings;
      if (named && ts.isNamedImports(named)) for (const e of named.elements) if (!e.isTypeOnly) imports.set(e.name.text, from);
    } else if (ts.isExportDeclaration(s) && s.moduleSpecifier && /\bdefault\b/.test(s.exportClause?.getText() || "")) alias = s.moduleSpecifier.text;
    else if (ts.isFunctionDeclaration(s)) {
      if (s.name) functions.set(s.name.text, s);
      if (has(s, ts.SyntaxKind.DefaultKeyword)) main = s;
    } else if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations) if (d.initializer && isFunction(d.initializer)) functions.set(d.name.getText(), d.initializer);
    }
  }
  for (const s of sf.statements) {
    if (!ts.isExportAssignment(s)) continue;
    const e = strip(s.expression);
    if (isFunction(e)) main = e;
    else if (functions.has(e.getText())) main = functions.get(e.getText());
    else if (imports.has(e.getText())) alias = imports.get(e.getText());
  }
  if (alias) return { kind: "alias", sf, target: resolveImport(alias, file) };
  if (!main?.body) return { kind: "unknown", sf };

  const companies = new Set();
  (function find(n) {
    if (ts.isVariableDeclaration(n) && n.initializer && ts.isIdentifier(n.name) && COMPANY_LOOKUPS.test(calleeOf(strip(n.initializer)))) companies.add(n.name.text);
    ts.forEachChild(n, find);
  })(sf);

  /** Every place under `node` that loads or passes on data, following calls to the file's own functions. */
  const sourcesIn = (root, seen = new Set()) => {
    const found = [];
    const add = (node, why) => found.push({ node, why });
    (function walk(n) {
      if (ts.isTypeNode(n)) return;
      if (ts.isCallExpression(n)) {
        const name = calleeOf(n);
        const lookup = COMPANY_LOOKUPS.test(name);
        if (/^prisma\.|^\(prisma/.test(name) && !lookup) add(n, name);
        else if (name === "fetch") add(n, "fetch");
        else if (functions.has(name) && !seen.has(name)) {
          if (sourcesIn(functions.get(name), new Set([...seen, name])).length) add(n, `${name}()`);
        } else if (imports.has(name) && !HARMLESS_CALLS.has(name) && !lookup && ts.isAwaitExpression(n.parent)) add(n, `${name}()`);
      } else if (ts.isAwaitExpression(n)) {
        const inner = strip(n.expression);
        const name = calleeOf(inner);
        const reads = /^(props\.)?(params|searchParams)$/.test(inner.getText());
        if (!reads && !HARMLESS_CALLS.has(name) && !COMPANY_LOOKUPS.test(name) && !functions.has(name)) add(n, `await ${(name || inner.getText()).slice(0, 40)}`);
      } else if (ts.isIdentifier(n) && companies.has(n.text)) {
        const p = n.parent;
        const declares = (ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isPropertyAssignment(p) || ts.isJsxAttribute(p) || ts.isBindingElement(p)) && p.name === n;
        const isField = ts.isPropertyAccessExpression(p) && p.name === n;
        let outer = p;
        while (ts.isAsExpression(outer) || ts.isParenthesizedExpression(outer) || ts.isNonNullExpression(outer)) outer = outer.parent;
        const field = ts.isPropertyAccessExpression(outer) ? outer.name.text : null;
        const tested = ts.isPrefixUnaryExpression(p) || (ts.isIfStatement(p) && p.expression === n) || (ts.isConditionalExpression(p) && p.condition === n) || (ts.isBinaryExpression(p) && p.left === n && p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken);
        const other = ts.isBinaryExpression(outer) && outer.operatorToken.kind === ts.SyntaxKind.EqualsToken ? strip(p === outer && outer.left === n ? outer.right : outer.left) : null;
        const assigned = !!other && ts.isIdentifier(other) && companies.has(other.text);
        const guards = ts.isCallExpression(p) && calleeOf(p) === GUARD;
        if (!declares && !isField && !tested && !assigned && !guards && !PLAIN_COMPANY_FIELDS.has(field)) add(n, `${n.text}${field ? "." + field : " as a whole"}`);
      } else if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && imports.has(n.tagName.getText())) {
        const child = resolveImport(imports.get(n.tagName.getText()), file);
        if (child && loadsItself(child)) add(n, `<${n.tagName.getText()}>`);
      }
      ts.forEachChild(n, walk);
    })(root);
    return found;
  };
  const sources = sourcesIn(main);
  const metadata = functions.get("generateMetadata");
  return { kind: sources.length ? "data" : "plain", sf, main, functions, companies, sources, metadata, metadataSources: metadata ? sourcesIn(metadata) : [] };
}

/** What is wrong with a page, in words. Empty when it keeps the rule. */
function problemsOf(file, text) {
  const page = readPage(file, text);
  const at = (node) => `line ${page.sf.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
  if (page.kind === "unknown") return { page, problems: ["its default export was not understood; export a function"] };
  if (page.kind !== "data" && page.kind !== "plain") return { page, problems: [] };
  const problems = [];
  const within = (node) => {
    for (let n = node.parent; n && n !== page.main; n = n.parent) if (ts.isTryStatement(n) || isFunction(n) || ts.isIfStatement(n)) return ts.isTryStatement(n) ? "a try block, which swallows the redirect" : "a branch, so some requests skip it";
    return null;
  };
  const guards = [];
  (function find(n) {
    if (ts.isCallExpression(n) && calleeOf(n) === GUARD) guards.push(n);
    ts.forEachChild(n, find);
  })(page.main);
  const guard = guards[0];
  if (page.kind === "data" && !guard) problems.push(`loads data (${[...new Set(page.sources.map((s) => s.why))].slice(0, 3).join(", ")}) without calling ${GUARD}`);
  if (guard) {
    page.guard = guard;
    const route = routeOf(file);
    if (!ts.isAwaitExpression(guard.parent)) problems.push(`${at(guard)}: ${GUARD} is not awaited`);
    const early = page.sources.find((s) => s.node.getStart() < guard.getStart());
    if (early) problems.push(`${at(early.node)}: ${early.why} runs before ${GUARD}`);
    const inside = route ? within(guard) : null;
    if (inside) problems.push(`${at(guard)}: ${GUARD} is inside ${inside}`);
    const given = guard.arguments[1];
    if (route && (!given || !ts.isStringLiteralLike(given) || given.text !== route)) problems.push(`${at(guard)}: ${GUARD} must name this page, "${route}"`);
  }
  // The title is sent as well.
  if (page.metadataSources.length && !/requireAdminPage\(|authorizeSchoolDocumentAccess\(/.test(page.metadata.getText())) problems.push(`generateMetadata loads data (${page.metadataSources[0].why}) without checking who is asking`);
  return { page, problems };
}

function listPages(dir = path.join(ROOT, PAGES), out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listPages(p, out);
    else if (/^page\.(tsx?|jsx?)$/.test(e.name)) out.push(p);
  }
  return out;
}

const routeOf = (file) => path.relative(path.join(ROOT, PAGES), path.dirname(file)).split(path.sep).join("/");

function checkAdminPages() {
  const results = listPages().map((file) => ({ file, name: path.relative(ROOT, file).split(path.sep).join("/"), ...problemsOf(file) }));
  // A guarded page that is shown at other addresses names them, so that each address keeps its own permissions.
  for (const r of results) {
    if (r.page.kind !== "alias") continue;
    const target = results.find((t) => t.file === r.page.target);
    if (!target) r.problems.push("shows a page that was not found");
    else if (target.page.guard && !(target.page.guard.arguments[2]?.getText() || "").includes(`"${routeOf(r.file)}"`)) target.problems.push(`${GUARD} must also name "${routeOf(r.file)}", which shows this page`);
  }
  return results;
}

module.exports = { checkAdminPages, problemsOf, readPage, listPages, ROOT, PAGES };

if (require.main === module) {
  const results = checkAdminPages();
  if (process.argv.includes("--list")) for (const r of results) console.log(`${r.page.kind.padEnd(7)} ${r.name}${r.page.kind === "data" ? "  <- " + [...new Set(r.page.sources.map((s) => s.why))].slice(0, 4).join(", ") : ""}`);
  const bad = results.filter((r) => r.problems.length);
  for (const r of bad) console.error(`${r.name}\n  ${r.problems.join("\n  ")}`);
  const count = (k) => results.filter((r) => r.page.kind === k).length;
  console.log(`${results.length} admin pages: ${count("data")} load data, ${count("plain")} do not, ${count("alias")} show another page, ${count("client")} are client components. ${bad.length} to fix.`);
  if (bad.length) process.exit(1);
}
