/**
 * lib/route-access/evaluator.ts
 *
 * Centralized 12-Step Policy Evaluation Engine for Routes & Feature Flags.
 *
 * Evaluation Sequence:
 * 1.  Identify Route (or Feature Flag) & check Critical Protected Route Safeguard
 * 2.  Resolve Runtime Environment
 * 3.  Evaluate Global Route Availability (ACTIVE / DEVELOPMENT / TESTING / RESTRICTED / DISABLED)
 * 4.  Resolve Authentication & Account Validity
 * 5.  Resolve Effective User Role & Permissions
 * 6.  Resolve Authoritative Tenant/Store Context & Detect Tenant Spoofing
 * 7.  Evaluate Store Eligibility & Super Admin-Owned Store Policy
 * 8.  Evaluate Route/Feature/Module Whitelist Rules & Rollout Percentage
 * 9.  Evaluate Transitive Module & Feature Dependencies
 * 10. Evaluate Subscription & Existing Plan Entitlements
 * 11. Evaluate Temporary Access Expiration
 * 12. Permit or Deny (with safe zero-leakage error response + full step trace)
 */

import { matchAdminRoutePolicy, staffMayCallAdminApi } from "../rbac/routePolicies";
import crypto from "node:crypto";
import { canAccessDashboard, isAccountActive, isEmailVerifiedForAccess, normalizeRole } from "@/lib/auth/authorization";
import { isEntitled } from "@/lib/subscriptions/subscription-plans";
import {
  enforceAiStudioAccess,
  enforceFeatureGate,
  enforceMarketplaceAccess,
  enforceVideoGenerationAccess,
  enforceWhatsAppAi,
  resolveCompanySubscription,
} from "@/lib/subscriptions/enforce-limits";
import {
  buildDecisionCacheKey,
  ensureClusterCacheSubscription,
  getCachedDecision,
  getCachedL1Bundle,
  getCachedL2Bundle,
  getClusterPolicyVersion,
  setCachedDecision,
  setCachedL1Bundle,
  setCachedL2Bundle,
} from "./cache";
import {
  getCriticalRouteRule,
  isCriticalAdminControlRoute,
  isCriticalProtectedPath,
  normalizePathnameEdge,
} from "./criticalRoutes";
import { resolveTransitiveDependencies } from "./dependencies";
import { CompiledRouteIndex } from "./matcher";
import {
  DEFAULT_CONFIG,
  getRouteAccessRepository,
  InfrastructureUnavailableError,
  loadStaticBaselineInventory,
} from "./repository";
import {
  DenialReasonCode,
  EvaluationContext,
  EvaluationDecision,
  EvaluationStepTrace,
  FeatureFlagRecord,
  RouteAccessBundle,
  RouteAccessConfigRecord,
  RouteAccessRepository,
  RoutePolicyRecord,
  RuntimeEnvironment,
  TenantWhitelistRecord,
} from "./types";

export function resolveRuntimeEnvironment(explicitEnv?: RuntimeEnvironment): RuntimeEnvironment {
  if (explicitEnv) return explicitEnv;
  const raw = (
    process.env.APP_ENV ||
    process.env.NEXT_PUBLIC_APP_ENV ||
    process.env.VERCEL_ENV ||
    process.env.SENTRY_ENVIRONMENT ||
    process.env.NODE_ENV ||
    "production"
  )
    .trim()
    .toLowerCase();

  if (raw === "development" || raw === "dev" || raw === "local" || raw === "test") {
    return "development";
  }
  if (raw === "staging" || raw === "preview" || raw === "qa") {
    return "staging";
  }
  return "production";
}

function deterministicRolloutBucket(seedKey: string): number {
  const digest = crypto.createHash("sha256").update(seedKey).digest();
  // 0..99 inclusive
  return digest.readUInt16BE(0) % 100;
}

function isExpired(isoString: string | null | undefined, now: Date): boolean {
  if (!isoString) return false;
  const ms = Date.parse(isoString);
  if (Number.isNaN(ms)) return false;
  return now.getTime() > ms;
}

function isBeforeStart(isoString: string | null | undefined, now: Date): boolean {
  if (!isoString) return false;
  const ms = Date.parse(isoString);
  if (Number.isNaN(ms)) return false;
  return now.getTime() < ms;
}

const PUBLIC_MESSAGES: Record<DenialReasonCode, string> = {
  OK: "Access granted",
  UNAUTHORIZED: "Authentication required to access this resource.",
  FORBIDDEN: "You do not have permission to access this resource.",
  FEATURE_UNAVAILABLE: "This feature is currently unavailable for your account or plan.",
  ROUTE_DISABLED: "This page or endpoint is currently disabled.",
  DEVELOPMENT_ACCESS_DENIED: "This capability is currently in controlled rollout and not enabled for your store.",
  TENANT_NOT_ELIGIBLE: "Your store or tenant is not currently eligible for this resource.",
  TENANT_SPOOFING_DETECTED: "Forbidden: Authoritative tenant validation failed.",
  DEPENDENCY_UNAVAILABLE: "A required platform module for this feature is currently unavailable.",
  SUBSCRIPTION_REQUIRED: "Your current subscription plan does not include access to this feature.",
  ENVIRONMENT_RESTRICTED: "This resource is not enabled in the current environment.",
  ACCESS_EXPIRED: "Temporary testing access for this feature has expired.",
  POLICY_UNAVAILABLE: "Access control service is temporarily unavailable. Please try again shortly.",
};

function makeDeny(
  startMs: number,
  env: RuntimeEnvironment,
  httpStatus: 401 | 403 | 503,
  code: DenialReasonCode,
  internalReason: string,
  trace: EvaluationStepTrace[],
  extra: Partial<EvaluationDecision> = {}
): EvaluationDecision {
  return {
    allowed: false,
    httpStatus,
    code,
    publicMessage: PUBLIC_MESSAGES[code],
    internalReason,
    environment: env,
    isCriticalProtected: false,
    isUnmanagedFallback: false,
    cacheHit: false,
    latencyMs: Number((performance.now() - startMs).toFixed(3)),
    trace,
    ...extra,
  };
}

function makeAllow(
  startMs: number,
  env: RuntimeEnvironment,
  internalReason: string,
  trace: EvaluationStepTrace[],
  extra: Partial<EvaluationDecision> = {}
): EvaluationDecision {
  return {
    allowed: true,
    httpStatus: 200,
    code: "OK",
    publicMessage: PUBLIC_MESSAGES.OK,
    internalReason,
    environment: env,
    isCriticalProtected: false,
    isUnmanagedFallback: false,
    cacheHit: false,
    latencyMs: Number((performance.now() - startMs).toFixed(3)),
    trace,
    ...extra,
  };
}

async function loadBundleAndIndex(repo: RouteAccessRepository): Promise<{
  bundle: RouteAccessBundle;
  index: CompiledRouteIndex;
  policyVersion: number;
}> {
  ensureClusterCacheSubscription();
  const clusterVersion = await getClusterPolicyVersion();
  const l1 = getCachedL1Bundle(clusterVersion);
  if (l1) {
    return {
      bundle: l1.bundle,
      index: l1.compiledIndex,
      policyVersion: l1.policyVersion,
    };
  }

  const l2 = await getCachedL2Bundle();
  if (l2 && (l2.config?.policyVersion ?? 1) === clusterVersion) {
    const compiled = new CompiledRouteIndex(l2.routes);
    setCachedL1Bundle(l2, compiled, clusterVersion);
    return { bundle: l2, index: compiled, policyVersion: clusterVersion };
  }

  const bundle = await repo.getPolicyBundle();
  const version = Math.max(clusterVersion, bundle.config?.policyVersion ?? 1);
  const compiled = new CompiledRouteIndex(bundle.routes);
  setCachedL1Bundle(bundle, compiled, version);
  await setCachedL2Bundle(bundle);
  return { bundle, index: compiled, policyVersion: version };
}

