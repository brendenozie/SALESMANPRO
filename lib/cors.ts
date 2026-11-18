/**
 * lib/cors.ts
 *
 * Dynamic Multi-Tenant CORS Resolver for SalesmanPro.
 *
 * Replaces static wildcard ("*") CORS headers with dynamic origin resolution:
 * 1. Platform Native Domains (salesmanpro.store, salesmanpro.site, tulivuapps.com)
 * 2. Platform Subdomains (*.salesmanpro.store, *.salesmanpro.site)
 * 3. Auth and Marketplace Hubs (auth.salesmanpro.store, ghuba.shop)
 * 4. Local Development / Private Network Hosts (localhost, 127.0.0.1, 192.168.*)
 * 5. Native / Mobile App Webview Origins (capacitor://localhost, ionic://localhost, app://)
 * 6. Dynamic Tenant Custom Domains (cached lookup via findCompanyCached)
 *
 * Supports Access-Control-Allow-Credentials: true (strictly forbidden with wildcard "*").
 */

import { classifyHost, isLocalNetworkHost, normalizeHost } from "@/lib/auth/domain";
import { findCompanyCached } from "@/lib/company-fetcher";

const CORS_ALLOWED_METHODS = "GET, POST, PUT, DELETE, PATCH, OPTIONS";
const CORS_ALLOWED_HEADERS =
  "Content-Type, Authorization, cache-control, x-api-key, X-Requested-With, x-request-id, idempotency-key, x-idempotency-key";
const CORS_MAX_AGE = "86400"; // 24 hours preflight caching

// Fast in-memory TTL cache for tenant custom domain origin checks (5 minute TTL)
const originCache = new Map<string, { allowed: boolean; expiresAt: number }>();
const ORIGIN_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_ORIGIN_CACHE_SIZE = 5_000;

export async function isAllowedOrigin(origin: string | null | undefined): Promise<boolean> {
  if (!origin) return false;

  let hostname = "";
  try {
    const url = new URL(origin);
    // Allow native mobile app webview schemes
    if (url.protocol === "capacitor:" || url.protocol === "ionic:" || url.protocol === "app:") {
      return true;
    }
    hostname = url.hostname;
  } catch {
    return false;
  }

  const cleanHost = normalizeHost(hostname);
  if (!cleanHost) return false;

  // 1. Fast path: check in-memory cache
  const cached = originCache.get(cleanHost);
  const now = Date.now();
  if (cached && cached.expiresAt > now) {
    return cached.allowed;
  }

  // 2. Local network & development origins
  if (isLocalNetworkHost(cleanHost)) {
    cacheOrigin(cleanHost, true);
    return true;
  }

  // 3. Classify host (Hub, Auth, Ghuba, Store Subdomains)
  const classification = classifyHost(cleanHost);
  if (
    classification.kind === "hub" ||
    classification.kind === "auth" ||
    classification.kind === "ghuba" ||
    classification.kind === "store_subdomain"
  ) {
    cacheOrigin(cleanHost, true);
    return true;
  }

  // 4. Dynamic Tenant Custom Domain check (with strict 800ms fail-closed timeout)
  if (classification.kind === "custom_domain") {
    try {
      const companyPromise = findCompanyCached(cleanHost, "lean");
      const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 800));
      const company = await Promise.race([companyPromise, timeoutPromise]);
      const isRegistered = !!company;
      cacheOrigin(cleanHost, isRegistered);
      return isRegistered;
    } catch {
      return false;
    }
  }

  cacheOrigin(cleanHost, false);
  return false;
}

function cacheOrigin(host: string, allowed: boolean) {
  if (originCache.size >= MAX_ORIGIN_CACHE_SIZE) {
    const firstKeys = Array.from(originCache.keys()).slice(0, 500);
    for (const k of firstKeys) originCache.delete(k);
  }
  originCache.set(host, {
    allowed,
    expiresAt: Date.now() + ORIGIN_CACHE_TTL_MS,
  });
}

/**
 * Resolves CORS headers dynamically for a given request.
 */
export async function resolveCorsHeaders(
  request: Request,
  extraHeaders: Record<string, string> = {}
): Promise<Record<string, string>> {
  const origin = request.headers.get("origin");

  // If no origin (e.g. same-origin, curl, server-to-server), return standard base headers
  if (!origin) {
    return {
      "Access-Control-Allow-Methods": CORS_ALLOWED_METHODS,
      "Access-Control-Allow-Headers": CORS_ALLOWED_HEADERS,
      ...extraHeaders,
    };
  }

  const allowed = await isAllowedOrigin(origin);
  if (!allowed) {
    return {
      Vary: "Origin",
      ...extraHeaders,
    };
  }

  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": CORS_ALLOWED_METHODS,
    "Access-Control-Allow-Headers": CORS_ALLOWED_HEADERS,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Max-Age": CORS_MAX_AGE,
    Vary: "Origin",
    ...extraHeaders,
  };
}

/**
 * Synchronous origin check against in-memory cache and native platform rules.
 */
export function isAllowedOriginSync(origin: string | null | undefined): boolean {
  if (!origin) return false;

  let hostname = "";
  try {
    const url = new URL(origin);
    if (url.protocol === "capacitor:" || url.protocol === "ionic:" || url.protocol === "app:") {
      return true;
    }
    hostname = url.hostname;
  } catch {
    return false;
  }

  const cleanHost = normalizeHost(hostname);
  if (!cleanHost) return false;

  const cached = originCache.get(cleanHost);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.allowed;
  }

  if (isLocalNetworkHost(cleanHost)) {
    cacheOrigin(cleanHost, true);
    return true;
  }

  const classification = classifyHost(cleanHost);
  if (
    classification.kind === "hub" ||
    classification.kind === "auth" ||
    classification.kind === "ghuba" ||
    classification.kind === "store_subdomain"
  ) {
    cacheOrigin(cleanHost, true);
    return true;
  }

  return false;
}

/**
 * Fast synchronous CORS header builder for standalone route handlers.
 */
export function getCorsHeaders(
  req?: Request | null,
  extraHeaders: Record<string, string> = {},
  allowedMethods: string = CORS_ALLOWED_METHODS,
): Record<string, string> {
  const origin = req?.headers?.get?.("origin");
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": allowedMethods,
    "Access-Control-Allow-Headers": CORS_ALLOWED_HEADERS,
    "Access-Control-Max-Age": CORS_MAX_AGE,
    ...extraHeaders,
  };

  if (origin && isAllowedOriginSync(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Credentials"] = "true";
    headers["Vary"] = "Origin";
  }

  return headers;
}

