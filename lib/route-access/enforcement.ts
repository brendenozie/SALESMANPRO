/**
 * lib/route-access/enforcement.ts
 *
 * Server-Side Enforcement Integration Helpers for:
 * 1. API Route Handlers (withApiHandler & custom API auth helpers)
 * 2. Next.js App Router Layouts & Pages (Server Components)
 * 3. Next.js Server Actions ("use server")
 *
 * Produces consistent, non-leaking error responses and redirects.
 */

import { redirect } from "next/navigation";
import { formatResponse } from "@/lib/formatResponse";
import { evaluateFeatureFlag, evaluateRouteAccess } from "./evaluator";
import { DenialReasonCode, EvaluationContext, EvaluationDecision } from "./types";

function reasonCodeToRedirectSlug(code: DenialReasonCode): string {
  switch (code) {
    case "ROUTE_DISABLED":
      return "route_disabled";
    case "DEVELOPMENT_ACCESS_DENIED":
      return "development_access_denied";
    case "FEATURE_UNAVAILABLE":
      return "feature_unavailable";
    case "TENANT_NOT_ELIGIBLE":
    case "TENANT_SPOOFING_DETECTED":
      return "tenant_not_eligible";
    case "DEPENDENCY_UNAVAILABLE":
      return "dependency_unavailable";
    case "SUBSCRIPTION_REQUIRED":
      return "subscription_required";
    case "ENVIRONMENT_RESTRICTED":
      return "environment_restricted";
    case "ACCESS_EXPIRED":
      return "access_expired";
    case "POLICY_UNAVAILABLE":
      return "policy_unavailable";
    default:
      return "forbidden";
  }
}

/**
 * Evaluates an API request and returns a standardized NextResponse if denied,
 * or `null` if permitted.
 * Never leaks internal policy structure or debugging traces to clients.
 */
export async function enforceApiRouteAccess(
  request: Request,
  opts: {
    pathname: string;
    method?: string;
    user?: EvaluationContext["user"];
    authoritativeCompanyId?: string | null;
    unverifiedCompanyId?: string | null;
    companyOwnerId?: string | null;
    routeId?: string;
    requiredFeatureFlag?: string;
    requestId?: string;
  }
): Promise<Response | null> {
  const url = new URL(request.url);
  const clientSuppliedCompanyId =
    opts.unverifiedCompanyId ??
    url.searchParams.get("companyId") ??
    request.headers.get("x-company-id") ??
    undefined;

  const decision = await evaluateRouteAccess({
    pathname: opts.pathname,
    httpMethod: opts.method || request.method || "GET",
    routeId: opts.routeId,
    requiredFeatureFlag: opts.requiredFeatureFlag,
    user: opts.user,
    authoritativeCompanyId: opts.authoritativeCompanyId,
    unverifiedCompanyId: clientSuppliedCompanyId,
    companyOwnerId: opts.companyOwnerId,
    host: request.headers.get("x-requested-host") || request.headers.get("host"),
    requestId: opts.requestId,
  });

  if (decision.allowed) {
    return null;
  }

  return formatResponse(
    false,
    null,
    {
      code: decision.code,
      message: decision.publicMessage,
    },
    decision.httpStatus,
    undefined,
    opts.requestId
  );
}

/**
 * Enforces Route & Feature Access inside Next.js App Router Server Layouts & Pages.
 * Redirects unauthenticated users to /signin and denied users to /unauthorized?reason=...
 */
export async function enforcePageRouteAccess(
  opts: Omit<EvaluationContext, "httpMethod">
): Promise<EvaluationDecision> {
  const decision = await evaluateRouteAccess({
    ...opts,
    httpMethod: "GET",
  });

  if (decision.allowed) {
    return decision;
  }

  if (decision.code === "UNAUTHORIZED") {
    const callback = encodeURIComponent(opts.pathname || "/");
    redirect(`/signin?callbackUrl=${callback}`);
  }

  const slug = reasonCodeToRedirectSlug(decision.code);
  redirect(`/unauthorized?reason=${encodeURIComponent(slug)}`);
}

/**
 * Enforces Route & Feature Access inside Next.js Server Actions ("use server").
 * Returns `{ allowed: true }` or `{ allowed: false, code, error }`.
 */
export async function enforceServerActionAccess(opts: {
  actionId: string;
  pathname?: string;
  requiredFeatureFlag?: string;
  user?: EvaluationContext["user"];
  authoritativeCompanyId?: string | null;
  unverifiedCompanyId?: string | null;
  companyOwnerId?: string | null;
}): Promise<
  | { allowed: true; decision: EvaluationDecision }
  | { allowed: false; code: DenialReasonCode; error: string; status: number }
> {
  const decision = await evaluateRouteAccess({
    pathname: opts.pathname || `/__action/${opts.actionId}`,
    httpMethod: "ACTION",
    routeId: opts.actionId,
    requiredFeatureFlag: opts.requiredFeatureFlag,
    user: opts.user,
    authoritativeCompanyId: opts.authoritativeCompanyId,
    unverifiedCompanyId: opts.unverifiedCompanyId,
    companyOwnerId: opts.companyOwnerId,
  });

  if (!decision.allowed) {
    return {
      allowed: false,
      code: decision.code,
      error: decision.publicMessage,
      status: decision.httpStatus,
    };
  }

  return { allowed: true, decision };
}

/**
 * Convenience helper for UI / API capability checking decoupled from routes.
 */
export async function isFeatureEnabledForContext(
  flagKey: string,
  context: Omit<EvaluationContext, "pathname">
): Promise<boolean> {
  const decision = await evaluateFeatureFlag(flagKey, context);
  return decision.allowed;
}