function findMatchingWhitelists(params: {
  whitelists: TenantWhitelistRecord[];
  companyId: string;
  route?: RoutePolicyRecord | null;
  flag?: FeatureFlagRecord | null;
  environment: RuntimeEnvironment;
  userId?: string | null;
  userRole: string;
  now: Date;
}): {
  activeMatch: TenantWhitelistRecord | null;
  expiredMatch: TenantWhitelistRecord | null;
  userOrRoleMismatch: boolean;
} {
  const { whitelists, companyId, route, flag, environment, userId, userRole, now } = params;

  const targetKeys: Array<{ type: TenantWhitelistRecord["targetType"]; key: string }> = [];
  if (route) {
    targetKeys.push({ type: "ROUTE", key: route.routeId });
    if (route.linkedFeatureFlagKey) {
      targetKeys.push({ type: "FEATURE_FLAG", key: route.linkedFeatureFlagKey });
    }
    if (route.module) {
      targetKeys.push({ type: "MODULE", key: route.module });
    }
  }
  if (flag) {
    targetKeys.push({ type: "FEATURE_FLAG", key: flag.flagKey });
    if (flag.module) {
      targetKeys.push({ type: "MODULE", key: flag.module });
    }
  }

  let expiredMatch: TenantWhitelistRecord | null = null;
  let userOrRoleMismatch = false;

  for (const wl of whitelists) {
    if (!wl.isActive || wl.companyId !== companyId) continue;
    const matchesTarget = targetKeys.some(
      (t) => t.type === wl.targetType && t.key === wl.targetKey
    );
    if (!matchesTarget) continue;

    if (
      wl.allowedEnvironments &&
      wl.allowedEnvironments.length > 0 &&
      !wl.allowedEnvironments.includes(environment)
    ) {
      continue;
    }

    if (isBeforeStart(wl.startsAt, now)) continue;
    if (isExpired(wl.expiresAt, now)) {
      expiredMatch = wl;
      continue;
    }

    // Check optional intra-store user/role scoping
    const hasUserFilter = Array.isArray(wl.allowedUserIds) && wl.allowedUserIds.length > 0;
    const hasRoleFilter = Array.isArray(wl.allowedRoles) && wl.allowedRoles.length > 0;

    if (hasUserFilter || hasRoleFilter) {
      const userMatched = hasUserFilter && userId ? wl.allowedUserIds.includes(userId) : false;
      const roleMatched =
        hasRoleFilter && userRole
          ? wl.allowedRoles.map((r) => r.toUpperCase()).includes(userRole)
          : false;

      if (hasUserFilter && hasRoleFilter) {
        if (!userMatched && !roleMatched) {
          userOrRoleMismatch = true;
          continue;
        }
      } else if (hasUserFilter && !userMatched) {
        userOrRoleMismatch = true;
        continue;
      } else if (hasRoleFilter && !roleMatched) {
        userOrRoleMismatch = true;
        continue;
      }
    }

    return { activeMatch: wl, expiredMatch: null, userOrRoleMismatch: false };
  }

  return { activeMatch: null, expiredMatch, userOrRoleMismatch };
}

async function checkSubscriptionEntitlement(params: {
  companyId: string;
  requiredPlanTier?: string | null;
  requiredSubscriptionGate?: string | null;
  override?: EvaluationContext["subscriptionOverride"];
}): Promise<{ allowed: boolean; reason: string }> {
  const { companyId, requiredPlanTier, requiredSubscriptionGate, override } = params;
  if (!requiredPlanTier && !requiredSubscriptionGate) {
    return { allowed: true, reason: "No subscription requirement" };
  }

  if (override) {
    if (!override.isActive) {
      return { allowed: false, reason: "Subscription inactive" };
    }
    if (requiredPlanTier && !isEntitled(override.planName, requiredPlanTier, override.isActive)) {
      return {
        allowed: false,
        reason: `Plan '${override.planName}' does not satisfy required tier '${requiredPlanTier}'`,
      };
    }
    if (requiredSubscriptionGate && override.limits) {
      if (requiredSubscriptionGate === "aiStudio" && Number(override.limits.monthlyAiCredits || 0) === 0) {
        return { allowed: false, reason: "AI Studio credits not included in plan" };
      }
      if (requiredSubscriptionGate === "whatsAppAi" && !override.limits.whatsAppAi) {
        return { allowed: false, reason: "WhatsApp AI not included in plan" };
      }
      if (requiredSubscriptionGate === "videoGeneration" && override.tierWeight < 2) {
        return { allowed: false, reason: "Video generation requires Business Pro+" };
      }
    }
    return { allowed: true, reason: "Subscription override satisfied" };
  }

  try {
    if (requiredSubscriptionGate === "aiStudio") {
      const res = await enforceAiStudioAccess(companyId);
      return { allowed: res.allowed, reason: res.message };
    }
    if (requiredSubscriptionGate === "videoGeneration") {
      const res = await enforceVideoGenerationAccess(companyId);
      return { allowed: res.allowed, reason: res.message };
    }
    if (requiredSubscriptionGate === "whatsAppAi") {
      const res = await enforceWhatsAppAi(companyId);
      return { allowed: res.allowed, reason: res.message };
    }
    if (requiredSubscriptionGate === "marketplace") {
      const res = await enforceMarketplaceAccess(companyId);
      return { allowed: res.allowed, reason: res.message };
    }
    if (
      requiredSubscriptionGate === "bulkProductEdit" ||
      requiredSubscriptionGate === "customDomain" ||
      requiredSubscriptionGate === "multiCounterPos" ||
      requiredSubscriptionGate === "sslCertificate"
    ) {
      const res = await enforceFeatureGate(companyId, requiredSubscriptionGate);
      return { allowed: res.allowed, reason: res.message };
    }

    if (requiredPlanTier) {
      const sub = await resolveCompanySubscription(companyId);
      const ok = isEntitled(sub.planName, requiredPlanTier, sub.isActive);
      return {
        allowed: ok,
        reason: ok
          ? `Plan ${sub.planName} meets ${requiredPlanTier}`
          : `Plan ${sub.planName} (active=${sub.isActive}) does not satisfy ${requiredPlanTier}`,
      };
    }
  } catch (err: any) {
    return { allowed: false, reason: `Subscription verification error: ${err?.message || "unknown"}` };
  }

  return { allowed: true, reason: "Subscription verified" };
}

