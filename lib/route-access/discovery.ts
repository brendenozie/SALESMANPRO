/**
 * lib/route-access/discovery.ts
 *
 * Automated Next.js App Router, Pages Router, API Handler, and Server Action Discovery Engine.
 * Inspects source files via TypeScript AST + static security signal analysis to build
 * the authoritative SalesmanPro route inventory and audit summary.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import ts from "typescript";
import rawFeatureMap from "@/docs/architecture/feature-map.json";
import { isCriticalProtectedPath } from "./criticalRoutes";
import { inferDefaultDependenciesForRoute } from "./dependencies";
import {
  RouteAccessScope,
  RouteAvailabilityStatus,
  RouteClassification,
  RouteEntryType,
  RoutePolicyRecord,
  RouteRiskLevel,
  RuntimeEnvironment,
} from "./types";

const HTTP_METHODS = new Set([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
]);

const SKIP_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  "dist-worker",
  "storage",
]);

const GUEST_CHECKOUT_PAGES = new Set([
  "/site/[slug]/service-provider/checkout",
  "/site/[slug]/bookings/checkout",
  // Short stays can be booked and paid by a guest. A rent invoice asks for its tenant itself.
  "/site/[slug]/propertymanagement/checkout",
  "/site/[slug]/realestate/checkout",
  "/site/[slug]/restaurent/checkout",
  "/site/[slug]/restaurent/checkoutFlow",
  "/site/[slug]/events/checkout/[eventId]",
]);
const PUBLIC_ADMIN_FORM_PATHS = new Set([
  "POST:/api/admin/contact",
  "POST:/api/admin/inquiries",
  "POST:/api/admin/offers",
  "POST:/api/admin/showings",
  "GET:/api/admin/plan",
  "GET:/api/admin/activities",
  "GET:/api/admin/activity-types",
  "POST:/api/admin/activity-attempts",
]);

const MIDDLEWARE_OPERATOR_PREFIXES = [
  "/dashboards",
  "/stores",
  "/admin",
  "/doctor",
  "/clients",
  "/agents",
  "/agent",
  "/users",
  "/super-admin",
];

const MIDDLEWARE_PUBLIC_AUTH_PATHS = [
  "/signin",
  "/signup",
  "/verify-email",
  "/unauthorized",
  "/logout",
  "/desktop-login",
  "/api/auth",
  "/api/register",
];

export interface DuplicateRouteGroup {
  canonicalKey: string;
  routes: Array<{ routeId: string; pathPattern: string; sourceFile: string; reason: string }>;
}

export interface DiscoveryAuditSummary {
  scannedAt: string;
  rootDir: string;
  totals: {
    totalRoutes: number;
    pages: number;
    apiRouteFiles: number;
    apiMethodHandlers: number;
    serverActionFiles: number;
    serverActionHandlers: number;
    layoutsCount: number;
    pagesRouterCount: number;
  };
  byClassification: Record<RouteClassification, number>;
  byType: Record<RouteEntryType, number>;
  byRiskLevel: Record<RouteRiskLevel, number>;
  protectionSummary: {
    protectedCount: number;
    publicCount: number;
    insufficientProtectionCount: number;
    criticalProtectedCount: number;
    withDependenciesCount: number;
    duplicatePolicyGroupCount: number;
  };
  unprotectedFindings: Array<{
    routeId: string;
    pathPattern: string;
    httpMethod: string;
    sourceFile: string;
    issue: string;
    severity: RouteRiskLevel;
  }>;
  inconsistentAuthFindings: Array<{
    routeId: string;
    pathPattern: string;
    httpMethod: string;
    sourceFile: string;
    issue: string;
  }>;
  duplicateRouteGroups: DuplicateRouteGroup[];
  byModule: Record<string, number>;
  byVertical: Record<string, number>;
}

export interface DiscoveryResult {
  entries: RoutePolicyRecord[];
  summary: DiscoveryAuditSummary;
}

function walkFiles(dir: string, acc: string[] = []): string[] {
  if (!fs.existsSync(dir)) return acc;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, acc);
    } else {
      acc.push(full);
    }
  }
  return acc;
}

/**
 * Converts a Next.js App Router file path into a normalized route pattern,
 * stripping route groups `(group)` while preserving `[param]` and `[...catchAll]`.
 */
export function filePathToRoutePattern(relPathFromApp: string): string {
  const norm = relPathFromApp.replace(/\\/g, "/");
  const withoutLeaf = norm.replace(/(?:^|\/)(?:page|route)\.(ts|tsx|js|jsx)$/, "");
  if (!withoutLeaf) return "/";
  const segments = withoutLeaf
    .split("/")
    .filter(Boolean)
    .filter((seg) => !(seg.startsWith("(") && seg.endsWith(")")));
  return "/" + segments.join("/");
}

function extractDynamicSegments(pattern: string): string[] {
  const matches = pattern.match(/\[[^\]]+\]/g);
  return matches ? Array.from(new Set(matches)) : [];
}

function extractExportedHttpMethods(sourceText: string, filePath: string): string[] {
  const sf = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true);
  const methods = new Set<string>();

  for (const stmt of sf.statements) {
    const isExported =
      ts.canHaveModifiers(stmt) &&
      ts.getModifiers(stmt)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

    if (isExported) {
      if (ts.isFunctionDeclaration(stmt) && stmt.name && HTTP_METHODS.has(stmt.name.text)) {
        methods.add(stmt.name.text);
      } else if (ts.isVariableStatement(stmt)) {
        for (const decl of stmt.declarationList.declarations) {
          if (ts.isIdentifier(decl.name) && HTTP_METHODS.has(decl.name.text)) {
            methods.add(decl.name.text);
          }
        }
      }
    }

    if (
      ts.isExportDeclaration(stmt) &&
      stmt.exportClause &&
      ts.isNamedExports(stmt.exportClause)
    ) {
      for (const spec of stmt.exportClause.elements) {
        if (HTTP_METHODS.has(spec.name.text)) {
          methods.add(spec.name.text);
        }
      }
    }
  }

  return methods.size > 0 ? Array.from(methods) : ["GET"];
}

