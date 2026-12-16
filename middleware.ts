import { getToken } from "next-auth/jwt";
import { NextFetchEvent, NextRequest, NextResponse } from "next/server";
import { AUTH_HOST, AUTH_HOSTS, classifyHost, isLocalNetworkHost } from "@/lib/auth/domain";
import { canAccessDashboard } from "@/lib/auth/authorization";
import { attachAuthContextFromRequest } from "@/lib/auth/context";
import { getTrustedHost, getTrustedProtocol } from "@/lib/requestIdentity";
import { resolveDestinationFromToken } from "@/lib/auth/destinationTokenResolver";
import { isRouteAccessAdminApi, isValidHandoverTokenFormat } from "@/lib/route-access/edge";

const PRIMARY_HOST_NAME = process.env.PLATFORM_BASE_DOMAIN || "salesmanpro.store";

function nextWithRouteHeaders(
  request: NextRequest,
  routePathname: string,
  originalPathname: string,
  meta: { host: string; proto: string; requestId: string; hostKind?: string }
) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-route-pathname", routePathname);
  requestHeaders.set("x-original-pathname", originalPathname);
  requestHeaders.set("x-requested-host", meta.host);
  requestHeaders.set("x-forwarded-proto", meta.proto);
  requestHeaders.set("x-request-id", meta.requestId);
  if (meta.hostKind) {
    requestHeaders.set("x-host-kind", meta.hostKind);
  }
  const res = NextResponse.next({
    request: { headers: requestHeaders },
  });
  res.headers.set("x-request-id", meta.requestId);
  return res;
}

export const config = {
  matcher: ["/((?!_next/|.*\\..*).*)"],
};

function tokenCookieName() {
  return process.env.NODE_ENV === "production"
    ? "__Secure-next-auth.session-token"
    : "next-auth.session-token";
}

const PUBLIC_AUTH_PATHS = [
  "/signin",
  "/signup",
  "/verify-email",
  "/unauthorized",
  "/logout",
  "/desktop-login",
  "/api/auth",
  "/api/register",
];