function evaluateDependencyAvailability(params: {
  dependencies: string[];
  bundle: RouteAccessBundle;
  index: CompiledRouteIndex;
  environment: RuntimeEnvironment;
  companyId?: string | null;
  userId?: string | null;
  userRole: string;
  isSuperAdminOwnedStore: boolean;
  now: Date;
}): { ok: boolean; failedDep?: string; reason?: string } {
  const {
    dependencies,
    bundle,
    index,
    environment,
    companyId,
    userId,
    userRole,
    isSuperAdminOwnedStore,
    now,
  } = params;

  if (!dependencies || dependencies.length === 0) return { ok: true };

  const flagMap = new Map<string, FeatureFlagRecord>();
  for (const f of bundle.flags) flagMap.set(f.flagKey, f);

  const extraGraph: Record<string, string[]> = {};
  for (const f of bundle.flags) extraGraph[f.flagKey] = f.dependencies || [];

  const expandedDeps = new Set<string>();
  for (const dep of dependencies) {
    expandedDeps.add(dep);
    for (const trans of resolveTransitiveDependencies(dep, extraGraph)) {
      expandedDeps.add(trans);
    }
  }

  for (const depKey of expandedDeps) {
    const flag = flagMap.get(depKey);
    const route = flag ? null : index.getById(depKey);

    if (flag) {
      if (flag.status === "DISABLED") {
        return { ok: false, failedDep: depKey, reason: `Required feature '${depKey}' is DISABLED` };
      }
      if (
        flag.allowedEnvironments.length > 0 &&
        !flag.allowedEnvironments.includes(environment)
      ) {
        return {
          ok: false,
          failedDep: depKey,
          reason: `Required feature '${depKey}' is disabled in '${environment}'`,
        };
      }
      if (isExpired(flag.expiresAt, now)) {
        return { ok: false, failedDep: depKey, reason: `Required feature '${depKey}' access has expired` };
      }
      if (flag.status === "DEVELOPMENT" || flag.status === "TESTING" || flag.status === "RESTRICTED") {
        const isSuperAdmin = userRole === "SUPER_ADMIN";
        const wlCheck = companyId
          ? findMatchingWhitelists({
            whitelists: bundle.whitelists,
            companyId,
            flag,
            environment,
            userId,
            userRole,
            now,
          })
          : { activeMatch: null, expiredMatch: null, userOrRoleMismatch: false };

        const superStoreAllowed =
          isSuperAdminOwnedStore &&
          (bundle.config.superAdminOwnedStoresPolicy === "ALLOW_ALL_SUPER_ADMIN_STORES" ||
            (bundle.config.superAdminOwnedStoresPolicy === "ALLOW_IN_NON_PROD" &&
              environment !== "production"));

        const scopeAllowsPlatformSuperAdmin = !companyId && isSuperAdmin;

        if (!wlCheck.activeMatch && !superStoreAllowed && !scopeAllowsPlatformSuperAdmin) {
          return {
            ok: false,
            failedDep: depKey,
            reason: `Required feature dependency '${depKey}' (${flag.status}) is not accessible to this tenant`,
          };
        }
      }
    } else if (route) {
      if (route.status === "DISABLED") {
        return { ok: false, failedDep: depKey, reason: `Required route '${depKey}' is DISABLED` };
      }
      if (
        route.allowedEnvironments.length > 0 &&
        !route.allowedEnvironments.includes(environment)
      ) {
        return {
          ok: false,
          failedDep: depKey,
          reason: `Required route '${depKey}' is unavailable in '${environment}'`,
        };
      }
      if (route.status === "DEVELOPMENT" || route.status === "TESTING" || route.status === "RESTRICTED") {
        const wlCheck = companyId
          ? findMatchingWhitelists({
            whitelists: bundle.whitelists,
            companyId,
            route,
            environment,
            userId,
            userRole,
            now,
          })
          : { activeMatch: null, expiredMatch: null, userOrRoleMismatch: false };

        const superStoreAllowed =
          isSuperAdminOwnedStore &&
          (bundle.config.superAdminOwnedStoresPolicy === "ALLOW_ALL_SUPER_ADMIN_STORES" ||
            (bundle.config.superAdminOwnedStoresPolicy === "ALLOW_IN_NON_PROD" &&
              environment !== "production"));

        if (!wlCheck.activeMatch && !superStoreAllowed && !(userRole === "SUPER_ADMIN" && !companyId)) {
          return {
            ok: false,
            failedDep: depKey,
            reason: `Required route dependency '${depKey}' (${route.status}) is unavailable`,
          };
        }
      }
    }
  }

  return { ok: true };
}

let cachedStaticFailureIndex: CompiledRouteIndex | null = null;
function getStaticFailureIndex(): CompiledRouteIndex {
  if (!cachedStaticFailureIndex) {
    cachedStaticFailureIndex = new CompiledRouteIndex(loadStaticBaselineInventory());
  }
  return cachedStaticFailureIndex;
}

const repoOverrideCompiledIndexCache = new WeakMap<
  RouteAccessRepository,
  { version: number; routesCount: number; index: CompiledRouteIndex }
>();

function handleInfrastructureFailure(
  startMs: number,
  pathname: string,
  method: string,
  env: RuntimeEnvironment,
  trace: EvaluationStepTrace[],
  err: unknown
): EvaluationDecision {
  const normPath = normalizePathnameEdge(pathname);
  const staticIndex = getStaticFailureIndex();
  const staticMatch = staticIndex.match(normPath, method);

  const isPrivilegedOrTenantPrefix =
    normPath.startsWith("/admin") ||
    normPath.startsWith("/super-admin") ||
    normPath.startsWith("/api/admin") ||
    normPath.startsWith("/api/super-admin") ||
    normPath.startsWith("/agents") ||
    normPath.startsWith("/clients") ||
    normPath.startsWith("/dashboards") ||
    normPath.startsWith("/stores") ||
    normPath.startsWith("/api/ai") ||
    normPath.startsWith("/api/pos") ||
    normPath.startsWith("/api/sync") ||
    normPath.startsWith("/api/payments");

  const isKnownPublicStatic =
    Boolean(staticMatch) &&
    !isPrivilegedOrTenantPrefix &&
    !staticMatch!.requiresTenant &&
    (staticMatch!.routeClass === "PUBLIC" || staticMatch!.accessScope === "PUBLIC");

  if (isKnownPublicStatic) {
    trace.push({
      step: 12,
      name: "Infrastructure Failure Fallback",
      outcome: "PASS",
      detail: "FAIL_OPEN_PUBLIC: Public static route permitted during policy store outage",
    });
    return makeAllow(
      startMs,
      env,
      `FAIL_OPEN_PUBLIC: ${(err as Error)?.message || "Policy store unavailable"}`,
      trace,
      {
        routeId: staticMatch?.routeId,
        matchedPattern: staticMatch?.pathPattern,
        status: "ACTIVE",
        accessScope: "PUBLIC",
      }
    );
  }

  trace.push({
    step: 12,
    name: "Infrastructure Failure Fallback",
    outcome: "FAIL",
    detail: "FAIL_CLOSED: Privileged, tenant-sensitive, or unknown route denied during policy store outage",
  });
  return makeDeny(
    startMs,
    env,
    503,
    "POLICY_UNAVAILABLE",
    `FAIL_CLOSED: Policy store unavailable (${(err as Error)?.message || "unknown"})`,
    trace,
    {
      routeId: staticMatch?.routeId,
      matchedPattern: staticMatch?.pathPattern,
    }
  );
}

/**
 * Primary 12-Step Route & Feature Access Evaluation Engine.
 */