function extractExportedServerActions(sourceText: string, filePath: string): string[] {
  const sf = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true);
  const actions: string[] = [];

  for (const stmt of sf.statements) {
    const isExported =
      ts.canHaveModifiers(stmt) &&
      ts.getModifiers(stmt)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (!isExported) continue;

    if (ts.isFunctionDeclaration(stmt) && stmt.name) {
      actions.push(stmt.name.text);
    } else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) {
          actions.push(decl.name.text);
        }
      }
    }
  }

  return actions;
}

function resolveModuleAndVertical(pattern: string, relSource: string): {
  module: string;
  vertical: string;
} {
  const p = pattern.toLowerCase();
  const segments = p.split("/").filter(Boolean);

  if (p.startsWith("/api/super-admin/") || p.startsWith("/super-admin")) {
    const sub = segments[p.startsWith("/api/") ? 2 : 1] || "overview";
    return { module: `super-admin.${sub}`, vertical: "platform" };
  }
  if (p.startsWith("/api/webhooks")) {
    return { module: "webhooks", vertical: "payments_and_integrations" };
  }
  if (p.startsWith("/api/cron")) {
    return { module: "cron", vertical: "platform" };
  }
  if (p.startsWith("/api/auth") || ["/signin", "/signup", "/verify-email", "/logout", "/desktop-login", "/unauthorized", "/failure", "/redirecting"].includes(p)) {
    return { module: "auth", vertical: "platform" };
  }
  if (p.startsWith("/api/sync")) {
    return { module: "sync", vertical: "mobile_desktop" };
  }
  if (p.startsWith("/api/health") || p.startsWith("/api/internal")) {
    return { module: "observability", vertical: "platform" };
  }
  if (p.includes("ghuba")) {
    return { module: "ghuba", vertical: "marketplace" };
  }
  if (p.includes("/school") || p.startsWith("/api/school") || p.startsWith("/api/teacher") || p.startsWith("/api/student") || p.startsWith("/api/parent") || p.startsWith("/api/lms")) {
    return { module: "education", vertical: "education" };
  }
  if (p.includes("fitness") || p.includes("gym") || p.startsWith("/api/fitness") || p.startsWith("/api/member")) {
    return { module: "fitness", vertical: "fitness" };
  }
  if (p.includes("health") || p.includes("doctor") || p.includes("patient") || p.includes("clinic") || p.includes("prescription")) {
    return { module: "healthcare", vertical: "healthcare" };
  }
  if (p.includes("property") || p.includes("real-estate") || p.includes("realestate") || p.includes("hostel") || p.includes("tenant-lease")) {
    return { module: "property", vertical: "realestate" };
  }
  if (p.includes("restaurant") || p.includes("kds") || p.includes("kitchen") || p.includes("table")) {
    return { module: "restaurant", vertical: "restaurant" };
  }
  if (p.includes("service") || p.includes("booking") || p.includes("job-card") || p.includes("appointment")) {
    return { module: "services", vertical: "services" };
  }
  if (p.includes("pos") || p.includes("cfd")) {
    return { module: "pos", vertical: "commerce" };
  }
  if (p.includes("ai") || p.includes("mascot") || p.includes("creative-studio")) {
    return { module: "ai", vertical: "ai" };
  }
  if (p.includes("whatsapp")) {
    return { module: "whatsapp", vertical: "communication" };
  }
  if (p.includes("etims") || p.includes("kra")) {
    return { module: "etims", vertical: "compliance" };
  }
  if (p.includes("payment") || p.includes("mpesa") || p.includes("paystack") || p.includes("stripe") || p.includes("paypal") || p.includes("pay-link") || p.startsWith("/pay")) {
    return { module: "payments", vertical: "payments" };
  }
  if (p.includes("subscription") || p.includes("billing") || p.includes("pricing")) {
    return { module: "subscriptions", vertical: "platform" };
  }
  if (p.includes("pdf") || p.includes("document")) {
    return { module: "documents", vertical: "productivity" };
  }
  if (p.includes("website-builder")) {
    return { module: "website-builder", vertical: "commerce" };
  }
  if (p.includes("rider") || p.includes("driver") || p.includes("logistics") || p.includes("deliver") || p.includes("transport") || p.includes("dispatch")) {
    return { module: "logistics", vertical: "logistics" };
  }
  if (p.startsWith("/site/") || p.startsWith("/api/site/") || p.startsWith("/api/shop/")) {
    const sub = segments[p.startsWith("/api/") ? 2 : 2] || "storefront";
    return { module: `storefront.${sub}`, vertical: "commerce" };
  }
  if (p.startsWith("/admin/") || p.startsWith("/api/admin/")) {
    const sub = segments[p.startsWith("/api/") ? 2 : 2] || "overview";
    return { module: `admin.${sub}`, vertical: "commerce" };
  }
  if (p.startsWith("/agents/") || p.startsWith("/agent/") || p.startsWith("/api/agent/")) {
    return { module: "agents", vertical: "commerce" };
  }
  if (p.startsWith("/clients/") || p.startsWith("/api/clients/")) {
    return { module: "clients", vertical: "crm" };
  }
  if (relSource.startsWith("actions/") || relSource.startsWith("lib/actions/")) {
    return { module: "server-actions", vertical: "platform" };
  }
  const topSeg = segments[p.startsWith("/api/") ? 1 : 0] || "core";
  return { module: topSeg, vertical: "platform" };
}

