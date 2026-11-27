import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopUiRoot = path.resolve(__dirname, "..");
const salesManRoot = path.resolve(desktopUiRoot, "..");
const adminRoot = path.join(salesManRoot, "app", "admin", "[slug]");
const appTsxPath = path.join(desktopUiRoot, "src", "App.tsx");
const outputPath = path.join(desktopUiRoot, "src", "pages", "GeneratedAdminRoutes.tsx");

function walkPages(dir, relBase = "") {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      out.push(...walkPages(full, rel));
    } else if (entry.name === "page.tsx") {
      out.push({ route: relBase || "/", file: full });
    }
  }
  return out;
}

function toRouterSubPath(route) {
  return route
    .split("/")
    .map((seg) => {
      if (seg.startsWith("[...") && seg.endsWith("]")) return "*";
      if (seg.startsWith("[") && seg.endsWith("]")) return `:${seg.slice(1, -1)}`;
      return seg;
    })
    .join("/");
}

function toImportAlias(absFile) {
  let rel = path.relative(salesManRoot, absFile).replace(/\\/g, "/");
  rel = rel.replace(/\.(tsx|ts|jsx|js)$/, "");
  return `@/${rel}`;
}

function resolveFileCandidate(basePathNoExt) {
  const candidates = [
    basePathNoExt,
    `${basePathNoExt}.tsx`,
    `${basePathNoExt}.ts`,
    path.join(basePathNoExt, "index.tsx"),
    path.join(basePathNoExt, "index.ts"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

function resolveImportToFile(fromFile, modSpecifier) {
  const dir = path.dirname(fromFile);
  let target;
  if (modSpecifier.startsWith("@/")) {
    target = path.join(salesManRoot, modSpecifier.slice(2));
  } else if (modSpecifier.startsWith("./") || modSpecifier.startsWith("../")) {
    target = path.resolve(dir, modSpecifier);
  } else {
    return null;
  }
  return resolveFileCandidate(target);
}

function isClientFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return false;
  const src = fs.readFileSync(filePath, "utf8");
  const head = src.slice(0, 400);
  if (/^\s*['"]use client['"]/m.test(head)) return true;
  // Also allow local UI components (e.g. *Client*.tsx) that don't import server-only modules
  const base = path.basename(filePath);
  if (/\.tsx$/i.test(base) && base !== "page.tsx" && base !== "layout.tsx") {
    const hasServerImport = /from\s+['"](@\/server\/|@prisma\/client|next\/headers|fs|path|child_process)/.test(src);
    if (!hasServerImport && /export\s+(default\s+)?/.test(src)) return true;
  }
  return false;
}

const SPECIAL_ROUTE_COMPONENTS = {
  "properties-faqs": { importPath: "./RealSpecialPages", exportName: "PropertiesFaqsDesktopPage" },
  "properties-media": { importPath: "./RealSpecialPages", exportName: "PropertiesMediaDesktopPage" },
  "properties-testimonials": { importPath: "./RealSpecialPages", exportName: "PropertiesTestimonialsDesktopPage" },
  "student-id/[studentId]": { importPath: "./RealSpecialPages", exportName: "StudentIdCardDesktopPage" },
};

function resolvePageTarget(pageFile, route, depth = 0) {
  if (depth > 4) return null;
  if (SPECIAL_ROUTE_COMPONENTS[route]) {
    return { kind: "component", ...SPECIAL_ROUTE_COMPONENTS[route], filePath: null };
  }

  const src = fs.readFileSync(pageFile, "utf8");

  // 1. Direct client page
  if (isClientFile(pageFile)) {
    return { kind: "component", importPath: toImportAlias(pageFile), exportName: "default", filePath: pageFile };
  }

  // 2. Re-export page: export { default } from "../whatsapp/page";
  const reexportMatch = src.match(/export\s+\{\s*default\s*\}\s+from\s+['"]([^'"]+)['"]/);
  if (reexportMatch) {
    const targetFile = resolveImportToFile(pageFile, reexportMatch[1]);
    if (targetFile) {
      const sub = resolvePageTarget(targetFile, "", depth + 1);
      if (sub) return sub;
    }
  }

  // 3. Pure server redirect() page (no JSX component tags other than maybe Redirect)
  const jsxTags = [...src.matchAll(/<([A-Z][A-Za-z0-9_]*)\b/g)].map((m) => m[1]);
  const nonHtmlJsx = jsxTags.filter((t) => !["Link", "Suspense", "Fragment"].includes(t));
  if (/redirect\s*\(/.test(src) && nonHtmlJsx.length === 0) {
    const redirMatch = src.match(/redirect\((`[^`]+`|['"][^'"]+['"])\)/);
    if (redirMatch) {
      let rawTarget = redirMatch[1].slice(1, -1);
      // Normalize `/admin/${slug}/foo` or `/admin/${target}/foo` -> `foo` (relative subroute under /admin/:slug/)
      rawTarget = rawTarget.replace(/^\/admin\/\$\{[^}]+\}\/?/, "");
      return { kind: "redirect", target: rawTarget };
    }
  }

  // 4. Parse imports in server page.tsx
  const imports = [];
  for (const m of src.matchAll(/import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g)) {
    const spec = m[1].trim();
    const mod = m[2];
    const resolved = resolveImportToFile(pageFile, mod);
    if (!resolved) continue;

    // Default import
    const defMatch = spec.match(/^([A-Za-z_][A-Za-z0-9_]*)/);
    if (defMatch) {
      imports.push({ localName: defMatch[1], exportName: "default", resolved });
    }
    // Named imports
    const namedMatch = spec.match(/\{([^}]+)\}/);
    if (namedMatch) {
      for (const part of namedMatch[1].split(",")) {
        const clean = part.trim().replace(/^type\s+/, "");
        if (!clean) continue;
        const asMatch = clean.match(/^(\w+)\s+as\s+(\w+)$/);
        if (asMatch) {
          imports.push({ localName: asMatch[2], exportName: asMatch[1], resolved });
        } else {
          imports.push({ localName: clean, exportName: clean, resolved });
        }
      }
    }
  }

  // First try any imported JSX component that is a client component
  for (const tag of nonHtmlJsx) {
    const imp = imports.find((i) => i.localName === tag);
    if (!imp) continue;
    if (isClientFile(imp.resolved)) {
      return {
        kind: "component",
        importPath: toImportAlias(imp.resolved),
        exportName: imp.exportName,
        filePath: imp.resolved,
      };
    }
    // If server page imports another page.tsx component (e.g. fitness-pos -> ../service-pos/page)
    if (path.basename(imp.resolved) === "page.tsx") {
      const sub = resolvePageTarget(imp.resolved, "", depth + 1);
      if (sub) return sub;
    }
  }

  // Fallback: any imported client component even if JSX scan missed it
  for (const imp of imports) {
    if (isClientFile(imp.resolved)) {
      return {
        kind: "component",
        importPath: toImportAlias(imp.resolved),
        exportName: imp.exportName,
        filePath: imp.resolved,
      };
    }
    if (path.basename(imp.resolved) === "page.tsx") {
      const sub = resolvePageTarget(imp.resolved, "", depth + 1);
      if (sub) return sub;
    }
  }

  return null;
}

function analyzeComponentProps(filePath) {
  const arrayProps = new Set();
  const objectProps = new Set();
  if (!filePath || !fs.existsSync(filePath)) {
    return { arrayProps: [], objectProps: [] };
  }
  const src = fs.readFileSync(filePath, "utf8");

  // Extract from top-level Props interfaces/types
  const propBlocks = [...src.matchAll(/(?:interface|type)\s+\w*Props\w*\s*(?:=\s*)?\{([\s\S]*?)\n\}/g)];
  for (const block of propBlocks) {
    for (const line of block[1].split("\n")) {
      const m = line.trim().match(/^(\w+)\??\s*:\s*(.+)$/);
      if (!m) continue;
      const name = m[1];
      const typ = m[2];
      if (/\[\]|Array</.test(typ)) arrayProps.add(name);
      else if (/^\{/.test(typ) || /(Summary|Stats|Metrics|Charts|Pagination|Data|Company|Store|Config|Settings|Profile|Record)/i.test(typ)) {
        if (!/=>/.test(typ) && !/^(string|number|boolean)\b/.test(typ)) objectProps.add(name);
      }
    }
  }

  // Heuristic on destructured props inside export component parameters
  const paramMatch = src.match(/export\s+(?:default\s+)?function\s+\w+\s*\(\s*\{([\s\S]{0,600}?)\}/) ||
    src.match(/(?:const|function)\s+\w+(?:\s*:\s*React\.FC[^=]*)?\s*=\s*\(\s*\{([\s\S]{0,600}?)\}/);
  if (paramMatch) {
    for (const raw of paramMatch[1].split(/[,;\n]/)) {
      const clean = raw.trim().split("=")[0].split(":")[0].trim();
      if (!/^\w+$/.test(clean)) continue;
      if (/^(initial|all)?[A-Z]?\w*(Items|List|Data|Students|Teachers|Educators|Orders|Products|Customers|Clients|Consumers|Categories|Invoices|Payments|Transactions|Records|Logs|Users|Staff|Services|Bookings|Appointments|Rooms|Units|Properties|Tenants|Classes|Classrooms|Courses|Exams|Events|Tasks|Alerts|Notifications|Messages|Campaigns|Posts|Articles|Blogs|Vehicles|Drivers|Routes|Leads|Tickets|Plans|Roles|Permissions|Departments|Levels|Parents|Children|Members|Reviews|Documents|Sessions|Tables|Recipes|Queues|Modules|Lessons|Grades|Years|Terms|Structures|FeeItems|Reports|Vendors|Suppliers|Expenses|Assets|Quotes|Quotations|Analytics|Projects|Contracts|Disputes|Workflows|Approvals|Connections|Integrations|Jobs|JobCards|Forms|Templates|Tags|Branches|Stores|Warehouses|Locations|DriversList|MenuItems)$/i.test(clean)) {
        if (!arrayProps.has(clean) && !objectProps.has(clean)) arrayProps.add(clean);
      } else if (/^(initial)?(Summary|Stats|Metrics|Charts|Pagination|Config|Settings|CompanyInfo|Company|Store|Profile|Filter|Filters|Counts|Overview)$/i.test(clean)) {
        if (!arrayProps.has(clean)) objectProps.add(clean);
      }
    }
  }

  return {
    arrayProps: [...arrayProps],
    objectProps: [...objectProps],
  };
}

// 1. Collect routes already mounted manually in App.tsx
const appTsx = fs.readFileSync(appTsxPath, "utf8");
const alreadyMounted = new Set(
  [...appTsx.matchAll(/path="\/admin\/:slug\/([^"*]+)"/g)].map((m) =>
    m[1].replace(/:([^/]+)/g, "[$1]")
  )
);

// 2. Discover all routes under app/admin/[slug]
const allPages = walkPages(adminRoot)
  .filter((p) => p.route !== "/")
  .sort((a, b) => a.route.localeCompare(b.route));

const remaining = allPages.filter((p) => !alreadyMounted.has(p.route));

const routeEntries = [];
const unresolved = [];

for (const item of remaining) {
  const target = resolvePageTarget(item.file, item.route);
  if (!target) {
    unresolved.push(item.route);
    continue;
  }
  const routerSubPath = toRouterSubPath(item.route);
  if (target.kind === "redirect") {
    routeEntries.push({
      kind: "redirect",
      rawRoute: item.route,
      routerSubPath,
      target: toRouterSubPath(target.target),
    });
  } else {
    const propsInfo = analyzeComponentProps(target.filePath);
    routeEntries.push({
      kind: "component",
      rawRoute: item.route,
      routerSubPath,
      importPath: target.importPath,
      exportName: target.exportName,
      arrayProps: propsInfo.arrayProps,
      objectProps: propsInfo.objectProps,
    });
  }
}

// Deduplicate lazy factories by (importPath + exportName)
const factoryKeyToVar = new Map();
const factoryDeclarations = [];
for (const entry of routeEntries) {
  if (entry.kind !== "component") continue;
  const key = `${entry.importPath}::${entry.exportName}`;
  if (!factoryKeyToVar.has(key)) {
    const varName = `LazyMod_${factoryKeyToVar.size}`;
    factoryKeyToVar.set(key, varName);
    if (entry.exportName === "default") {
      factoryDeclarations.push(
        `const ${varName} = React.lazy(() => import(${JSON.stringify(entry.importPath)}));`
      );
    } else {
      factoryDeclarations.push(
        `const ${varName} = React.lazy(() => import(${JSON.stringify(entry.importPath)}).then((m: any) => ({ default: m[${JSON.stringify(entry.exportName)}] || m.default })));`
      );
    }
  }
  entry.lazyVar = factoryKeyToVar.get(key);
}

const tsxLines = `// AUTO-GENERATED by scripts/generate-admin-routes.mjs — DO NOT EDIT MANUALLY
import React, { Suspense } from "react";
import { Navigate, Route, useParams } from "react-router-dom";
import { useRuntime } from "../context/RuntimeContext";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { UnmappedRouteBridge } from "./RealPages";

${factoryDeclarations.join("\n")}

interface HostProps {
  Component: React.LazyExoticComponent<React.ComponentType<any>>;
  arrayProps?: string[];
  objectProps?: string[];
}

function DynamicSlugRedirect({ targetSubPath }: { targetSubPath: string }) {
  const { session } = useRuntime();
  const params = useParams();
  const slug = String(params?.slug || session?.company?.slug || session?.company?.id || "store");
  const clean = targetSubPath.replace(/^\\/+/, "");
  const dest = clean ? \`/admin/\${slug}/\${clean}\` : \`/admin/\${slug}\`;
  return <Navigate to={dest} replace />;
}

function SmartAdminComponentHost({ Component, arrayProps = [], objectProps = [] }: HostProps) {
  const { session } = useRuntime();
  const params = useParams();
  const companyId = session?.company?.id || "store";
  const slug = String(params?.slug || session?.company?.slug || companyId);
  const companyName = session?.company?.name || "SalesmanPro Store";
  const currency = session?.company?.currency || "KES";
  const userId = session?.user?.id || "local_user";
  const userName = session?.user?.name || "Operator";
  const userRole = session?.user?.role || "ADMIN";

  const hydratedProps: Record<string, any> = {
    companyId,
    schoolId: companyId,
    slug,
    companySlug: slug,
    adminSlug: slug,
    schoolSlug: slug,
    companyName,
    currency,
    apiBaseUrl: "/api",
    userId,
    userName,
    userRole,
    currentPage: 1,
    totalPages: 1,
    initialError: null,
    activeAcademicYearId: "",
    activeTermId: "",
    params: Promise.resolve({ slug, ...params }),
  };

  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && !(k in hydratedProps)) {
      hydratedProps[k] = v;
    }
  }

  for (const key of arrayProps) {
    if (!(key in hydratedProps)) {
      hydratedProps[key] = [];
    }
  }

  for (const key of objectProps) {
    if (!(key in hydratedProps)) {
      if (/pagination/i.test(key)) {
        hydratedProps[key] = { page: 1, pageSize: 25, totalCount: 0, totalPages: 1 };
      } else {
        hydratedProps[key] = {};
      }
    }
  }

  return (
    <ErrorBoundary fallback={<UnmappedRouteBridge />}>
      <Suspense
        fallback={
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <div className="animate-spin h-9 w-9 mb-3 rounded-full border-4 border-amber-200/30 border-t-amber-500" />
            <p className="text-xs font-semibold uppercase tracking-wider">Loading SalesmanPro Module...</p>
          </div>
        }
      >
        <Component {...hydratedProps} />
      </Suspense>
    </ErrorBoundary>
  );
}

export function renderGeneratedAdminRoutes() {
  return (
    <>
${routeEntries
  .map((e) => {
    const fullPath = `/admin/:slug/${e.routerSubPath}`;
    if (e.kind === "redirect") {
      return `      <Route path=${JSON.stringify(fullPath)} element={<DynamicSlugRedirect targetSubPath=${JSON.stringify(e.target)} />} />`;
    }
    const arrArg = e.arrayProps.length ? ` arrayProps={${JSON.stringify(e.arrayProps)}}` : "";
    const objArg = e.objectProps.length ? ` objectProps={${JSON.stringify(e.objectProps)}}` : "";
    return `      <Route path=${JSON.stringify(fullPath)} element={<SmartAdminComponentHost Component={${e.lazyVar}}${arrArg}${objArg} />} />`;
  })
  .join("\n")}
    </>
  );
}
`;

fs.writeFileSync(outputPath, tsxLines, "utf8");
console.log(`Total app/admin/[slug]/* routes discovered: ${allPages.length + 1} (incl. /)`);
console.log(`Manually mounted core/Wave-2 routes skipped: ${alreadyMounted.size}`);
console.log(`Generated lazy/redirect routes written: ${routeEntries.length}`);
console.log(`Unique lazy component modules: ${factoryKeyToVar.size}`);
console.log(`Unresolved routes: ${unresolved.length}`, unresolved);
if (unresolved.length > 0) {
  process.exitCode = 1;
}