export async function evaluateRouteAccess(
  context: EvaluationContext,
  repoOverride?: RouteAccessRepository
): Promise<EvaluationDecision> {
  const startMs = performance.now();
  const now = context.now || new Date();
  const env = resolveRuntimeEnvironment(context.environment);
  const method = (context.httpMethod || "GET").toUpperCase();
  const normPath = normalizePathnameEdge(context.pathname);
  const trace: EvaluationStepTrace[] = [];

  const userRole = normalizeRole(context.user?.role);
  const isSuperAdmin = userRole === "SUPER_ADMIN";

  // Step 1 pre-check: Critical Protected Routes MUST NEVER be locked out,
  // while Critical Admin Control Routes STILL strictly enforce SUPER_ADMIN authorization.
  const criticalRule = getCriticalRouteRule(normPath);
  if (isCriticalAdminControlRoute(normPath)) {
    if (!context.user?.id) {
      trace.push({
        step: 1,
        name: "Critical Admin Safeguard",
        outcome: "FAIL",
        detail: `Authentication required for critical admin control route: ${normPath}`,
      });
      return makeDeny(
        startMs,
        env,
        401,
        "UNAUTHORIZED",
        "Authentication required for Route & Feature Access Control Center",
        trace,
        { matchedPattern: normPath, isCriticalProtected: true }
      );
    }
    if (!isAccountActive(context.user.isActive) || !isEmailVerifiedForAccess(context.user.emailVerified)) {
      trace.push({
        step: 1,
        name: "Critical Admin Safeguard",
        outcome: "FAIL",
        detail: `Account inactive or unverified on critical admin control route: ${normPath}`,
      });
      return makeDeny(
        startMs,
        env,
        403,
        "FORBIDDEN",
        "Account inactive or email unverified",
        trace,
        { matchedPattern: normPath, isCriticalProtected: true }
      );
    }
    if (!isSuperAdmin) {
      trace.push({
        step: 1,
        name: "Critical Admin Safeguard",
        outcome: "FAIL",
        detail: `Role ${userRole || "UNKNOWN"} denied on critical SUPER_ADMIN control route: ${normPath}`,
      });
      return makeDeny(
        startMs,
        env,
        403,
        "FORBIDDEN",
        "Super Admin role strictly required for Route & Feature Access Control Center",
        trace,
        { matchedPattern: normPath, isCriticalProtected: true }
      );
    }

    trace.push({
      step: 1,
      name: "Critical Admin Safeguard",
      outcome: "PASS",
      detail: `Verified SUPER_ADMIN granted critical recovery access: ${normPath}`,
    });
    return makeAllow(
      startMs,
      env,
      `CRITICAL_SAFEGUARD: ${criticalRule?.reason || "Route & Feature Access Control Center"}`,
      trace,
      {
        matchedPattern: normPath,
        status: "ACTIVE",
        accessScope: "SUPER_ADMIN_ONLY",
        isCriticalProtected: true,
      }
    );
  }

  if (criticalRule || isCriticalProtectedPath(normPath)) {
    trace.push({
      step: 1,
      name: "Identify Route",
      outcome: "PASS",
      detail: `Critical protected route (${criticalRule?.category || "SAFEGUARD"}): ${normPath}`,
    });
    return makeAllow(
      startMs,
      env,
      `CRITICAL_SAFEGUARD: ${criticalRule?.reason || "Critical system route"}`,
      trace,
      {
        matchedPattern: normPath,
        status: "ACTIVE",
        accessScope: "PUBLIC",
        isCriticalProtected: true,
      }
    );
  }

  const repo = repoOverride || getRouteAccessRepository();
  const isDefaultRepo = !repoOverride;

  // Fast L1 Decision Cache check (only for default repo when skipCache is not requested)
  if (isDefaultRepo && !context.skipCache && !context.unverifiedCompanyId) {
    const version = await getClusterPolicyVersion();
    const cacheKey = buildDecisionCacheKey({
      companyId: context.authoritativeCompanyId,
      routeId: context.routeId || `${method}:${normPath}`,
      method,
      role: userRole,
      userId: context.user?.id,
      environment: env,
      policyVersion: version,
    });
    const cached = getCachedDecision(cacheKey, version);
    if (cached) {
      return {
        ...cached,
        cacheHit: true,
        latencyMs: Number((performance.now() - startMs).toFixed(3)),
      };
    }
  }

  let bundle: RouteAccessBundle;
  let index: CompiledRouteIndex;
  let policyVersion = 1;

  try {
    if (repoOverride) {
      bundle = await repo.getPolicyBundle();
      policyVersion = bundle.config.policyVersion;
      const cachedOverride = repoOverrideCompiledIndexCache.get(repo);
      if (
        cachedOverride &&
        cachedOverride.version === policyVersion &&
        cachedOverride.routesCount === bundle.routes.length
      ) {
        index = cachedOverride.index;
      } else {
        index = new CompiledRouteIndex(bundle.routes);
        repoOverrideCompiledIndexCache.set(repo, {
          version: policyVersion,
          routesCount: bundle.routes.length,
          index,
        });
      }
    } else {
      const loaded = await loadBundleAndIndex(repo);
      bundle = loaded.bundle;
      index = loaded.index;
      policyVersion = loaded.policyVersion;
    }
  } catch (err) {
    if (err instanceof InfrastructureUnavailableError) {
      return handleInfrastructureFailure(startMs, normPath, method, env, trace, err);
    }
    return handleInfrastructureFailure(startMs, normPath, method, env, trace, err);
  }

  // Step 1: Identify Route
  const route =
    (context.routeId ? index.getById(context.routeId) : null) ||
    index.match(normPath, method);

  if (!route) {
    trace.push({
      step: 1,
      name: "Identify Route",
      outcome: bundle.config.unmanagedRouteMode === "RESTRICT_NON_PUBLIC" ? "FAIL" : "PASS",
      detail: `Route not registered (${method} ${normPath}); mode=${bundle.config.unmanagedRouteMode}`,
    });

    if (
      bundle.config.unmanagedRouteMode === "RESTRICT_NON_PUBLIC" &&
      !isSuperAdmin &&
      (normPath.startsWith("/admin") || normPath.startsWith("/api/admin") || normPath.startsWith("/super-admin"))
    ) {
      return makeDeny(
        startMs,
        env,
        403,
        "FORBIDDEN",
        `Unmanaged restricted route blocked by unmanagedRouteMode=RESTRICT_NON_PUBLIC (${method} ${normPath})`,
        trace,
        { isUnmanagedFallback: true }
      );
    }

    // Check explicit requiredFeatureFlag even if route itself isn't overridden
    if (context.requiredFeatureFlag) {
      const flagRes = await evaluateFeatureFlag(
        context.requiredFeatureFlag,
        context,
        repo,
        bundle,
        index
      );
      if (!flagRes.allowed) return flagRes;
    }

    return makeAllow(
      startMs,
      env,
      `UNMANAGED_SAFE_MIGRATION_ALLOW (${method} ${normPath})`,
      trace,
      { isUnmanagedFallback: true }
    );
  }

  trace.push({
    step: 1,
    name: "Identify Route",
    outcome: "PASS",
    detail: `Matched ${route.routeId} (${route.pathPattern}) [${route.status}/${route.accessScope}]`,
  });

  if (route.isProtectedCritical) {
    return makeAllow(startMs, env, "CRITICAL_ROUTE_FLAGGED", trace, {
      routeId: route.routeId,
      matchedPattern: route.pathPattern,
      status: route.status,
      accessScope: route.accessScope,
      isCriticalProtected: true,
    });
  }

  // Step 2: Resolve & Verify Environment
  const allowedEnvs = route.allowedEnvironments || ["development", "staging", "production"];
  if (allowedEnvs.length > 0 && !allowedEnvs.includes(env)) {
    trace.push({
      step: 2,
      name: "Environment Policy",
      outcome: "FAIL",
      detail: `Current environment '${env}' not in allowedEnvironments [${allowedEnvs.join(",")}]`,
    });
    return makeDeny(
      startMs,
      env,
      403,
      "ENVIRONMENT_RESTRICTED",
      `Route ${route.routeId} disallowed in environment '${env}'`,
      trace,
      { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
    );
  }
  trace.push({ step: 2, name: "Environment Policy", outcome: "PASS", detail: `Environment '${env}' permitted` });

  // Step 3: Evaluate Global Route Availability
  if (route.status === "DISABLED") {
    trace.push({
      step: 3,
      name: "Global Availability",
      outcome: "FAIL",
      detail: `Route status is DISABLED`,
    });
    return makeDeny(
      startMs,
      env,
      503,
      "ROUTE_DISABLED",
      `Route ${route.routeId} is globally DISABLED`,
      trace,
      { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
    );
  }

  const requiresExplicitDevAccess = route.status === "DEVELOPMENT" || route.status === "TESTING";
  const isRestrictedRoute = route.status === "RESTRICTED";
  trace.push({
    step: 3,
    name: "Global Availability",
    outcome: "PASS",
    detail: `Status is ${route.status}`,
  });

  // Step 4: Resolve Authentication
  const requiresAuth =
    requiresExplicitDevAccess ||
    isRestrictedRoute ||
    route.accessScope !== "PUBLIC" ||
    route.routeClass === "ADMIN" ||
    route.routeClass === "SUPER_ADMIN";

  if (requiresAuth) {
    if (!context.user?.id) {
      trace.push({
        step: 4,
        name: "Authentication",
        outcome: "FAIL",
        detail: "No authenticated session principal",
      });
      return makeDeny(
        startMs,
        env,
        401,
        "UNAUTHORIZED",
        `Authentication required for ${route.routeId}`,
        trace,
        { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
      );
    }
    if (!isAccountActive(context.user.isActive)) {
      trace.push({
        step: 4,
        name: "Authentication",
        outcome: "FAIL",
        detail: "Account is suspended/inactive",
      });
      return makeDeny(
        startMs,
        env,
        403,
        "FORBIDDEN",
        `Account ${context.user.id} is inactive`,
        trace,
        { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
      );
    }
    if (!isEmailVerifiedForAccess(context.user.emailVerified)) {
      trace.push({
        step: 4,
        name: "Authentication",
        outcome: "FAIL",
        detail: "Account email is unverified",
      });
      return makeDeny(
        startMs,
        env,
        403,
        "FORBIDDEN",
        `Account ${context.user.id} email is not verified`,
        trace,
        { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
      );
    }
    trace.push({ step: 4, name: "Authentication", outcome: "PASS", detail: `Authenticated user ${context.user.id}` });
  } else {
    trace.push({ step: 4, name: "Authentication", outcome: "SKIP", detail: "Public route allows anonymous access" });
  }

  // Step 5: Resolve Effective User Role & Permissions
  if (route.accessScope === "SUPER_ADMIN_ONLY" && !isSuperAdmin) {
    trace.push({
      step: 5,
      name: "Role & Permissions",
      outcome: "FAIL",
      detail: `Role '${userRole}' denied; SUPER_ADMIN_ONLY required`,
    });
    return makeDeny(
      startMs,
      env,
      403,
      "FORBIDDEN",
      `Role ${userRole} cannot access SUPER_ADMIN_ONLY route ${route.routeId}`,
      trace,
      { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
    );
  }

  const userPerms = Array.isArray((context.user as any)?.permissions)
    ? ((context.user as any).permissions as string[])
    : [];
  const hasExplicitStaffRbacAccess =
    userPerms.length > 0 &&
    !["USER", "CONSUMER", "STUDENT", "PARENT", "PATIENT"].includes(userRole);

  // Staff may open an admin page when their role holds that page's permission (lib/rbac/routePolicies.ts).
  // A page with no policy there stays closed to them.
  const pagePolicy = matchAdminRoutePolicy(context.pathname);
  const holdsPagePermission =
    hasExplicitStaffRbacAccess &&
    (pagePolicy
      ? !pagePolicy.ownerOnly && pagePolicy.anyOf.some((p) => userPerms.includes(p))
      : /^\/admin\/[^/]+\/?$/.test(context.pathname));
  const mayCallApi = hasExplicitStaffRbacAccess && staffMayCallAdminApi(route.pathPattern, userPerms);

  // Education portal & teaching roles share the canonical /admin/[slug] tenant namespace
  // where app/admin/[slug]/layout.tsx enforces membership + canAccessEducationRoute(role, pathname).
  const EDUCATION_PORTAL_ROLES = new Set([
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
  ]);
  const isEducationPortalTenantRoute =
    EDUCATION_PORTAL_ROLES.has(userRole) &&
    context.pathname.startsWith("/admin/") &&
    !context.pathname.startsWith("/admin/super") &&
    Boolean(context.authoritativeCompanyId || context.user?.companyId);

  if (
    route.accessScope === "ADMIN_ONLY" &&
    userRole !== "ADMIN" &&
    !isSuperAdmin &&
    !hasExplicitStaffRbacAccess &&
    !isEducationPortalTenantRoute
  ) {
    trace.push({
      step: 5,
      name: "Role & Permissions",
      outcome: "FAIL",
      detail: `Role '${userRole}' denied; ADMIN_ONLY required`,
    });
    return makeDeny(
      startMs,
      env,
      403,
      "FORBIDDEN",
      `Role ${userRole} cannot access ADMIN_ONLY route ${route.routeId}`,
      trace,
      { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
    );
  }

  if (
    route.accessScope === "AUTHORIZED_ROLES" &&
    route.requiredRoles.length > 0 &&
    !isSuperAdmin &&
    !isEducationPortalTenantRoute
  ) {
    const allowedRolesUpper = route.requiredRoles.map((r) => r.toUpperCase());
    if (!allowedRolesUpper.includes(userRole)) {
      trace.push({
        step: 5,
        name: "Role & Permissions",
        outcome: "FAIL",
        detail: `Role '${userRole}' not in requiredRoles [${allowedRolesUpper.join(",")}]`,
      });
      return makeDeny(
        startMs,
        env,
        403,
        "FORBIDDEN",
        `Role ${userRole} not authorized for ${route.routeId}`,
        trace,
        { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
      );
    }
  } else if (
    route.status === "ACTIVE" &&
    route.requiredRoles.length > 0 &&
    !isSuperAdmin &&
    !isEducationPortalTenantRoute &&
    route.accessScope !== "PUBLIC" &&
    route.accessScope !== "AUTHENTICATED" &&
    !(route.accessScope === "ADMIN_ONLY" && (route.routeType === "PAGE" ? holdsPagePermission : mayCallApi))
  ) {
    const allowedRolesUpper = route.requiredRoles.map((r) => r.toUpperCase());
    if (!allowedRolesUpper.includes(userRole)) {
      trace.push({
        step: 5,
        name: "Role & Permissions",
        outcome: "FAIL",
        detail: `Role '${userRole}' not in requiredRoles [${allowedRolesUpper.join(",")}]`,
      });
      return makeDeny(
        startMs,
        env,
        403,
        "FORBIDDEN",
        `Role ${userRole} not in requiredRoles for ${route.routeId}`,
        trace,
        { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
      );
    }
  }

  if (
    route.requiredPermissions &&
    route.requiredPermissions.length > 0 &&
    !isSuperAdmin &&
    !isEducationPortalTenantRoute
  ) {
    const userPerms = new Set((context.user?.permissions || []).map((p) => p.toLowerCase()));
    const hasAll =
      userPerms.has("all") ||
      route.requiredPermissions.every((reqPerm) => userPerms.has(reqPerm.toLowerCase()));
    if (!hasAll) {
      trace.push({
        step: 5,
        name: "Role & Permissions",
        outcome: "FAIL",
        detail: `Missing required permissions [${route.requiredPermissions.join(",")}]`,
      });
      return makeDeny(
        startMs,
        env,
        403,
        "FORBIDDEN",
        `User lacks required permissions for ${route.routeId}`,
        trace,
        { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
      );
    }
  }

  // Dashboard operator check on ADMIN routes when active
  const canPassEducationPortalDashboard =
    isEducationPortalTenantRoute &&
    isAccountActive(context.user?.isActive, (context.user as any)?.status) &&
    isEmailVerifiedForAccess(context.user?.emailVerified);

  if (
    route.routeClass === "ADMIN" &&
    route.accessScope !== "PUBLIC" &&
    context.user &&
    !isSuperAdmin &&
    !canAccessDashboard(context.user) &&
    !canPassEducationPortalDashboard
  ) {
    trace.push({
      step: 5,
      name: "Role & Permissions",
      outcome: "FAIL",
      detail: `Principal lacks dashboard access eligibility`,
    });
    return makeDeny(
      startMs,
      env,
      403,
      "FORBIDDEN",
      `Account ${context.user.id} cannot access admin dashboard routes`,
      trace,
      { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
    );
  }

  trace.push({ step: 5, name: "Role & Permissions", outcome: "PASS", detail: `Effective role '${userRole}' passed` });

  // Step 6: Resolve Authoritative Tenant/Store Context & Detect Tenant Spoofing
  const authoritativeCompanyId = context.authoritativeCompanyId?.trim() || null;
  const unverifiedCompanyId = context.unverifiedCompanyId?.trim() || null;

  if (
    unverifiedCompanyId &&
    authoritativeCompanyId &&
    unverifiedCompanyId !== authoritativeCompanyId &&
    !isSuperAdmin
  ) {
    trace.push({
      step: 6,
      name: "Authoritative Tenant Context",
      outcome: "FAIL",
      detail: `Tenant spoofing detected: client sent '${unverifiedCompanyId}' != authoritative '${authoritativeCompanyId}'`,
    });
    return makeDeny(
      startMs,
      env,
      403,
      "TENANT_SPOOFING_DETECTED",
      `Tenant spoofing blocked (${unverifiedCompanyId} !== ${authoritativeCompanyId})`,
      trace,
      { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
    );
  }

  if (
    unverifiedCompanyId &&
    !authoritativeCompanyId &&
    (requiresExplicitDevAccess || isRestrictedRoute || route.accessScope === "SELECTED_STORES" || route.accessScope === "SELECTED_TENANTS")
  ) {
    trace.push({
      step: 6,
      name: "Authoritative Tenant Context",
      outcome: "FAIL",
      detail: `Unverified client tenant '${unverifiedCompanyId}' rejected without server verification`,
    });
    return makeDeny(
      startMs,
      env,
      403,
      "TENANT_SPOOFING_DETECTED",
      `Client-supplied companyId '${unverifiedCompanyId}' rejected because authoritative tenant could not be verified`,
      trace,
      { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
    );
  }

  trace.push({
    step: 6,
    name: "Authoritative Tenant Context",
    outcome: "PASS",
    detail: authoritativeCompanyId
      ? `Authoritative companyId='${authoritativeCompanyId}'`
      : "No store scope required/attached",
  });

  // Step 7 & Step 8: Store Eligibility, Super Admin Store Policy, Whitelists & Rollout
  const isSuperAdminOwnedStore = Boolean(
    authoritativeCompanyId &&
    (bundle.config.superAdminStoreIds.includes(authoritativeCompanyId) ||
      bundle.whitelists.some(
        (w) => w.companyId === authoritativeCompanyId && w.isSuperAdminOwnedStore
      ) ||
      (isSuperAdmin && context.companyOwnerId && context.companyOwnerId === context.user?.id))
  );

  const wlResult = authoritativeCompanyId
    ? findMatchingWhitelists({
      whitelists: bundle.whitelists,
      companyId: authoritativeCompanyId,
      route,
      environment: env,
      userId: context.user?.id,
      userRole,
      now,
    })
    : { activeMatch: null, expiredMatch: null, userOrRoleMismatch: false };

  let step7Detail = isSuperAdminOwnedStore ? "Super Admin-owned store" : "Standard tenant store";
  if (!authoritativeCompanyId) step7Detail = "Platform / non-store context";
  trace.push({ step: 7, name: "Store Eligibility", outcome: "PASS", detail: step7Detail });

  const needsWhitelistOrStoreGrant =
    requiresExplicitDevAccess ||
    isRestrictedRoute ||
    route.accessScope === "SELECTED_STORES" ||
    route.accessScope === "SELECTED_TENANTS" ||
    route.accessScope === "SELECTED_USERS";

  let matchedWhitelistId: string | undefined;

  if (needsWhitelistOrStoreGrant) {
    if (route.accessScope === "SUPER_ADMIN_ONLY") {
      if (!isSuperAdmin) {
        trace.push({ step: 8, name: "Whitelist & Rollout", outcome: "FAIL", detail: "SUPER_ADMIN_ONLY restriction" });
        return makeDeny(startMs, env, 403, "FORBIDDEN", "SUPER_ADMIN_ONLY route", trace, {
          routeId: route.routeId,
          matchedPattern: route.pathPattern,
          status: route.status,
          accessScope: route.accessScope,
        });
      }
      trace.push({ step: 8, name: "Whitelist & Rollout", outcome: "PASS", detail: "Platform SUPER_ADMIN permitted" });
    } else if (authoritativeCompanyId) {
      if (wlResult.activeMatch) {
        matchedWhitelistId = wlResult.activeMatch.id;
        trace.push({
          step: 8,
          name: "Whitelist & Rollout",
          outcome: "PASS",
          detail: `Store '${authoritativeCompanyId}' matched active whitelist (${wlResult.activeMatch.targetType}:${wlResult.activeMatch.targetKey})`,
        });
      } else {
        // Check Super Admin-owned store policy (NEVER auto-expose by category!)
        const saPolicy = bundle.config.superAdminOwnedStoresPolicy;
        const saStoreAutoGranted =
          isSuperAdminOwnedStore &&
          (saPolicy === "ALLOW_ALL_SUPER_ADMIN_STORES" ||
            (saPolicy === "ALLOW_IN_NON_PROD" && env !== "production"));

        if (saStoreAutoGranted) {
          trace.push({
            step: 8,
            name: "Whitelist & Rollout",
            outcome: "PASS",
            detail: `Super Admin-owned store permitted by configured policy '${saPolicy}' in '${env}'`,
          });
        } else {
          // Check if rolloutPercentage allows gradual rollout on TESTING routes ONLY when scope is not explicitly selected stores
          const rolloutPct = route.rolloutPercentage;
          const canUseRollout =
            route.status === "TESTING" &&
            route.accessScope !== "SELECTED_STORES" &&
            route.accessScope !== "SELECTED_TENANTS" &&
            route.accessScope !== "SELECTED_USERS" &&
            typeof rolloutPct === "number" &&
            rolloutPct > 0 &&
            rolloutPct < 100;

          if (
            canUseRollout &&
            deterministicRolloutBucket(`${route.routeId}:${authoritativeCompanyId}`) < rolloutPct!
          ) {
            trace.push({
              step: 8,
              name: "Whitelist & Rollout",
              outcome: "PASS",
              detail: `Tenant included in ${rolloutPct}% staged testing rollout`,
            });
          } else if (wlResult.expiredMatch) {
            trace.push({
              step: 8,
              name: "Whitelist & Rollout",
              outcome: "FAIL",
              detail: `Whitelist entry expired at ${wlResult.expiredMatch.expiresAt}`,
            });
            return makeDeny(
              startMs,
              env,
              403,
              "ACCESS_EXPIRED",
              `Whitelist for store ${authoritativeCompanyId} expired at ${wlResult.expiredMatch.expiresAt}`,
              trace,
              { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
            );
          } else {
            const code: DenialReasonCode = requiresExplicitDevAccess
              ? "DEVELOPMENT_ACCESS_DENIED"
              : "TENANT_NOT_ELIGIBLE";
            const reason = wlResult.userOrRoleMismatch
              ? `Store ${authoritativeCompanyId} is whitelisted, but user/role is excluded by whitelist restrictions`
              : `Store ${authoritativeCompanyId} is not whitelisted for ${route.status} route ${route.routeId} (saPolicy=${saPolicy})`;
            trace.push({ step: 8, name: "Whitelist & Rollout", outcome: "FAIL", detail: reason });
            return makeDeny(startMs, env, 403, code, reason, trace, {
              routeId: route.routeId,
              matchedPattern: route.pathPattern,
              status: route.status,
              accessScope: route.accessScope,
            });
          }
        }
      }
    } else {
      // No companyId present on a DEVELOPMENT / TESTING / RESTRICTED route
      if (
        isSuperAdmin &&
        bundle.config.superAdminOwnedStoresPolicy !== "EXPLICIT_OPT_IN" &&
        route.accessScope !== "SELECTED_STORES" &&
        route.accessScope !== "SELECTED_TENANTS"
      ) {
        trace.push({
          step: 8,
          name: "Whitelist & Rollout",
          outcome: "PASS",
          detail: `Platform SUPER_ADMIN permitted under policy '${bundle.config.superAdminOwnedStoresPolicy}'`,
        });
      } else if (
        isSuperAdmin &&
        (route.accessScope === "AUTHENTICATED" || route.accessScope === "AUTHORIZED_ROLES" || route.accessScope === "ADMIN_ONLY") &&
        !requiresExplicitDevAccess
      ) {
        trace.push({ step: 8, name: "Whitelist & Rollout", outcome: "PASS", detail: "Platform SUPER_ADMIN permitted" });
      } else {
        const code: DenialReasonCode = requiresExplicitDevAccess
          ? "DEVELOPMENT_ACCESS_DENIED"
          : "TENANT_NOT_ELIGIBLE";
        trace.push({
          step: 8,
          name: "Whitelist & Rollout",
          outcome: "FAIL",
          detail: `Route requires explicit store/whitelist authorization`,
        });
        return makeDeny(
          startMs,
          env,
          403,
          code,
          `Route ${route.routeId} (${route.status}) denied without whitelisted tenant`,
          trace,
          { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
        );
      }
    }
  } else {
    trace.push({ step: 8, name: "Whitelist & Rollout", outcome: "SKIP", detail: "Global ACTIVE route without whitelist restriction" });
  }

  // Step 9: Evaluate Module, Feature & Route Dependencies
  const allDeps = [...(route.dependencies || [])];
  if (route.linkedFeatureFlagKey && !allDeps.includes(route.linkedFeatureFlagKey)) {
    allDeps.push(route.linkedFeatureFlagKey);
  }
  if (context.requiredFeatureFlag && !allDeps.includes(context.requiredFeatureFlag)) {
    allDeps.push(context.requiredFeatureFlag);
  }

  const depResult = evaluateDependencyAvailability({
    dependencies: allDeps,
    bundle,
    index,
    environment: env,
    companyId: authoritativeCompanyId,
    userId: context.user?.id,
    userRole,
    isSuperAdminOwnedStore,
    now,
  });

  if (!depResult.ok) {
    trace.push({
      step: 9,
      name: "Module & Route Dependencies",
      outcome: "FAIL",
      detail: depResult.reason || `Dependency ${depResult.failedDep} unavailable`,
    });
    return makeDeny(
      startMs,
      env,
      503,
      "DEPENDENCY_UNAVAILABLE",
      depResult.reason || `Dependency ${depResult.failedDep} unavailable`,
      trace,
      { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
    );
  }
  trace.push({
    step: 9,
    name: "Module & Route Dependencies",
    outcome: allDeps.length > 0 ? "PASS" : "SKIP",
    detail: allDeps.length > 0 ? `Verified dependencies [${allDeps.join(", ")}]` : "No dependencies declared",
  });

  // Step 10: Evaluate Subscription & Existing Plan Access
  if ((route.requiredPlanTier || route.requiredSubscriptionGate) && authoritativeCompanyId && !isSuperAdmin) {
    const subCheck = await checkSubscriptionEntitlement({
      companyId: authoritativeCompanyId,
      requiredPlanTier: route.requiredPlanTier,
      requiredSubscriptionGate: route.requiredSubscriptionGate,
      override: context.subscriptionOverride,
    });
    if (!subCheck.allowed) {
      trace.push({
        step: 10,
        name: "Subscription Entitlements",
        outcome: "FAIL",
        detail: subCheck.reason,
      });
      return makeDeny(
        startMs,
        env,
        403,
        "SUBSCRIPTION_REQUIRED",
        subCheck.reason,
        trace,
        { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
      );
    }
    trace.push({ step: 10, name: "Subscription Entitlements", outcome: "PASS", detail: subCheck.reason });
  } else {
    trace.push({
      step: 10,
      name: "Subscription Entitlements",
      outcome: "SKIP",
      detail: "No additional route-level subscription tier restriction",
    });
  }

  // Step 11: Evaluate Temporary Access Expiry (Route-level window)
  if (isExpired(route.expiresAt, now)) {
    trace.push({
      step: 11,
      name: "Temporary Access Expiry",
      outcome: "FAIL",
      detail: `Route testing/rollout window expired at ${route.expiresAt}`,
    });
    return makeDeny(
      startMs,
      env,
      403,
      "ACCESS_EXPIRED",
      `Route ${route.routeId} temporary access expired at ${route.expiresAt}`,
      trace,
      { routeId: route.routeId, matchedPattern: route.pathPattern, status: route.status, accessScope: route.accessScope }
    );
  }
  trace.push({
    step: 11,
    name: "Temporary Access Expiry",
    outcome: "PASS",
    detail: route.expiresAt ? `Valid until ${route.expiresAt}` : "No route expiry set",
  });

  // Step 12: Permit
  trace.push({
    step: 12,
    name: "Final Decision",
    outcome: "PASS",
    detail: `Permitted ${route.routeId}`,
  });

  const decision = makeAllow(startMs, env, `PERMITTED (${route.routeId})`, trace, {
    routeId: route.routeId,
    matchedPattern: route.pathPattern,
    status: route.status,
    accessScope: route.accessScope,
    matchedWhitelistId,
  });

  // Store in L1 decision cache if safe
  if (isDefaultRepo && !context.skipCache && !context.unverifiedCompanyId && !route.requiredPlanTier && !route.requiredSubscriptionGate) {
    const cacheKey = buildDecisionCacheKey({
      companyId: authoritativeCompanyId,
      routeId: route.routeId,
      method,
      role: userRole,
      userId: context.user?.id,
      environment: env,
      policyVersion,
    });
    setCachedDecision(cacheKey, decision, policyVersion);
  }

  return decision;
}

/**
 * Capability-level Feature Flag evaluator (decoupled from Route Management).
 * Allows toggling capabilities inside an otherwise accessible page without disabling the page.
 */
export async function evaluateFeatureFlag(
  flagKey: string,
  context: Omit<EvaluationContext, "pathname"> & { pathname?: string },
  repoOverride?: RouteAccessRepository,
  preloadedBundle?: RouteAccessBundle,
  preloadedIndex?: CompiledRouteIndex
): Promise<EvaluationDecision> {
  const startMs = performance.now();
  const now = context.now || new Date();
  const env = resolveRuntimeEnvironment(context.environment);
  const trace: EvaluationStepTrace[] = [];

  const repo = repoOverride || getRouteAccessRepository();
  let bundle = preloadedBundle;
  let index = preloadedIndex;

  if (!bundle || !index) {
    try {
      if (repoOverride) {
        bundle = await repo.getPolicyBundle();
        index = new CompiledRouteIndex(bundle.routes);
      } else {
        const loaded = await loadBundleAndIndex(repo);
        bundle = loaded.bundle;
        index = loaded.index;
      }
    } catch (err) {
      trace.push({
        step: 1,
        name: "Load Feature Flag Policy",
        outcome: "FAIL",
        detail: "Policy store unavailable (fail-closed for capability flag)",
      });
      return makeDeny(
        startMs,
        env,
        503,
        "POLICY_UNAVAILABLE",
        `Feature flag '${flagKey}' unavailable during DB outage: ${(err as Error)?.message || ""}`,
        trace,
        { routeId: flagKey }
      );
    }
  }

  const flag = bundle.flags.find((f) => f.flagKey === flagKey);
  if (!flag) {
    trace.push({
      step: 1,
      name: "Identify Feature Flag",
      outcome: "FAIL",
      detail: `Feature flag '${flagKey}' is not registered`,
    });
    return makeDeny(
      startMs,
      env,
      403,
      "FEATURE_UNAVAILABLE",
      `Unregistered feature flag '${flagKey}'`,
      trace,
      { routeId: flagKey }
    );
  }

  trace.push({
    step: 1,
    name: "Identify Feature Flag",
    outcome: "PASS",
    detail: `Matched flag ${flag.flagKey} [${flag.status}/${flag.accessScope}]`,
  });

  if (flag.allowedEnvironments.length > 0 && !flag.allowedEnvironments.includes(env)) {
    trace.push({ step: 2, name: "Environment Policy", outcome: "FAIL", detail: `Flag disallowed in '${env}'` });
    return makeDeny(startMs, env, 403, "ENVIRONMENT_RESTRICTED", `Flag '${flagKey}' restricted in '${env}'`, trace, {
      routeId: flag.flagKey,
      status: flag.status,
      accessScope: flag.accessScope,
    });
  }
  trace.push({ step: 2, name: "Environment Policy", outcome: "PASS", detail: `Environment '${env}' permitted` });

  if (flag.status === "DISABLED") {
    trace.push({ step: 3, name: "Global Availability", outcome: "FAIL", detail: "Feature flag is DISABLED" });
    return makeDeny(startMs, env, 403, "FEATURE_UNAVAILABLE", `Feature '${flagKey}' is DISABLED`, trace, {
      routeId: flag.flagKey,
      status: flag.status,
      accessScope: flag.accessScope,
    });
  }
  trace.push({ step: 3, name: "Global Availability", outcome: "PASS", detail: `Status is ${flag.status}` });

  const userRole = normalizeRole(context.user?.role);
  const isSuperAdmin = userRole === "SUPER_ADMIN";

  if (flag.accessScope !== "PUBLIC" && !context.user?.id) {
    trace.push({ step: 4, name: "Authentication", outcome: "FAIL", detail: "Authentication required" });
    return makeDeny(startMs, env, 401, "UNAUTHORIZED", `Authentication required for feature '${flagKey}'`, trace, {
      routeId: flag.flagKey,
      status: flag.status,
      accessScope: flag.accessScope,
    });
  }
  trace.push({ step: 4, name: "Authentication", outcome: "PASS", detail: context.user?.id ? `User ${context.user.id}` : "Public flag" });

  if (flag.accessScope === "SUPER_ADMIN_ONLY" && !isSuperAdmin) {
    trace.push({ step: 5, name: "Role & Permissions", outcome: "FAIL", detail: "SUPER_ADMIN_ONLY required" });
    return makeDeny(startMs, env, 403, "FORBIDDEN", `Feature '${flagKey}' requires SUPER_ADMIN`, trace, {
      routeId: flag.flagKey,
      status: flag.status,
      accessScope: flag.accessScope,
    });
  }
  if (flag.allowedRoles.length > 0 && !isSuperAdmin) {
    const allowedUpper = flag.allowedRoles.map((r) => r.toUpperCase());
    if (!allowedUpper.includes(userRole)) {
      trace.push({ step: 5, name: "Role & Permissions", outcome: "FAIL", detail: `Role '${userRole}' excluded` });
      return makeDeny(startMs, env, 403, "FORBIDDEN", `Role '${userRole}' excluded from '${flagKey}'`, trace, {
        routeId: flag.flagKey,
        status: flag.status,
        accessScope: flag.accessScope,
      });
    }
  }
  trace.push({ step: 5, name: "Role & Permissions", outcome: "PASS", detail: `Role '${userRole}' passed` });

  const companyId = context.authoritativeCompanyId?.trim() || null;
  if (context.unverifiedCompanyId && companyId && context.unverifiedCompanyId.trim() !== companyId && !isSuperAdmin) {
    trace.push({ step: 6, name: "Tenant Context", outcome: "FAIL", detail: "Tenant spoofing detected" });
    return makeDeny(startMs, env, 403, "TENANT_SPOOFING_DETECTED", "Tenant spoofing blocked", trace, {
      routeId: flag.flagKey,
    });
  }
  trace.push({ step: 6, name: "Tenant Context", outcome: "PASS", detail: companyId || "Platform scope" });

  const isSuperAdminOwnedStore = Boolean(
    companyId &&
    (bundle.config.superAdminStoreIds.includes(companyId) ||
      bundle.whitelists.some((w) => w.companyId === companyId && w.isSuperAdminOwnedStore) ||
      (isSuperAdmin && context.companyOwnerId && context.companyOwnerId === context.user?.id))
  );
  trace.push({ step: 7, name: "Store Eligibility", outcome: "PASS", detail: isSuperAdminOwnedStore ? "Super Admin-owned store" : "Standard store" });

  const needsWhitelist =
    flag.status === "DEVELOPMENT" ||
    flag.status === "TESTING" ||
    flag.status === "RESTRICTED" ||
    flag.accessScope === "SELECTED_STORES" ||
    flag.accessScope === "SELECTED_TENANTS" ||
    flag.accessScope === "SELECTED_USERS";

  let matchedWhitelistId: string | undefined;

  if (needsWhitelist) {
    const wl = companyId
      ? findMatchingWhitelists({
        whitelists: bundle.whitelists,
        companyId,
        flag,
        environment: env,
        userId: context.user?.id,
        userRole,
        now,
      })
      : { activeMatch: null, expiredMatch: null, userOrRoleMismatch: false };

    const saPolicy = bundle.config.superAdminOwnedStoresPolicy;
    const saAutoGranted =
      isSuperAdminOwnedStore &&
      (saPolicy === "ALLOW_ALL_SUPER_ADMIN_STORES" ||
        (saPolicy === "ALLOW_IN_NON_PROD" && env !== "production"));

    if (wl.activeMatch) {
      matchedWhitelistId = wl.activeMatch.id;
      trace.push({ step: 8, name: "Whitelist & Rollout", outcome: "PASS", detail: `Matched whitelist ${wl.activeMatch.id}` });
    } else if (saAutoGranted) {
      trace.push({ step: 8, name: "Whitelist & Rollout", outcome: "PASS", detail: `Permitted by Super Admin store policy '${saPolicy}'` });
    } else if (!companyId && isSuperAdmin && saPolicy !== "EXPLICIT_OPT_IN") {
      trace.push({ step: 8, name: "Whitelist & Rollout", outcome: "PASS", detail: "Platform Super Admin permitted" });
    } else if (wl.expiredMatch) {
      trace.push({ step: 8, name: "Whitelist & Rollout", outcome: "FAIL", detail: "Whitelist expired" });
      return makeDeny(startMs, env, 403, "ACCESS_EXPIRED", `Whitelist for '${flagKey}' expired`, trace, {
        routeId: flag.flagKey,
        status: flag.status,
        accessScope: flag.accessScope,
      });
    } else {
      trace.push({ step: 8, name: "Whitelist & Rollout", outcome: "FAIL", detail: "Not whitelisted" });
      return makeDeny(
        startMs,
        env,
        403,
        flag.status === "DEVELOPMENT" || flag.status === "TESTING"
          ? "DEVELOPMENT_ACCESS_DENIED"
          : "TENANT_NOT_ELIGIBLE",
        `Tenant '${companyId || "none"}' not eligible for flag '${flagKey}'`,
        trace,
        { routeId: flag.flagKey, status: flag.status, accessScope: flag.accessScope }
      );
    }
  } else {
    trace.push({ step: 8, name: "Whitelist & Rollout", outcome: "SKIP", detail: "Global ACTIVE flag" });
  }

  const depRes = evaluateDependencyAvailability({
    dependencies: flag.dependencies || [],
    bundle,
    index,
    environment: env,
    companyId,
    userId: context.user?.id,
    userRole,
    isSuperAdminOwnedStore,
    now,
  });
  if (!depRes.ok) {
    trace.push({ step: 9, name: "Dependencies", outcome: "FAIL", detail: depRes.reason || "Dependency unavailable" });
    return makeDeny(startMs, env, 503, "DEPENDENCY_UNAVAILABLE", depRes.reason || "Dependency unavailable", trace, {
      routeId: flag.flagKey,
      status: flag.status,
      accessScope: flag.accessScope,
    });
  }
  trace.push({ step: 9, name: "Dependencies", outcome: "PASS", detail: "All dependencies available" });

  if ((flag.requiredPlanTier || flag.requiredSubscriptionGate) && companyId && !isSuperAdmin) {
    const subCheck = await checkSubscriptionEntitlement({
      companyId,
      requiredPlanTier: flag.requiredPlanTier,
      requiredSubscriptionGate: flag.requiredSubscriptionGate,
      override: context.subscriptionOverride,
    });
    if (!subCheck.allowed) {
      trace.push({ step: 10, name: "Subscription", outcome: "FAIL", detail: subCheck.reason });
      return makeDeny(startMs, env, 403, "SUBSCRIPTION_REQUIRED", subCheck.reason, trace, {
        routeId: flag.flagKey,
        status: flag.status,
        accessScope: flag.accessScope,
      });
    }
    trace.push({ step: 10, name: "Subscription", outcome: "PASS", detail: subCheck.reason });
  } else {
    trace.push({ step: 10, name: "Subscription", outcome: "SKIP", detail: "No subscription check required" });
  }

  if (isExpired(flag.expiresAt, now)) {
    trace.push({ step: 11, name: "Expiry", outcome: "FAIL", detail: `Flag expired at ${flag.expiresAt}` });
    return makeDeny(startMs, env, 403, "ACCESS_EXPIRED", `Feature '${flagKey}' expired`, trace, {
      routeId: flag.flagKey,
      status: flag.status,
      accessScope: flag.accessScope,
    });
  }
  trace.push({ step: 11, name: "Expiry", outcome: "PASS", detail: "Active window" });
  trace.push({ step: 12, name: "Final Decision", outcome: "PASS", detail: `Feature '${flagKey}' enabled` });

  return makeAllow(startMs, env, `FEATURE_ENABLED (${flagKey})`, trace, {
    routeId: flag.flagKey,
    status: flag.status,
    accessScope: flag.accessScope,
    matchedWhitelistId,
  });
}