function buildHumanName(pattern: string, method: string, routeType: RouteEntryType): string {
  if (routeType === "SERVER_ACTION") {
    return `Action: ${pattern}`;
  }
  const clean = pattern === "/" ? "Platform Home" : pattern.replace(/^\/api\//, "API ").replace(/\//g, " ").trim();
  if (routeType === "API") {
    return `${method} ${pattern}`;
  }
  return clean
    .split(/[\s\-_]+/)
    .filter(Boolean)
    .map((w) => (w.startsWith("[") ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

function extractAuthSignals(sourceText: string, method: string, pattern: string): {
  authMechanisms: string[];
  middlewareProtected: boolean;
  serverProtected: boolean;
  tenantProtected: boolean;
  subscriptionChecked: boolean;
  requiredRoles: string[];
  requiredPlanTier: string | null;
  requiredSubscriptionGate: string | null;
  authSignatureHash: string;
} {
  const authMechanisms: string[] = [];

  const usesWah = /\b(withApiHandler|restaurantApi|withTeacherApi)\b/.test(sourceText);
  const wahDisablesAuth = /requireAuth\s*:\s*false/.test(sourceText);
  const wahDisablesTenant = /requireTenant\s*:\s*false/.test(sourceText);

  if (usesWah && !wahDisablesAuth) authMechanisms.push("withApiHandler(auth)");
  if (usesWah && wahDisablesAuth) authMechanisms.push("withApiHandler(requireAuth:false)");
  if (/\bverifyAuth\b/.test(sourceText)) authMechanisms.push("verifyAuth");
  if (/\bgetAuthSession\b/.test(sourceText)) authMechanisms.push("getAuthSession");
  if (/\bgetServerSession\b/.test(sourceText)) authMechanisms.push("getServerSession");
  if (/\bgetToken\b/.test(sourceText)) authMechanisms.push("getToken");
  if (/\bresolveAIAuth\b/.test(sourceText)) authMechanisms.push("resolveAIAuth");
  if (/\brequireSuperAdmin\b/.test(sourceText)) authMechanisms.push("requireSuperAdmin");
  if (/\bgetPDFSessionIdentity\b/.test(sourceText)) authMechanisms.push("getPDFSessionIdentity");
  if (/\bresolveSchoolActorContext\b/.test(sourceText)) authMechanisms.push("resolveSchoolActorContext");
  if (/\brequireCloudStorageAdmin\b/.test(sourceText)) authMechanisms.push("requireCloudStorageAdmin");
  if (/\brequireStoreQualityAdmin\b/.test(sourceText)) authMechanisms.push("requireStoreQualityAdmin");
  if (/\bMascotContextResolver\b/.test(sourceText)) authMechanisms.push("MascotContextResolver");
  if (/\bverifyOAuthState\b/.test(sourceText)) authMechanisms.push("oauthStateHmac");
  if (/\bresolveAgentContext\b|\bassertAgentRouteAccess\b|\bassertAgentApiAccess\b/.test(sourceText)) {
    authMechanisms.push("agentGuard");
  }
  if (/\bverifyBackupSecret\b/.test(sourceText)) authMechanisms.push("verifyBackupSecret");
  if (/CRON_SECRET|x-cron-secret|HEALTH_CHECK_SECRET/i.test(sourceText)) authMechanisms.push("cronSecret");
  if (/x-device-key|verifyRegisteredDeviceAccess|accessDevice\.findUnique/i.test(sourceText)) authMechanisms.push("deviceAuth");
  if (/createHmac|constructEvent|x-paystack-signature|stripe-signature|x-hub-signature/i.test(sourceText)) {
    authMechanisms.push("webhookSignature");
  }
  if (/requireRouteAccessSuperAdmin|enforceApiRouteAccess|enforcePageRouteAccess|enforceServerActionAccess/.test(sourceText)) {
    authMechanisms.push("routeAccessGuard");
  }

  let middlewareProtected = false;
  if (pattern.startsWith("/api/admin") || pattern.startsWith("/api/super-admin")) {
    const key = `${method}:${pattern}`;
    if (!PUBLIC_ADMIN_FORM_PATHS.has(key) && !pattern.startsWith("/api/admin/db/backup")) {
      middlewareProtected = true;
    }
  } else if (
    MIDDLEWARE_OPERATOR_PREFIXES.some((p) => pattern === p || pattern.startsWith(`${p}/`)) &&
    !MIDDLEWARE_PUBLIC_AUTH_PATHS.some((p) => pattern === p || pattern.startsWith(`${p}/`))
  ) {
    middlewareProtected = true;
  }

  const tenantProtected =
    (usesWah && !wahDisablesTenant && (pattern.startsWith("/api/admin") || /requireTenant\s*:\s*true/.test(sourceText))) ||
    /resolveAuthorizedCompany|authorizeBlogAdmin|canAccessCompanyAdmin|resolveAIAuth|resolveSchoolActorContext|resolveAgentContext|assertAgentApiAccess|MascotContextResolver/.test(
      sourceText
    );

  let requiredPlanTier: string | null = null;
  let requiredSubscriptionGate: string | null = null;
  let subscriptionChecked = false;

  if (/enforceAiStudioAccess/.test(sourceText)) {
    subscriptionChecked = true;
    requiredPlanTier = "Starter Store";
    requiredSubscriptionGate = "aiStudio";
  } else if (/enforceVideoGenerationAccess/.test(sourceText)) {
    subscriptionChecked = true;
    requiredPlanTier = "Business Pro";
    requiredSubscriptionGate = "videoGeneration";
  } else if (/enforceWhatsAppAi/.test(sourceText)) {
    subscriptionChecked = true;
    requiredPlanTier = "Business Pro";
    requiredSubscriptionGate = "whatsAppAi";
  } else if (/isWebsiteOnlyService/.test(sourceText)) {
    // The handler decides per listing: website-only services need no plan.
    subscriptionChecked = true;
  } else if (/enforceMarketplaceAccess|enforceMarketplaceItemLimit/.test(sourceText)) {
    subscriptionChecked = true;
    requiredSubscriptionGate = "marketplace";
  } else if (/enforceFeatureGate|resolveCompanySubscription|enforceStaffLimit|enforceSalesAgentLimit|enforceInvoiceLimit|enforceServiceLimit/.test(sourceText)) {
    subscriptionChecked = true;
  }

  const requiredRoles: string[] = [];
  if (pattern.startsWith("/super-admin") || pattern.startsWith("/api/super-admin")) {
    requiredRoles.push("SUPER_ADMIN");
  } else if (/allowedRoles\s*:\s*\[([^\]]+)\]/.test(sourceText)) {
    const match = sourceText.match(/allowedRoles\s*:\s*\[([^\]]+)\]/);
    if (match?.[1]) {
      const roles = match[1]
        .split(",")
        .map((s) => s.replace(/['"\s]/g, "").toUpperCase())
        .filter(Boolean);
      requiredRoles.push(...roles);
    }
  } else if (pattern.startsWith("/admin/") || pattern.startsWith("/api/admin/")) {
    requiredRoles.push("ADMIN", "SUPER_ADMIN", "MANAGER");
  } else if (pattern.startsWith("/agents/") || pattern.startsWith("/agent/") || pattern.startsWith("/api/agent/")) {
    requiredRoles.push("AGENT", "STAFF", "MANAGER", "ADMIN", "SUPER_ADMIN");
  } else if (pattern.startsWith("/doctor")) {
    requiredRoles.push("DOCTOR", "ADMIN", "SUPER_ADMIN");
  } else if (pattern.startsWith("/patient")) {
    requiredRoles.push("PATIENT", "ADMIN", "SUPER_ADMIN");
  }

  const serverProtected =
    authMechanisms.some((m) => m !== "withApiHandler(requireAuth:false)") ||
    pattern.startsWith("/super-admin") ||
    pattern.startsWith("/admin/") ||
    pattern.startsWith("/agents/") ||
    pattern.startsWith("/dashboards") ||
    pattern.startsWith("/stores") ||
    pattern.startsWith("/doctor") ||
    pattern.startsWith("/patient") ||
    pattern.startsWith("/clients") ||
    pattern.startsWith("/pos") ||
    pattern.startsWith("/school");

  const authSigRaw = JSON.stringify({
    authMechanisms: authMechanisms.sort(),
    tenantProtected,
    subscriptionChecked,
    requiredRoles: Array.from(new Set(requiredRoles)).sort(),
  });
  const authSignatureHash = crypto.createHash("sha256").update(authSigRaw).digest("hex").slice(0, 16);

  return {
    authMechanisms: Array.from(new Set(authMechanisms)),
    middlewareProtected,
    serverProtected,
    tenantProtected,
    subscriptionChecked,
    requiredRoles: Array.from(new Set(requiredRoles)),
    requiredPlanTier,
    requiredSubscriptionGate,
    authSignatureHash,
  };
}

function classifyRoute(params: {
  pattern: string;
  routeType: RouteEntryType;
  method: string;
  serverProtected: boolean;
}): RouteClassification {
  const { pattern, routeType, method, serverProtected } = params;

  if (
    pattern.startsWith("/api/auth") ||
    pattern.startsWith("/api/register") ||
    ["/signin", "/signup", "/verify-email", "/logout", "/desktop-login", "/unauthorized", "/failure", "/redirecting"].some(
      (p) => pattern === p || pattern.startsWith(`${p}/`)
    )
  ) {
    return "AUTH_INFRASTRUCTURE";
  }

  if (
    pattern.startsWith("/api/health") ||
    pattern.startsWith("/api/cron") ||
    pattern.startsWith("/api/webhooks") ||
    pattern.startsWith("/api/internal") ||
    pattern.startsWith("/api/admin/db/backups/cron")
  ) {
    return "INTERNAL_SYSTEM";
  }

  if (
    pattern.startsWith("/api/sync") ||
    pattern.startsWith("/api/devices") ||
    pattern.startsWith("/api/pos/sync") ||
    pattern === "/desktop-login" ||
    pattern === "/offline" ||
    pattern.startsWith("/pos/cfd") ||
    pattern.startsWith("/pos/kds") ||
    pattern.includes("/rider/")
  ) {
    return "MOBILE_DESKTOP";
  }

  if (pattern.startsWith("/super-admin") || pattern.startsWith("/api/super-admin")) {
    return "SUPER_ADMIN";
  }

  if (
    pattern.includes("/test") ||
    pattern.includes("/playground") ||
    pattern.includes("/preview") ||
    pattern.includes("/sandbox")
  ) {
    return "DEVELOPMENT_TESTING";
  }

  if (pattern.startsWith("/admin") || pattern.startsWith("/api/admin")) {
    if (PUBLIC_ADMIN_FORM_PATHS.has(`${method}:${pattern}`)) {
      return "PUBLIC";
    }
    return "ADMIN";
  }

  if (
    pattern.startsWith("/site/") ||
    pattern.startsWith("/ghuba") ||
    pattern.startsWith("/api/site/") ||
    pattern.startsWith("/api/shop/") ||
    pattern.startsWith("/api/ghuba/") ||
    pattern === "/" ||
    ["/about", "/pricing", "/careers", "/contact", "/blog", "/help-center", "/terms-of-service", "/privacy-policy", "/ecommerce", "/setup-service", "/verify", "/track"].some(
      (p) => pattern === p || pattern.startsWith(`${p}/`)
    )
  ) {
    // Guests can book a service, order a meal or buy a ticket, as the APIs behind these pages allow.
    if (GUEST_CHECKOUT_PAGES.has(pattern)) return "PUBLIC";
    if (pattern.includes("/checkout") || pattern.includes("/orders") || pattern.includes("/seller") || pattern.includes("/profile") || pattern.includes("/rider")) {
      return routeType === "API" ? "API" : "STORE_TENANT";
    }
    return "PUBLIC";
  }

  if (
    pattern.startsWith("/agents") ||
    pattern.startsWith("/agent") ||
    pattern.startsWith("/clients") ||
    pattern.startsWith("/school") ||
    pattern.startsWith("/stores")
  ) {
    return "STORE_TENANT";
  }

  if (routeType === "API") {
    return "API";
  }

  if (serverProtected || pattern.startsWith("/dashboards") || pattern.startsWith("/doctor") || pattern.startsWith("/patient")) {
    return "AUTHENTICATED_USER";
  }

  return "PUBLIC";
}

function determineRiskAndPolicy(params: {
  pattern: string;
  routeType: RouteEntryType;
  routeClass: RouteClassification;
  method: string;
  serverProtected: boolean;
  middlewareProtected: boolean;
  tenantProtected: boolean;
  isCritical: boolean;
  requiredRoles?: string[];
  authMechanisms?: string[];
}): {
  riskLevel: RouteRiskLevel;
  accessScope: RouteAccessScope;
  recommendedPolicy: string;
  insufficiencyReason: string | null;
} {
  const {
    pattern,
    routeType,
    routeClass,
    method,
    serverProtected,
    middlewareProtected,
    tenantProtected,
    isCritical,
    requiredRoles = [],
    authMechanisms = [],
  } = params;

  const isMutating = ["POST", "PUT", "PATCH", "DELETE", "ACTION"].includes(method);

  if (routeClass === "SUPER_ADMIN") {
    return {
      riskLevel: "CRITICAL",
      accessScope: "SUPER_ADMIN_ONLY",
      recommendedPolicy: "Enforce strict SUPER_ADMIN role + DB verification + audit logging.",
      insufficiencyReason: !serverProtected ? "Super Admin route missing server-side auth guard." : null,
    };
  }

  if (routeClass === "AUTH_INFRASTRUCTURE" || isCritical) {
    return {
      riskLevel: "CRITICAL",
      accessScope: "PUBLIC",
      recommendedPolicy: "Critical infrastructure: ALWAYS ACTIVE, cannot be disabled via toggles.",
      insufficiencyReason: null,
    };
  }

  if (routeClass === "INTERNAL_SYSTEM") {
    return {
      riskLevel: "CRITICAL",
      accessScope: "PUBLIC",
      recommendedPolicy: "Machine-verified via HMAC webhook signature or CRON_SECRET.",
      insufficiencyReason:
        !serverProtected && !pattern.startsWith("/api/health")
          ? "Internal/webhook endpoint missing explicit signature or secret verification signal."
          : null,
    };
  }

  if (routeType === "SERVER_ACTION") {
    return {
      riskLevel: "CRITICAL",
      accessScope: "AUTHENTICATED",
      recommendedPolicy: "Verify NextAuth session, tenant ownership via resolveAuthorizedCompany, and enforceServerActionAccess.",
      insufficiencyReason: !serverProtected
        ? "Server Action lacks explicit session authentication & tenant authorization."
        : null,
    };
  }

  if (routeClass === "ADMIN") {
    const isPlatformAdminOnly =
      requiredRoles.length > 0 &&
      requiredRoles.every((r) => r === "SUPER_ADMIN" || r === "GHUBA_ADMIN");
    const isDeviceScoped =
      authMechanisms.includes("deviceAuth") && authMechanisms.includes("routeAccessGuard");

    return {
      riskLevel: isMutating ? "HIGH" : "MEDIUM",
      accessScope: isPlatformAdminOnly ? "SUPER_ADMIN_ONLY" : "ADMIN_ONLY",
      recommendedPolicy: isPlatformAdminOnly
        ? "Require platform SUPER_ADMIN / GHUBA_ADMIN role + audit logging."
        : "Require authenticated tenant ADMIN/SUPER_ADMIN + authoritative tenant isolation.",
      insufficiencyReason:
        !serverProtected ||
          (routeType === "API" &&
            !tenantProtected &&
            !isPlatformAdminOnly &&
            !isDeviceScoped &&
            !pattern.startsWith("/api/admin/setup"))
          ? "Admin route lacks complete server-side auth or tenant isolation enforcement."
          : null,
    };
  }

  if (routeClass === "STORE_TENANT" || routeClass === "MOBILE_DESKTOP") {
    return {
      riskLevel: isMutating ? "HIGH" : "MEDIUM",
      accessScope: tenantProtected ? "AUTHENTICATED" : "AUTHORIZED_ROLES",
      recommendedPolicy: "Require authenticated user + tenant membership or verified device token.",
      insufficiencyReason:
        !serverProtected && !middlewareProtected && pattern.startsWith("/clients")
          ? "Tenant portal lacks server-side layout session enforcement."
          : null,
    };
  }

  if (routeClass === "API") {
    const sensitivePrefix =
      pattern.startsWith("/api/ai") ||
      pattern.startsWith("/api/pos") ||
      pattern.startsWith("/api/payments") ||
      pattern.startsWith("/api/pdf") ||
      pattern.startsWith("/api/school") ||
      pattern.startsWith("/api/teacher") ||
      pattern.startsWith("/api/social") ||
      pattern.startsWith("/api/whatsapp") ||
      pattern.startsWith("/api/user") ||
      pattern.startsWith("/api/documents") ||
      pattern.startsWith("/api/access");

    return {
      riskLevel: sensitivePrefix && isMutating ? "HIGH" : sensitivePrefix ? "MEDIUM" : "LOW",
      accessScope: serverProtected ? "AUTHENTICATED" : "PUBLIC",
      recommendedPolicy: serverProtected
        ? "Enforce session auth, tenant scope, and Route Access policy check."
        : "Verify whether endpoint should be public or require session authentication.",
      insufficiencyReason:
        sensitivePrefix && !serverProtected
          ? "Sensitive domain API missing detectable server-side auth check."
          : null,
    };
  }

  if (routeClass === "AUTHENTICATED_USER") {
    return {
      riskLevel: "MEDIUM",
      accessScope: "AUTHENTICATED",
      recommendedPolicy: "Require valid session and verify role where appropriate.",
      insufficiencyReason: !serverProtected ? "Authenticated page lacks server-side session check." : null,
    };
  }

  return {
    riskLevel: "LOW",
    accessScope: "PUBLIC",
    recommendedPolicy: "Public discovery/marketing route; fail-open if policy DB unavailable.",
    insufficiencyReason: null,
  };
}

/**
 * Matches discovered route patterns to entries in docs/architecture/feature-map.json
 */
function findMatchingFeatureFlags(pattern: string): string[] {
  const norm = pattern.replace(/\[slug\]/g, "{slug}");
  const features = (rawFeatureMap as any)?.features || [];
  const matches: string[] = [];
  for (const f of features) {
    if (f.adminRoute && (norm === f.adminRoute || norm.startsWith(`${f.adminRoute}/`))) {
      matches.push(f.id);
    } else if (f.agentRoute && (norm === f.agentRoute || norm.startsWith(`${f.agentRoute}/`))) {
      matches.push(f.id);
    } else if (f.api && (norm === f.api || norm.startsWith(`${f.api}/`))) {
      matches.push(f.id);
    }
  }
  return Array.from(new Set(matches));
}

function buildRouteSlugKey(pattern: string): string {
  return pattern
    .replace(/\/site\/\[slug\]/, "")
    .replace(/\/admin\/\[slug\]/, "/admin")
    .replace(/\/agents?\/\[slug\]/, "/agent")
    .replace(/servicepos/g, "service-pos")
    .replace(/\/+/g, "/")
    .toLowerCase();
}

export function discoverApplicationRoutes(rootDir: string = process.cwd()): DiscoveryResult {
  const appDir = path.join(rootDir, "app");
  const pagesDir = path.join(rootDir, "pages");

  const appFiles = walkFiles(appDir);
  const pageFiles = appFiles.filter((f) => /[/\\]page\.(ts|tsx|js|jsx)$/.test(f)).sort();
  const routeFiles = appFiles.filter((f) => /[/\\]route\.(ts|tsx|js|jsx)$/.test(f)).sort();
  const layoutFiles = appFiles.filter((f) => /[/\\]layout\.(ts|tsx|js|jsx)$/.test(f)).sort();
  const pagesRouterFiles = walkFiles(pagesDir);

  // Server action scan across actions/, lib/, app/, components/
  const actionRoots = ["actions", "lib", "app", "components"].map((d) => path.join(rootDir, d));
  const serverActionFiles: string[] = [];
  for (const dir of actionRoots) {
    for (const file of walkFiles(dir)) {
      if (!/\.(ts|tsx|js|jsx)$/.test(file)) continue;
      if (/[/\\]route\.(ts|tsx|js|jsx)$/.test(file)) continue;
      const content = fs.readFileSync(file, "utf8");
      if (/^["']use server["']|^\s*["']use server["']/m.test(content)) {
        serverActionFiles.push(file);
      }
    }
  }

  const entries: RoutePolicyRecord[] = [];
  const unprotectedFindings: DiscoveryAuditSummary["unprotectedFindings"] = [];
  const inconsistentAuthFindings: DiscoveryAuditSummary["inconsistentAuthFindings"] = [];
  const byClass: Record<RouteClassification, number> = {
    PUBLIC: 0,
    AUTHENTICATED_USER: 0,
    STORE_TENANT: 0,
    ADMIN: 0,
    SUPER_ADMIN: 0,
    API: 0,
    INTERNAL_SYSTEM: 0,
    DEVELOPMENT_TESTING: 0,
    MOBILE_DESKTOP: 0,
    AUTH_INFRASTRUCTURE: 0,
  };
  const byType: Record<RouteEntryType, number> = {
    PAGE: 0,
    API: 0,
    SERVER_ACTION: 0,
    INTERNAL: 0,
  };
  const byRiskLevel: Record<RouteRiskLevel, number> = {
    LOW: 0,
    MEDIUM: 0,
    HIGH: 0,
    CRITICAL: 0,
  };
  const byModule: Record<string, number> = {};
  const byVertical: Record<string, number> = {};

  // 1. Discover App Router Pages
  for (const absPath of pageFiles) {
    const relFromRoot = path.relative(rootDir, absPath).replace(/\\/g, "/");
    const relFromApp = path.relative(appDir, absPath).replace(/\\/g, "/");
    const pattern = filePathToRoutePattern(relFromApp);
    const sourceText = fs.readFileSync(absPath, "utf8");
    const { module, vertical } = resolveModuleAndVertical(pattern, relFromRoot);
    const dynamicSegments = extractDynamicSegments(pattern);
    const auth = extractAuthSignals(sourceText, "GET", pattern);
    const isCritical = isCriticalProtectedPath(pattern);
    const routeClass = classifyRoute({
      pattern,
      routeType: "PAGE",
      method: "GET",
      serverProtected: auth.serverProtected,
    });
    const riskInfo = determineRiskAndPolicy({
      pattern,
      routeType: "PAGE",
      routeClass,
      method: "GET",
      serverProtected: auth.serverProtected,
      middlewareProtected: auth.middlewareProtected,
      tenantProtected: auth.tenantProtected,
      isCritical,
    });

    const routeId = `page:${pattern}`;
    const existingFlags = findMatchingFeatureFlags(pattern);
    const deps = inferDefaultDependenciesForRoute(module, pattern);

    const record: RoutePolicyRecord = {
      routeId,
      pathPattern: pattern,
      httpMethod: "GET",
      name: buildHumanName(pattern, "GET", "PAGE"),
      description: `App Router page at ${pattern}`,
      routeType: "PAGE",
      routeClass,
      module,
      vertical,
      sourceFile: relFromRoot,
      isDynamic: dynamicSegments.length > 0,
      dynamicSegments,
      middlewareProtected: auth.middlewareProtected,
      serverProtected: auth.serverProtected,
      existingAuthMechanisms: auth.authMechanisms,
      existingFeatureFlags: existingFlags,
      authSignatureHash: auth.authSignatureHash,
      discoveryState: "SYNCED",
      isOrphaned: false,
      isManaged: true,
      isProtectedCritical: isCritical,
      status: "ACTIVE" as RouteAvailabilityStatus,
      accessScope: riskInfo.accessScope,
      requiredRoles: auth.requiredRoles,
      requiredPermissions: [],
      requiresTenant: pattern.includes("[slug]") || routeClass === "ADMIN" || routeClass === "STORE_TENANT",
      requiredPlanTier: auth.requiredPlanTier,
      requiredSubscriptionGate: auth.requiredSubscriptionGate,
      allowedEnvironments: ["development", "staging", "production"] as RuntimeEnvironment[],
      featureGroup: existingFlags[0] || null,
      linkedFeatureFlagKey: deps[0] || null,
      dependencies: deps,
      rolloutPercentage: 100,
      testStatus: "PASSED",
      approvalStatus: "APPROVED",
      riskLevel: riskInfo.riskLevel,
      recommendedPolicy: riskInfo.recommendedPolicy,
      tags: [routeClass.toLowerCase(), vertical, module],
    };

    entries.push(record);
    byClass[routeClass]++;
    byType.PAGE++;
    byRiskLevel[riskInfo.riskLevel]++;
    byModule[module] = (byModule[module] || 0) + 1;
    byVertical[vertical] = (byVertical[vertical] || 0) + 1;

    if (riskInfo.insufficiencyReason) {
      unprotectedFindings.push({
        routeId,
        pathPattern: pattern,
        httpMethod: "GET",
        sourceFile: relFromRoot,
        issue: riskInfo.insufficiencyReason,
        severity: riskInfo.riskLevel,
      });
    }
  }

  // 2. Discover API Route Handlers (per exported HTTP method)
  let totalApiHandlers = 0;
  for (const absPath of routeFiles) {
    const relFromRoot = path.relative(rootDir, absPath).replace(/\\/g, "/");
    const relFromApp = path.relative(appDir, absPath).replace(/\\/g, "/");
    const pattern = filePathToRoutePattern(relFromApp);
    const sourceText = fs.readFileSync(absPath, "utf8");
    const methods = extractExportedHttpMethods(sourceText, absPath);
    const { module, vertical } = resolveModuleAndVertical(pattern, relFromRoot);
    const dynamicSegments = extractDynamicSegments(pattern);
    const isCritical = isCriticalProtectedPath(pattern);
    const existingFlags = findMatchingFeatureFlags(pattern);
    const deps = inferDefaultDependenciesForRoute(module, pattern);

    const hasMisplacedUseServer = /^["']use server["']/m.test(sourceText);

    for (const method of methods) {
      totalApiHandlers++;
      const auth = extractAuthSignals(sourceText, method, pattern);
      const routeType: RouteEntryType =
        pattern.startsWith("/api/internal") || pattern.startsWith("/api/cron")
          ? "INTERNAL"
          : "API";
      const routeClass = classifyRoute({
        pattern,
        routeType,
        method,
        serverProtected: auth.serverProtected,
      });
      const riskInfo = determineRiskAndPolicy({
        pattern,
        routeType,
        routeClass,
        method,
        serverProtected: auth.serverProtected,
        middlewareProtected: auth.middlewareProtected,
        tenantProtected: auth.tenantProtected,
        isCritical,
        requiredRoles: auth.requiredRoles,
        authMechanisms: auth.authMechanisms,
      });

      const routeId = `api:${method}:${pattern}`;
      const record: RoutePolicyRecord = {
        routeId,
        pathPattern: pattern,
        httpMethod: method,
        name: buildHumanName(pattern, method, routeType),
        description: `API route handler (${method}) for ${pattern}`,
        routeType,
        routeClass,
        module,
        vertical,
        sourceFile: relFromRoot,
        isDynamic: dynamicSegments.length > 0,
        dynamicSegments,
        middlewareProtected: auth.middlewareProtected,
        serverProtected: auth.serverProtected,
        existingAuthMechanisms: auth.authMechanisms,
        existingFeatureFlags: existingFlags,
        authSignatureHash: auth.authSignatureHash,
        discoveryState: "SYNCED",
        isOrphaned: false,
        isManaged: true,
        isProtectedCritical: isCritical,
        status: "ACTIVE",
        accessScope: riskInfo.accessScope,
        requiredRoles: auth.requiredRoles,
        requiredPermissions: [],
        requiresTenant: auth.tenantProtected || pattern.startsWith("/api/admin"),
        requiredPlanTier: auth.requiredPlanTier,
        requiredSubscriptionGate: auth.requiredSubscriptionGate,
        allowedEnvironments: ["development", "staging", "production"],
        featureGroup: existingFlags[0] || null,
        linkedFeatureFlagKey: deps[0] || null,
        dependencies: deps,
        rolloutPercentage: 100,
        testStatus: "PASSED",
        approvalStatus: "APPROVED",
        riskLevel: riskInfo.riskLevel,
        recommendedPolicy: riskInfo.recommendedPolicy,
        tags: [routeClass.toLowerCase(), vertical, module, method.toLowerCase()],
      };

      entries.push(record);
      byClass[routeClass]++;
      byType[routeType]++;
      byRiskLevel[riskInfo.riskLevel]++;
      byModule[module] = (byModule[module] || 0) + 1;
      byVertical[vertical] = (byVertical[vertical] || 0) + 1;

      if (riskInfo.insufficiencyReason) {
        unprotectedFindings.push({
          routeId,
          pathPattern: pattern,
          httpMethod: method,
          sourceFile: relFromRoot,
          issue: riskInfo.insufficiencyReason,
          severity: riskInfo.riskLevel,
        });
      }

      if (hasMisplacedUseServer) {
        inconsistentAuthFindings.push({
          routeId,
          pathPattern: pattern,
          httpMethod: method,
          sourceFile: relFromRoot,
          issue: "API route handler contains misplaced 'use server' directive.",
        });
      }
    }
  }

  // 3. Discover Server Actions ("use server")
  let totalServerActions = 0;
  for (const absPath of serverActionFiles.sort()) {
    const relFromRoot = path.relative(rootDir, absPath).replace(/\\/g, "/");
    const sourceText = fs.readFileSync(absPath, "utf8");
    const actionNames = extractExportedServerActions(sourceText, absPath);
    const actionSlugBase = relFromRoot.replace(/\.(ts|tsx|js|jsx)$/, "");

    for (const actionName of actionNames) {
      totalServerActions++;
      const virtualPath = `/__action/${actionSlugBase}/${actionName}`;
      const routeId = `action:${actionSlugBase.replace(/\//g, ":")}:${actionName}`;
      const { module, vertical } = resolveModuleAndVertical(virtualPath, relFromRoot);
      const auth = extractAuthSignals(sourceText, "ACTION", virtualPath);
      const riskInfo = determineRiskAndPolicy({
        pattern: virtualPath,
        routeType: "SERVER_ACTION",
        routeClass: "STORE_TENANT",
        method: "ACTION",
        serverProtected: auth.serverProtected,
        middlewareProtected: false,
        tenantProtected: auth.tenantProtected,
        isCritical: false,
      });

      const record: RoutePolicyRecord = {
        routeId,
        pathPattern: virtualPath,
        httpMethod: "ACTION",
        name: `Server Action: ${actionName}`,
        description: `Next.js Server Action exported from ${relFromRoot}`,
        routeType: "SERVER_ACTION",
        routeClass: "STORE_TENANT",
        module,
        vertical,
        sourceFile: relFromRoot,
        isDynamic: false,
        dynamicSegments: [],
        middlewareProtected: false,
        serverProtected: auth.serverProtected,
        existingAuthMechanisms: auth.authMechanisms,
        existingFeatureFlags: [],
        authSignatureHash: auth.authSignatureHash,
        discoveryState: "SYNCED",
        isOrphaned: false,
        isManaged: true,
        isProtectedCritical: false,
        status: "ACTIVE",
        accessScope: "AUTHENTICATED",
        requiredRoles: auth.requiredRoles,
        requiredPermissions: [],
        requiresTenant: true,
        requiredPlanTier: auth.requiredPlanTier,
        requiredSubscriptionGate: auth.requiredSubscriptionGate,
        allowedEnvironments: ["development", "staging", "production"],
        featureGroup: null,
        linkedFeatureFlagKey: null,
        dependencies: [],
        rolloutPercentage: 100,
        testStatus: "PASSED",
        approvalStatus: "APPROVED",
        riskLevel: riskInfo.riskLevel,
        recommendedPolicy: riskInfo.recommendedPolicy,
        tags: ["server-action", module, vertical],
      };

      entries.push(record);
      byClass.STORE_TENANT++;
      byType.SERVER_ACTION++;
      byRiskLevel[riskInfo.riskLevel]++;
      byModule[module] = (byModule[module] || 0) + 1;
      byVertical[vertical] = (byVertical[vertical] || 0) + 1;

      if (riskInfo.insufficiencyReason) {
        unprotectedFindings.push({
          routeId,
          pathPattern: virtualPath,
          httpMethod: "ACTION",
          sourceFile: relFromRoot,
          issue: riskInfo.insufficiencyReason,
          severity: riskInfo.riskLevel,
        });
      }
    }
  }

  // Detect duplicate/legacy route pairs (e.g. /agent/* vs /agents/*, /service-pos vs /servicepos, /ghuba vs /site/[slug]/ghuba)
  const slugMap = new Map<string, Array<{ routeId: string; pathPattern: string; sourceFile: string; reason: string }>>();
  for (const e of entries) {
    if (e.routeType !== "PAGE") continue;
    const key = buildRouteSlugKey(e.pathPattern);
    if (!slugMap.has(key)) slugMap.set(key, []);
    let reason = "Overlapping normalized path";
    if (e.pathPattern.startsWith("/agent/")) reason = "Legacy /agent/* alias duplicated by /agents/*";
    else if (e.pathPattern.includes("servicepos")) reason = "Alias spelling (/servicepos vs /service-pos)";
    else if (e.pathPattern.startsWith("/site/[slug]/ghuba")) reason = "Tenant-rewritten Ghuba mirror of /ghuba/*";
    slugMap.get(key)!.push({
      routeId: e.routeId,
      pathPattern: e.pathPattern,
      sourceFile: e.sourceFile,
      reason,
    });
  }

  const duplicateRouteGroups: DuplicateRouteGroup[] = [];
  for (const [canonicalKey, list] of slugMap.entries()) {
    const distinctPaths = new Set(list.map((i) => i.pathPattern));
    if (distinctPaths.size > 1) {
      duplicateRouteGroups.push({ canonicalKey, routes: list });
    }
  }

  const protectedCount = entries.filter((e) => e.serverProtected || e.middlewareProtected).length;
  const publicCount = entries.filter((e) => e.routeClass === "PUBLIC").length;
  const criticalProtectedCount = entries.filter((e) => e.isProtectedCritical).length;
  const withDependenciesCount = entries.filter((e) => e.dependencies.length > 0).length;

  const summary: DiscoveryAuditSummary = {
    scannedAt: new Date().toISOString(),
    rootDir,
    totals: {
      totalRoutes: entries.length,
      pages: pageFiles.length,
      apiRouteFiles: routeFiles.length,
      apiMethodHandlers: totalApiHandlers,
      serverActionFiles: serverActionFiles.length,
      serverActionHandlers: totalServerActions,
      layoutsCount: layoutFiles.length,
      pagesRouterCount: pagesRouterFiles.length,
    },
    byClassification: byClass,
    byType,
    byRiskLevel,
    protectionSummary: {
      protectedCount,
      publicCount,
      insufficientProtectionCount: unprotectedFindings.length,
      criticalProtectedCount,
      withDependenciesCount,
      duplicatePolicyGroupCount: duplicateRouteGroups.length,
    },
    unprotectedFindings,
    inconsistentAuthFindings,
    duplicateRouteGroups,
    byModule,
    byVertical,
  };

  return { entries, summary };
}
