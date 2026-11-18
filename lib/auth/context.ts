import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  AUTH_HOST,
  HUB_URL,
  PLATFORM_ROOT,
  classifyHost,
  hostFromUrl,
  isStaticallyAllowedReturnHost,
  normalizeHost,
  parseAbsoluteUrl,
} from "./domain";
import {
  AUTH_CONTEXT_COOKIE,
  encodeAuthContext,
  readAuthContextFromCookieHeader,
  cookieOptions,
  type AuthFlowContext,
} from "./context-cookie";

export {
  AUTH_CONTEXT_COOKIE,
  encodeAuthContext,
  decodeAuthContext,
  readAuthContextFromCookieHeader,
  cookieOptions,
  type AuthFlowContext,
} from "./context-cookie";

export async function resolveReturnContext(callbackUrl: string | null | undefined): Promise<AuthFlowContext | null> {
  let url = parseAbsoluteUrl(callbackUrl);
  if (!url) return null;

  // If callbackUrl is a handover URL pointing to auth host, extract the inner target!
  if (normalizeHost(url.hostname) === AUTH_HOST) {
    const innerTarget = url.searchParams.get("target");
    if (innerTarget) {
      const unwrapped = parseAbsoluteUrl(innerTarget);
      if (unwrapped) {
        url = unwrapped;
      }
    }
  }

  if (url.protocol === "salesmanpro:" && url.hostname === "callback") {
    return {
      kind: "hub",
      returnHost: "site.salesmanpro.android",
      returnUrl: url.toString(),
      tenantSlug: null,
      issuedAt: Date.now(),
    };
  }

  const host = normalizeHost(url.hostname);
  if (!host) return null;

  const classified = classifyHost(host);

  // If the target is still the auth host, default to the Hub dashboards
  if (classified.kind === "auth") {
    return {
      kind: "hub",
      returnHost: PLATFORM_ROOT,
      returnUrl: `${HUB_URL}/dashboards`,
      tenantSlug: null,
      issuedAt: Date.now(),
    };
  }

  if (classified.kind === "custom_domain") {
    const allowed = await isAllowedReturnUrl(url.toString());
    if (!allowed) return null;
  } else if (!isStaticallyAllowedReturnHost(host)) {
    return null;
  }

  return {
    kind: classified.kind === "unknown" ? "custom_domain" : classified.kind,
    returnHost: host,
    returnUrl: `${url.origin}${url.pathname === "/signin" || url.pathname === "/signup" ? "/" : url.pathname}${url.search}`,
    tenantSlug: classified.slug,
    issuedAt: Date.now(),
  };
}

export async function applyAuthContextCookie(res: NextResponse, ctx: AuthFlowContext | null) {
  if (!ctx) return res;
  const token = await encodeAuthContext(ctx);
  res.cookies.set(AUTH_CONTEXT_COOKIE, token, cookieOptions());
  return res;
}

export async function attachAuthContextFromRequest(request: NextRequest, res: NextResponse) {
  const callbackUrl =
    request.nextUrl.searchParams.get("callbackUrl") ||
    request.nextUrl.searchParams.get("target");
  const ctx = await resolveReturnContext(callbackUrl);
  if (ctx) await applyAuthContextCookie(res, ctx);
  return ctx;
}

export async function isAllowedReturnUrl(raw: string | null | undefined): Promise<boolean> {
  const url = parseAbsoluteUrl(raw);
  if (!url) return false;

  if (url.protocol === "salesmanpro:" && url.hostname === "callback") {
    return true;
  }

  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    const h = normalizeHost(url.hostname);
    const isLocal =
      h === "localhost" ||
      h === "127.0.0.1" ||
      h.startsWith("192.168.") ||
      h.startsWith("10.") ||
      h.endsWith(".local") ||
      h.endsWith(".home") ||
      h.endsWith(".lan");
    if (!isLocal) {
      return false;
    }
  }

  const host = normalizeHost(url.hostname);
  if (isStaticallyAllowedReturnHost(host)) return true;

  // In Edge runtime (e.g. Next.js middleware), TCP database & Redis sockets are unsupported
  if (process.env.NEXT_RUNTIME === "edge") {
    return false;
  }

  try {
    const { fetchWithCache } = await import(/* webpackIgnore: true */ "../cache");
    const cacheKey = `allowed_return_host:${host}`;

    return await fetchWithCache(
      cacheKey,
      async () => {
        const prisma = (await import(/* webpackIgnore: true */ "../../server/db/prismadb")).default;
        const classified = classifyHost(host);
        const company = await prisma.company.findFirst({
          where: {
            OR: [
              { domain: host },
              { domain: `www.${host}` },
              { domain: url.hostname.toLowerCase() },
              ...(classified.slug ? [{ slug: classified.slug }, { domain: classified.slug }] : []),
            ],
          },
          select: { id: true },
        });
        return !!company;
      },
      { ttlSeconds: 300 },
    );
  } catch {
    return false;
  }
}

export function contextFromHostFallback(host: string): AuthFlowContext {
  const classified = classifyHost(host);
  if (classified.kind === "auth" || classified.kind === "unknown" || !classified.host) {
    return {
      kind: "hub",
      returnHost: PLATFORM_ROOT,
      returnUrl: `${HUB_URL}/dashboards`,
      tenantSlug: null,
      issuedAt: Date.now(),
    };
  }
  return {
    kind: classified.kind,
    returnHost: classified.host,
    returnUrl: classified.kind === "hub" ? HUB_URL : `https://${classified.host}`,
    tenantSlug: classified.slug,
    issuedAt: Date.now(),
  };
}

export function hostFromCallbackParam(callbackUrl?: string | null): string {
  return hostFromUrl(callbackUrl);
}