function isPublicAuthPath(pathname: string) {
  return PUBLIC_AUTH_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`) || pathname.startsWith("/api/auth"),
  );
}

const OPERATOR_PREFIXES = [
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

function isOperatorPath(pathname: string) {
  return OPERATOR_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export default async function middleware(
  request: NextRequest,
  ev: NextFetchEvent,
) {
  const url = request.nextUrl.clone();
  const { pathname } = url;
  const userAgent = request.headers.get("user-agent") || "";

  const existingRequestId = request.headers.get("x-request-id");
  const requestId =
    existingRequestId ||
    (typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 16)
      : Math.random().toString(36).slice(2, 14));

  const isDesktop =
    userAgent.includes("SalesmanProDesktop") ||
    userAgent.includes("SalesmanProAndroid");

  const host = getTrustedHost(request);
  const fullHost = request.headers.get("host") || host;
  const proto = getTrustedProtocol(request);
  const isLocalHost =
    isLocalNetworkHost(host) ||
    fullHost.endsWith(":3000") ||
    fullHost.includes("localhost") ||
    fullHost.includes("127.0.0.1");

  if (pathname.startsWith("/signin") || pathname.startsWith("/signup")) {
    const res = nextWithRouteHeaders(request, pathname, pathname, {
      host,
      proto,
      requestId,
      hostKind: classifyHost(host).kind,
    });
    await attachAuthContextFromRequest(request, res);
    return res;
  }

  if (pathname.startsWith("/api/")) {
    const isAdminApi = pathname.startsWith("/api/admin/") || pathname === "/api/admin";
    const isSuperAdminApi = pathname.startsWith("/api/super-admin/") || pathname === "/api/super-admin";
    const isRouteAccessApi = isRouteAccessAdminApi(pathname);

    if ((isAdminApi || isSuperAdminApi) && request.method !== "OPTIONS") {
      const isPublicAdminForm =
        (pathname === "/api/admin/contact" && request.method === "POST") ||
        (pathname === "/api/admin/inquiries" && request.method === "POST") ||
        (pathname === "/api/admin/offers" && request.method === "POST") ||
        (pathname === "/api/admin/showings" && request.method === "POST") ||
        (pathname === "/api/admin/plan" && request.method === "GET") ||
        (pathname === "/api/admin/activities" && request.method === "GET") ||
        (pathname === "/api/admin/activity-types" && request.method === "GET") ||
        (pathname === "/api/admin/activity-attempts" && request.method === "POST");

      if (!isPublicAdminForm) {
        const secret = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
        if (!secret) {
          return NextResponse.json(
            { success: false, error: "Server authentication secret is not configured" },
            { status: 500, headers: { "x-request-id": requestId } },
          );
        }
        {
          let apiToken = await getToken({
            req: request,
            secret,
            cookieName: tokenCookieName(),
          });
          if (!apiToken) {
            apiToken = await getToken({ req: request, secret });
          }

          // Cross-platform parity: allow Authorization: Bearer <JWE> from Desktop & Android
          const authHeader = request.headers.get("authorization");
          if (!apiToken && authHeader?.startsWith("Bearer ")) {
            const rawBearer = authHeader.slice(7).trim();
            if (rawBearer) {
              try {
                const { decode } = await import("next-auth/jwt");
                apiToken = await decode({ token: rawBearer, secret });
              } catch {
                apiToken = null;
              }
            }
          }

          if (!apiToken) {
            return NextResponse.json(
              { success: false, error: "Unauthorized: Valid session required" },
              { status: 401, headers: { "x-request-id": requestId } },
            );
          }

          if (apiToken.isActive === false) {
            return NextResponse.json(
              { success: false, error: "Forbidden: Account is inactive" },
              { status: 403, headers: { "x-request-id": requestId } },
            );
          }

          if (isRouteAccessApi && apiToken.role !== "SUPER_ADMIN") {
            return NextResponse.json(
              { success: false, error: "Forbidden: Platform SUPER_ADMIN access required" },
              { status: 403, headers: { "x-request-id": requestId } },
            );
          }

          if (
            isSuperAdminApi &&
            apiToken.role !== "SUPER_ADMIN" &&
            apiToken.role !== "GHUBA_ADMIN"
          ) {
            return NextResponse.json(
              { success: false, error: "Forbidden: Super Admin access required" },
              { status: 403, headers: { "x-request-id": requestId } },
            );
          }

          if (
            isAdminApi &&
            !canAccessDashboard({
              role: apiToken.role as string,
              companyId: apiToken.companyId as string | undefined,
              emailVerified: apiToken.emailVerified as boolean | null,
              isActive: apiToken.isActive as boolean | null,
              hasTenantAccess: apiToken.hasTenantAccess as boolean | undefined,
            })
          ) {
            return NextResponse.json(
              { success: false, error: "Forbidden: Insufficient permissions" },
              { status: 403, headers: { "x-request-id": requestId } },
            );
          }
        }
      }
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-route-pathname", pathname);
    requestHeaders.set("x-original-pathname", pathname);
    requestHeaders.set("x-requested-host", host);
    requestHeaders.set("x-forwarded-proto", proto);
    requestHeaders.set("x-request-id", requestId);
    requestHeaders.set("x-request-start", Date.now().toString());
    const res = NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
    res.headers.set("x-request-id", requestId);
    return res;
  }

  if (host.startsWith("www.")) {
    return NextResponse.redirect(
      `https://${host.replace("www.", "")}${pathname}${url.search}`,
    );
  }

  if (pathname.startsWith("/agent/") || pathname === "/agent") {
    url.pathname = pathname.replace(/^\/agent(\/|$)/, "/agents$1");
    return NextResponse.redirect(url);
  }

  let session = null;
  const needsToken =
    isDesktop ||
    isOperatorPath(pathname) ||
    (classifyHost(host).kind === "hub" && pathname === "/");

  if (needsToken) {
    session = await getToken({
      req: request,
      secret: process.env.NEXTAUTH_SECRET!,
      cookieName: tokenCookieName(),
    });
  }

  // /desktop-login handling: route authenticated users to their authorized dashboard
  if (pathname === "/desktop-login") {
    if (session) {
      const dest = resolveDestinationFromToken(session);
      return NextResponse.redirect(new URL(dest, request.url));
    }
  }

  const classified = classifyHost(host);
  const isHub = classified.kind === "hub" || isLocalHost || host === AUTH_HOST;

  if (isHub && isOperatorPath(pathname) && !isPublicAuthPath(pathname)) {
    // Only allow genuine formatted handover tokens (never blind bypasses like ?token=1 or on /super-admin)
    const rawHandoverToken =
      url.searchParams.get("auth_token") || url.searchParams.get("token");
    const hasHandoverToken =
      !pathname.startsWith("/super-admin") &&
      isValidHandoverTokenFormat(rawHandoverToken);

    if (!session && !hasHandoverToken) {
      if (isLocalHost && pathname.includes("/website-builder")) {
        return nextWithRouteHeaders(request, pathname, pathname, {
          host,
          proto,
          requestId,
          hostKind: classified.kind,
        });
      }
      if (isLocalHost) {
        const localSignInUrl = new URL("/signin", request.url);
        localSignInUrl.searchParams.set("callbackUrl", request.url);
        return NextResponse.redirect(localSignInUrl);
      }
      const authHost = AUTH_HOST || "auth.salesmanpro.store";
      const authUrl = new URL(`https://${authHost}/signin`);
      const canonicalCallbackUrl = `${proto}://${host}${pathname}${url.search}`;
      authUrl.searchParams.set("callbackUrl", canonicalCallbackUrl);
      return NextResponse.redirect(authUrl);
    }
    if (session) {
      if (session.emailVerified === false) {
        const verifyUrl = new URL("/verify-email", request.url);
        verifyUrl.searchParams.set("email", String(session.email || ""));
        return NextResponse.redirect(verifyUrl);
      }
      if (session.isActive === false) {
        return NextResponse.redirect(new URL("/unauthorized?reason=forbidden", request.url));
      }
      if (
        pathname.startsWith("/super-admin/system/route-access") &&
        session.role !== "SUPER_ADMIN"
      ) {
        return NextResponse.redirect(new URL("/unauthorized?reason=super_admin_required", request.url));
      }
      if (
        pathname.startsWith("/super-admin") &&
        session.role !== "SUPER_ADMIN" &&
        session.role !== "GHUBA_ADMIN"
      ) {
        return NextResponse.redirect(new URL("/unauthorized?reason=forbidden", request.url));
      }
      const sessionRoleUpper = String(session.role || "").toUpperCase();
      const isEducationPortalOnTenantAdmin =
        pathname.startsWith("/admin/") &&
        [
          "STUDENT",
          "JUNIOR",
          "SENIOR",
          "SOPHOMORE",
          "FRESHMAN",
          "PARENT",
          "TEACHER",
          "EDUCATOR",
          "TUTOR",
          "LECTURER",
          "HEADTEACHER",
          "HEAD_TEACHER",
          "PRINCIPAL",
          "HEAD_OF_SCHOOL",
          "SCHOOL_HEAD",
          "SCHOOL_DRIVER",
        ].includes(sessionRoleUpper);
      if (
        !pathname.startsWith("/stores") &&
        !isEducationPortalOnTenantAdmin &&
        !canAccessDashboard({
          role: session.role as string,
          companyId: session.companyId as string | undefined,
          emailVerified: session.emailVerified as boolean | null,
          isActive: session.isActive as boolean | null,
          hasTenantAccess: session.hasTenantAccess as boolean | undefined,
        })
      ) {
        return NextResponse.redirect(new URL("/unauthorized?reason=forbidden", request.url));
      }
    }
  }

  if (
    isHub &&
    pathname === "/" &&
    session &&
    canAccessDashboard({
      role: session.role as string,
      companyId: session.companyId as string | undefined,
      emailVerified: session.emailVerified as boolean | null,
      isActive: session.isActive as boolean | null,
      hasTenantAccess: session.hasTenantAccess as boolean | undefined,
    })
  ) {
    const dest = resolveDestinationFromToken(session);
    return NextResponse.redirect(new URL(dest, request.url));
  }

  if (
    host === PRIMARY_HOST_NAME ||
    host === "salesmanpro.store" || host === "salesmanpro.site" ||
    isLocalHost ||
    AUTH_HOSTS.has(host) ||
    host === AUTH_HOST
  ) {
    return nextWithRouteHeaders(request, pathname, pathname, {
      host,
      proto,
      requestId,
      hostKind: classified.kind,
    });
  }

  // Ghuba Marketplace Domain Handler
  if (classified.kind === "ghuba") {
    // Direct /stores and /store (and /store/:slug) to the public Ghuba store routes
    if (
      pathname === "/stores" ||
      pathname === "/stores/" ||
      pathname === "/store" ||
      pathname === "/store/"
    ) {
      return NextResponse.redirect(new URL("/ghuba/store", request.url));
    }
    if (pathname.startsWith("/store/")) {
      const storeSlug = pathname.replace(/^\/store\//, "");
      return NextResponse.redirect(new URL(`/ghuba/store/${storeSlug}${url.search}`, request.url));
    }
    if (pathname.startsWith("/stores/")) {
      const storeSlug = pathname.replace(/^\/stores\//, "");
      return NextResponse.redirect(new URL(`/ghuba/store/${storeSlug}${url.search}`, request.url));
    }
  }

  if (pathname.startsWith("/signin") || pathname.startsWith("/signup")) {
    return nextWithRouteHeaders(request, pathname, pathname, {
      host,
      proto,
      requestId,
      hostKind: classified.kind,
    });
  }

  if (
    isOperatorPath(pathname) ||
    pathname.startsWith("/school/") ||
    pathname === "/school" ||
    pathname.startsWith("/unauthorized") ||
    pathname.startsWith("/logout")
  ) {
    if (pathname === "/admin" && (host.endsWith(".salesmanpro.store") || host.endsWith(".salesmanpro.site"))) {
      const subdomain = host.replace(/\.salesmanpro\.(store|site)$/, "");
      if (subdomain && subdomain !== "www" && subdomain !== "auth") {
        return NextResponse.redirect(new URL(`/admin/${subdomain}`, request.url));
      }
    }
    if (pathname.startsWith("/stores")) {
      const isRSC =
        url.searchParams.has("_rsc") ||
        request.headers.has("rsc") ||
        request.headers.get("purpose") === "prefetch";
      if (isRSC) {
        return new NextResponse(null, { status: 204 });
      }
      return NextResponse.redirect(
        new URL(`https://${PRIMARY_HOST_NAME}${pathname}${url.search}`),
      );
    }
    if (pathname.startsWith("/dashboards") || pathname === "/admin") {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return nextWithRouteHeaders(request, pathname, pathname, {
      host,
      proto,
      requestId,
      hostKind: classified.kind,
    });
  }

  if (host.endsWith(".salesmanpro.store") || host.endsWith(".salesmanpro.site")) {
    const subdomain = host.replace(/\.salesmanpro\.(store|site)$/, "");
    if (subdomain && subdomain !== "www" && subdomain !== "auth") {
      const originalPathname = pathname;
      if (!pathname.startsWith("/site/")) {
        url.pathname =
          pathname === "/" || pathname === ""
            ? `/site/${subdomain}`
            : `/site/${subdomain}${pathname}`;
      }

      const requestHeaders = new Headers(request.headers);
      requestHeaders.set("x-requested-subdomain", subdomain);
      requestHeaders.set("x-requested-host", host);
      requestHeaders.set("x-route-pathname", url.pathname);
      requestHeaders.set("x-original-pathname", originalPathname);
      requestHeaders.set("x-host-kind", "store_subdomain");
      requestHeaders.set("x-request-id", requestId);

      const res = NextResponse.rewrite(url, {
        request: {
          headers: requestHeaders,
        },
      });
      res.headers.set("x-requested-subdomain", subdomain);
      res.headers.set("x-requested-host", host);
      return res;
    }
  }

  if (
    host &&
    host !== PRIMARY_HOST_NAME &&
    host !== "salesmanpro.store" && host !== "salesmanpro.site" &&
    !host.endsWith(".salesmanpro.store") && !host.endsWith(".salesmanpro.site") &&
    !isLocalHost &&
    !AUTH_HOSTS.has(host) &&
    host !== AUTH_HOST
  ) {
    const normalizedHost = host.replace(/^www\./, "").toLowerCase();
    const originalPathname = pathname;

    if (!pathname.startsWith("/site/")) {
      url.pathname =
        pathname === "/" || pathname === ""
          ? `/site/${normalizedHost}`
          : `/site/${normalizedHost}${pathname}`;
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-requested-host", host);
    requestHeaders.set("x-rewritten-slug", normalizedHost);
    requestHeaders.set("x-route-pathname", url.pathname);
    requestHeaders.set("x-original-pathname", originalPathname);
    requestHeaders.set("x-host-kind", classified.kind);
    requestHeaders.set("x-request-id", requestId);

    const res = NextResponse.rewrite(url, {
      request: {
        headers: requestHeaders,
      },
    });
    res.headers.set("x-requested-host", host);
    res.headers.set("x-rewritten-slug", normalizedHost);
    return res;
  }

  return nextWithRouteHeaders(request, pathname, pathname, {
    host,
    proto,
    requestId,
    hostKind: classified.kind,
  });
}
