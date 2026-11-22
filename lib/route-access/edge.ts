/**
 * lib/route-access/edge.ts
 *
 * Strictly Edge-Runtime safe utilities for middleware.ts.
 * MUST NOT import Node built-ins (fs, path, crypto), Prisma, or Redis.
 */

export const CRITICAL_PUBLIC_PREFIXES = [
  "/signin",
  "/signup",
  "/logout",
  "/verify-email",
  "/unauthorized",
  "/desktop-login",
  "/failure",
  "/redirecting",
  "/offline",
  "/api/auth",
  "/api/register",
  "/api/health",
  "/api/webhooks",
  "/api/pos/mpesa/callback",
  "/api/payments/mpesa/callback",
  "/api/payments/paystack/webhook",
  "/api/payments/stripe/webhook",
  "/api/paymentsv1",
  "/api/paymentsv2",
];

export const CRITICAL_ADMIN_SYSTEM_PREFIXES = [
  "/super-admin/system/route-access",
  "/api/super-admin/route-access",
  "/api/internal/route-access",
];

export function normalizePathnameEdge(rawPathname: string): string {
  if (!rawPathname) return "/";
  let p = rawPathname.trim();
  const qIndex = p.indexOf("?");
  if (qIndex >= 0) p = p.slice(0, qIndex);
  if (!p.startsWith("/")) p = `/${p}`;
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p;
}

export function matchesPrefixEdge(pathname: string, prefix: string): boolean {
  const norm = normalizePathnameEdge(pathname);
  const normPrefix = normalizePathnameEdge(prefix);
  return norm === normPrefix || norm.startsWith(`${normPrefix}/`);
}

/**
 * Returns true if the route is critical authentication, recovery, health,
 * payment webhook, or route-access recovery infrastructure that MUST NEVER
 * be disabled via feature toggles.
 */
export function isCriticalProtectedPath(pathname: string): boolean {
  const norm = normalizePathnameEdge(pathname);
  return (
    CRITICAL_PUBLIC_PREFIXES.some((p) => matchesPrefixEdge(norm, p)) ||
    CRITICAL_ADMIN_SYSTEM_PREFIXES.some((p) => matchesPrefixEdge(norm, p))
  );
}

/**
 * Validates that a query-string handover token resembles an encoded/signed
 * NextAuth JWE/JWT token rather than an attacker passing `?token=1` to bypass
 * middleware authentication.
 */
export function isValidHandoverTokenFormat(rawToken: string | null | undefined): boolean {
  if (!rawToken || typeof rawToken !== "string") return false;
  const trimmed = rawToken.trim();
  // NextAuth JWE tokens have 5 dot-separated base64url segments and length >> 80 chars.
  // Signed JWTs have 3 dot-separated base64url segments and length >= 40 chars.
  if (trimmed.length < 40 || trimmed.length > 8192) return false;
  if (!/^[A-Za-z0-9\-_]+(\.[A-Za-z0-9\-_]+){2,4}$/.test(trimmed)) return false;
  return true;
}

export function isRouteAccessAdminApi(pathname: string): boolean {
  const norm = normalizePathnameEdge(pathname);
  return (
    norm === "/api/super-admin/route-access" ||
    norm.startsWith("/api/super-admin/route-access/")
  );
}
