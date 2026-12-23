import { verifyAuth, VerifiedUser } from "@/lib/verifyAuth";
import { enforceRateLimit } from "@/lib/hooks/enforceRateLimit";
import { handlePrismaError } from "@/lib/hooks/handlePrismaError";
import { formatResponse } from "@/lib/formatResponse";
import { peekJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import prisma from "@/server/db/prismadb";
import { findForeignRequestId } from "@/lib/auth/tenantRecords";
import {
  acquireIdempotencyLock,
  saveIdempotencyResponse,
  releaseIdempotencyLock,
} from "@/lib/idempotency";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { trackRequest } from "@/lib/observability/tracker";
import { runWithRequestTiming, getAccumulatedDbDuration } from "@/lib/observability/requestTiming";
import { resolveCorsHeaders } from "@/lib/cors";
import { enforceApiRouteAccess } from "@/lib/route-access/enforcement";
import {
  AuthorizationContext,
  PermissionId,
  canAccessStore,
  hasAllPermissions,
  hasAnyPermission,
  resolveAuthorizationContext,
} from "@/lib/rbac";

export type HandlerContext = {
  params: any;
  user?: VerifiedUser;
  companyId?: string;
  requestId?: string;
  authContext?: AuthorizationContext;
  permissions?: PermissionId[];
  assignedLocationIds?: string[];
  accessScope?: string;
};

export type HandlerFn = (
  request: any,
  context: HandlerContext,
  routeContext?: any,
) => Promise<Response>;

export interface ApiHandlerOptions {
  requireAuth?: boolean;
  requireTenant?: boolean; // When true, validates tenant ownership, refuses the store's customers and injects context.companyId
  requireRateLimit?: boolean;
  requireIdempotency?: boolean; // When true, mandates Idempotency-Key header on mutations
  allowedRoles?: string[]; // Optional: Restrict access to specific roles
  roles?: string[]; // Alias for allowedRoles
  requiredPermissions?: PermissionId[]; // User must hold at least one of these permissions (owners & SUPER_ADMIN pass)
  requireAllPermissions?: PermissionId[]; // User must hold all of these permissions (owners & SUPER_ADMIN pass)
  /**
   * Request fields that name a record, and the model each belongs to, e.g. { id: "course", educatorIds: "educator" }.
   * Checked in the path, query and body: an id outside the authorized company gets 404 before the handler runs.
   */
  companyRecords?: Record<string, string | string[]>;
  /**
   * Take the company from the `slug` in the path, query or body (a slug or an id) instead of the caller's default one.
   * The caller must be allowed into that company, and their permissions are the ones they hold there.
   */
  companyFromSlug?: boolean;
  requireStoreScope?: boolean; // When true, validates locationId/branchId/storeLocationId against staff assigned locations
  timeoutMs?: number; // Optional request timeout (default: 15,000ms)
  routeAccess?: {
    routeId?: string;
    requiredFeatureFlag?: string;
    skipPolicyCheck?: boolean;
  };
}

/* -----------------------------------------
   Attach Correlation ID, Server-Timing & Headers
------------------------------------------ */
function applyHeadersAndTiming(
  response: Response,
  durationMs: number,
  requestId: string,
  extraHeaders: Record<string, string> = {},
) {
  Object.entries(extraHeaders).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  response.headers.set("Server-Timing", `total;dur=${durationMs.toFixed(1)}`);
  response.headers.set("x-request-id", requestId);
  return response;
}

/* -----------------------------------------
          MAIN HANDLER WRAPPER
------------------------------------------ */
export function withApiHandler(
  handler: HandlerFn,
  options: ApiHandlerOptions = {
    requireAuth: true,
    requireRateLimit: true,
    allowedRoles: [],
    timeoutMs: 15_000,
  },
): HandlerFn {
  const timeoutMs = options.timeoutMs ?? 15_000;

  return async (request: Request, context: HandlerContext = { params: {} }) => {
    return runWithRequestTiming(async () => {
      const startTime = Date.now();
      const url = new URL(request.url);
      const requestPath = url.pathname;
      let authDurationMs: number | undefined;

      const requestId =
        request.headers.get("x-request-id") ||
        `req_${crypto.randomUUID().replace(/-/g, "")}`;

      context.requestId = requestId;

      const idempotencyKey =
        request.headers.get("idempotency-key") ||
        request.headers.get("x-idempotency-key");

      let lockAcquired = false;
      let lockTenantScope = "global";

      const sendResponse = async (
        response: Response,
        durationMs: number,
        reqId: string = requestId,
        extraHeaders: Record<string, string> = {},
        errorObj?: any,
      ) => {
        if (request.method !== "OPTIONS" && !requestPath.startsWith("/api/super-admin/observability")) {
          try {
            trackRequest({
              requestId: reqId,
              method: request.method,
              route: requestPath,
              statusCode: response.status,
              durationMs,
              authDurationMs,
              dbDurationMs: getAccumulatedDbDuration(),
              hostname: url.hostname,
              tenantId: context.companyId,
              userRole: context.user?.role,
              ip: request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || undefined,
              userAgent: request.headers.get("user-agent") || undefined,
              errorMessage: errorObj?.message,
              errorStack: errorObj?.stack,
            });
          } catch { }
        }
        const corsHeaders = await resolveCorsHeaders(request);
        return applyHeadersAndTiming(response, durationMs, reqId, {
          ...corsHeaders,
          ...extraHeaders,
        });
      };

      try {
        // --- OPTIONS (preflight) ---
        if (request.method === "OPTIONS") {
          const corsHeaders = await resolveCorsHeaders(request);
          const origin = request.headers.get("origin");
          // Preflight fails closed with 403 if an untrusted Origin attempts cross-origin preflight
          const status = origin && !corsHeaders["Access-Control-Allow-Origin"] ? 403 : 204;
          return applyHeadersAndTiming(
            new Response(null, { status }),
            0,
            requestId,
            corsHeaders,
          );
        }

        const isAdminRoute =
          requestPath.startsWith("/api/admin") ||
          requestPath.startsWith("/api/super-admin");

        const shouldRequireAuth =
          options.requireAuth ?? (isAdminRoute ? true : true);

        // --- Auth ---
        if (shouldRequireAuth) {
          const authStart = Date.now();
          const auth = await verifyAuth(request);
          authDurationMs = Date.now() - authStart;

          if (!auth.success || !auth.user) {
            return sendResponse(
              formatResponse(
                false,
                null,
                auth.error || "Unauthorized: No valid session found",
                401,
                undefined,
                requestId,
              ),
              Date.now() - startTime,
              requestId,
            );
          }

          context = { ...context, user: auth.user };
        }

        // --- Rate Limiting (user-aware when authenticated) ---
        if (options.requireRateLimit !== false) {
          const limitResponse = enforceRateLimit(request, context.user?.id);
          if (limitResponse) {
            return sendResponse(
              limitResponse,
              Date.now() - startTime,
              requestId,
            );
          }
        }

        // --- Role-based Access Control ---
        const effectiveAllowedRoles = options.allowedRoles ?? options.roles;
        if (effectiveAllowedRoles && effectiveAllowedRoles.length > 0) {
          const userRole = context.user?.role?.toLowerCase();
          const allowedRolesLower = effectiveAllowedRoles.map((role) =>
            role.toLowerCase(),
          );

          if (!userRole || !allowedRolesLower.includes(userRole)) {
            return sendResponse(
              formatResponse(
                false,
                null,
                "Forbidden: Insufficient role permissions",
                403,
                undefined,
                requestId,
              ),
              Date.now() - startTime,
              requestId,
            );
          }
        } else if (
          shouldRequireAuth &&
          requestPath.startsWith("/api/admin") &&
          context.user
        ) {
          const { canAccessDashboard, isConsumerOnlyAccount } = await import(
            "@/lib/auth/authorization"
          );
          if (
            !canAccessDashboard(context.user) ||
            isConsumerOnlyAccount(context.user)
          ) {
            return sendResponse(
              formatResponse(
                false,
                null,
                "Forbidden: Insufficient role permissions for administrative access",
                403,
                undefined,
                requestId,
              ),
              Date.now() - startTime,
              requestId,
            );
          }
        }

        // --- Tenant Isolation Resolution ---
        const shouldRequireTenant =
          options.requireTenant ??
          (requestPath.startsWith("/api/admin") &&
            !requestPath.startsWith("/api/admin/setup"));

        if (shouldRequireTenant && context.user) {
          const queryCompanyId =
            url.searchParams.get("companyId") ||
            request.headers.get("x-company-id");

          let bodyCompanyId: string | undefined;
          let bodySlug: string | undefined;
          const contentType = request.headers.get("content-type") || "";
          if (
            (request.method === "POST" ||
              request.method === "PUT" ||
              request.method === "PATCH" ||
              request.method === "DELETE") &&
            contentType.includes("application/json")
          ) {
            try {
              const clonedBody = await peekJsonBody(request);
              if (options.companyFromSlug && typeof clonedBody?.slug === "string") bodySlug = clonedBody.slug;
              // With companyFromSlug, storeId names a branch.
              const rawBodyCompany =
                clonedBody?.companyId ?? (options.companyFromSlug ? undefined : clonedBody?.storeId);
              if (typeof rawBodyCompany === "string" && rawBodyCompany.trim()) {
                bodyCompanyId = rawBodyCompany.trim();
              }
            } catch {
              // Invalid JSON will be handled by downstream route handler
            }
          }

          if (queryCompanyId && bodyCompanyId && queryCompanyId.trim() !== bodyCompanyId) {
            return sendResponse(
              formatResponse(
                false,
                null,
                "Forbidden: Conflicting tenant companyId between query and request body",
                403,
                undefined,
                requestId,
              ),
              Date.now() - startTime,
              requestId,
            );
          }

          let slugCompanyId: string | undefined;
          if (options.companyFromSlug) {
            const params = await context.params;
            const slug = String(params?.slug || url.searchParams.get("slug") || bodySlug || "").trim();
            if (slug) {
              const company = await prisma.company.findFirst({
                where: isValidObjectId(slug) ? { OR: [{ id: slug }, { slug }] } : { slug },
                select: { id: true },
              });
              const named = queryCompanyId?.trim() || bodyCompanyId;
              if (!company || (named && named !== company.id)) {
                return sendResponse(
                  formatResponse(false, null, company ? "Forbidden: Tenant access denied" : "Company not found", company ? 403 : 404, undefined, requestId),
                  Date.now() - startTime,
                  requestId,
                );
              }
              slugCompanyId = company.id;
            }
          }

          const requestedCompanyId = slugCompanyId || queryCompanyId?.trim() || bodyCompanyId;
          const tenantResolution = await resolveAuthorizedCompany(
            context.user,
            requestedCompanyId,
          );

          if (!tenantResolution.authorized) {
            return sendResponse(
              formatResponse(
                false,
                null,
                tenantResolution.error || "Forbidden: Tenant access denied",
                tenantResolution.status || 403,
                undefined,
                requestId,
              ),
              Date.now() - startTime,
              requestId,
            );
          }

          context.companyId = tenantResolution.companyId;
        }

        // --- Centralized RBAC, Live Status / Revocation & Store Scope Enforcement ---
        if (shouldRequireAuth && context.user) {
          const authCtx = await resolveAuthorizationContext(
            context.user as any,
            context.companyId || (context.user.companyId as string | undefined),
          );

          if (!authCtx.authorized) {
            return sendResponse(
              formatResponse(
                false,
                null,
                authCtx.reason || "Forbidden: Account or staff authorization revoked",
                authCtx.httpStatus || 403,
                undefined,
                requestId,
              ),
              Date.now() - startTime,
              requestId,
            );
          }

          // Customers are linked to their store too. The admin API and routes that act for a store are for the people who run it.
          if (authCtx.isCustomer && (shouldRequireTenant || requestPath.startsWith("/api/admin"))) {
            return sendResponse(
              formatResponse(false, null, "Forbidden: Insufficient role permissions for administrative access", 403, undefined, requestId),
              Date.now() - startTime,
              requestId,
            );
          }

          context.authContext = authCtx;
          context.permissions = authCtx.permissions;
          context.assignedLocationIds = authCtx.assignedLocationIds;
          context.accessScope = authCtx.accessScope;

          if (options.requiredPermissions && options.requiredPermissions.length > 0) {
            if (!hasAnyPermission(authCtx, options.requiredPermissions)) {
              return sendResponse(
                formatResponse(
                  false,
                  null,
                  `Forbidden: Missing required permission (${options.requiredPermissions.join(" or ")})`,
                  403,
                  undefined,
                  requestId,
                ),
                Date.now() - startTime,
                requestId,
              );
            }
          }

          if (options.requireAllPermissions && options.requireAllPermissions.length > 0) {
            if (!hasAllPermissions(authCtx, options.requireAllPermissions)) {
              return sendResponse(
                formatResponse(
                  false,
                  null,
                  `Forbidden: Missing required permissions (${options.requireAllPermissions.join(", ")})`,
                  403,
                  undefined,
                  requestId,
                ),
                Date.now() - startTime,
                requestId,
              );
            }
          }

          if (options.requireStoreScope) {
            let requestedLocationId =
              url.searchParams.get("locationId") ||
              url.searchParams.get("branchId") ||
              url.searchParams.get("storeLocationId") ||
              request.headers.get("x-location-id") ||
              request.headers.get("x-branch-id") ||
              request.headers.get("x-store-id") ||
              undefined;

            const contentType = request.headers.get("content-type") || "";
            if (
              !requestedLocationId &&
              (request.method === "POST" || request.method === "PUT" || request.method === "PATCH") &&
              contentType.includes("application/json")
            ) {
              try {
                const cloned = await peekJsonBody(request);
                requestedLocationId =
                  cloned?.locationId || cloned?.branchId || cloned?.storeLocationId || undefined;
              } catch { }
            }

            if (requestedLocationId && !canAccessStore(authCtx, requestedLocationId)) {
              return sendResponse(
                formatResponse(
                  false,
                  null,
                  "Forbidden: You are not assigned to the requested store/branch location",
                  403,
                  undefined,
                  requestId,
                ),
                Date.now() - startTime,
                requestId,
              );
            }
          }
        }

        // --- Centralized Route & Feature Access Enforcement ---
        if (!options.routeAccess?.skipPolicyCheck) {
          const unverifiedTenantHint =
            url.searchParams.get("companyId") ||
            request.headers.get("x-company-id") ||
            undefined;
          const accessDenial = await enforceApiRouteAccess(request, {
            pathname: requestPath,
            method: request.method,
            user: context.user
              ? ({ ...context.user, permissions: context.permissions || [] } as any)
              : undefined,
            authoritativeCompanyId:
              context.companyId ||
              (shouldRequireTenant ? undefined : (context.user?.companyId as string | undefined)),
            unverifiedCompanyId: unverifiedTenantHint,
            routeId: options.routeAccess?.routeId,
            requiredFeatureFlag: options.routeAccess?.requiredFeatureFlag,
            requestId,
          });
          if (accessDenial) {
            return sendResponse(
              accessDenial,
              Date.now() - startTime,
              requestId,
            );
          }
        }

        // --- Idempotency Guard (for Mutations) ---
        const isMutation =
          request.method === "POST" ||
          request.method === "PUT" ||
          request.method === "PATCH";

        if (options.requireIdempotency && !idempotencyKey && isMutation) {
          return sendResponse(
            formatResponse(
              false,
              null,
              "Idempotency-Key header is required for this mutation.",
              400,
              undefined,
              requestId,
            ),
            Date.now() - startTime,
            requestId,
          );
        }

        if (idempotencyKey && isMutation) {
          lockTenantScope =
            context.companyId || context.user?.id || "global";

          const lockResult = await acquireIdempotencyLock(
            idempotencyKey,
            lockTenantScope,
          );

          if (lockResult.state === "COMPLETED") {
            return sendResponse(
              NextResponse.json(lockResult.response.body, {
                status: lockResult.response.status,
              }),
              Date.now() - startTime,
              requestId,
              { "x-idempotent-replay": "true" },
            );
          }

          if (lockResult.state === "IN_FLIGHT") {
            return sendResponse(
              formatResponse(
                false,
                null,
                "A request with this idempotency key is currently processing. Please retry shortly.",
                409,
                undefined,
                requestId,
              ),
              Date.now() - startTime,
              requestId,
            );
          }

          lockAcquired = true;
        }

        // --- Contextual Params ---
        if (!context.params) {
          context.params = {};
        } else if (typeof context.params?.then === "function" || context.params instanceof Promise) {
          context.params = await context.params;
        }

        // --- Ensure JSON Content-Type for non-GET requests ---
        if (
          request.method !== "GET" &&
          request.method !== "DELETE" &&
          request.method !== "OPTIONS"
        ) {
          const contentType = request.headers.get("Content-Type");
          if (!contentType || !contentType.includes("application/json")) {
            return sendResponse(
              formatResponse(
                false,
                null,
                "Content-Type must be application/json",
                415,
                undefined,
                requestId,
              ),
              Date.now() - startTime,
              requestId,
            );
          }
        }

        // --- Handle Query Parameters ---
        const queryParams: Record<string, string> = {};
        url.searchParams.forEach((value, key) => {
          queryParams[key] = value;
        });
        context.params = { ...context.params, ...queryParams };

        // --- Record ids must belong to the authorized company ---
        if (options.companyRecords && !context.authContext?.isSuperAdmin) {
          const hasBody =
            request.method !== "GET" && (request.headers.get("content-type") || "").includes("application/json");
          const body = hasBody ? await peekJsonBody(request).catch(() => null) : null;
          const foreign = await findForeignRequestId(context.companyId, options.companyRecords, [context.params, body]);
          if (foreign) {
            if (lockAcquired && idempotencyKey) await releaseIdempotencyLock(idempotencyKey, lockTenantScope);
            return sendResponse(
              formatResponse(false, null, `Record not found (${foreign})`, 404, undefined, requestId),
              Date.now() - startTime,
              requestId,
            );
          }
        }

        // --- Execute Handler with Timeout Protection ---
        let timeoutId: NodeJS.Timeout | null = null;
        const timeoutPromise = new Promise<Response>((_, reject) => {
          timeoutId = setTimeout(() => {
            reject(new Error(`API_TIMEOUT_${timeoutMs}MS`));
          }, timeoutMs);
        });

        const handlerPromise = handler(request, context, {
          params: Promise.resolve(context.params),
        });

        const response = await Promise.race([handlerPromise, timeoutPromise]);
        if (timeoutId) clearTimeout(timeoutId);

        // If mutation was successful and used idempotency key, cache the response for replays
        if (lockAcquired && idempotencyKey && response.status < 400) {
          try {
            const cloned = response.clone();
            const responseBody = await cloned.json();
            await saveIdempotencyResponse(
              idempotencyKey,
              lockTenantScope,
              response.status,
              responseBody,
            );
          } catch { }
        }

        const duration = Date.now() - startTime;
        if (duration > 500 && process.env.NODE_ENV !== "production") {
          console.warn(
            `[SLOW_API_ROUTE][${requestId}] ${request.method} ${requestPath} completed in ${duration}ms (status: ${response.status})`,
          );
        }

        return sendResponse(response, duration, requestId);
      } catch (error: any) {
        if (lockAcquired && idempotencyKey) {
          await releaseIdempotencyLock(idempotencyKey, lockTenantScope);
        }

        const duration = Date.now() - startTime;
        if (error?.message?.startsWith("API_TIMEOUT")) {
          console.error(
            `[API_TIMEOUT][${requestId}] ${request.method} ${requestPath} exceeded ${timeoutMs}ms limit`,
          );
          return sendResponse(
            formatResponse(
              false,
              null,
              "Request timed out. Downstream operations took too long.",
              504,
              undefined,
              requestId,
            ),
            duration,
            requestId,
            {},
            error,
          );
        }
        return sendResponse(
          handlePrismaError(error, requestId),
          duration,
          requestId,
          {},
          error,
        );
      }
    });
  };
}
