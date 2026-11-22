/**
 * lib/route-access/cache.ts
 *
 * Multi-tier Route & Feature Access Cache with PM2 Cluster Synchronization.
 * - Tier 1 (L1): Fast per-process in-memory Map (sub-millisecond hot-path lookup)
 * - Tier 2 (L2): Shared Redis cache via lib/cache.ts with tenant-isolated keys
 * - Cluster Sync: Policy version counter + Redis Pub/Sub invalidation broadcast
 *   across all PM2 cluster workers.
 */

import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import redisConnection, { createRedisSubscriber, isRedisAvailable } from "@/lib/redis";
import { CompiledRouteIndex } from "./matcher";
import { EvaluationDecision, RouteAccessBundle } from "./types";

const REDIS_BUNDLE_KEY = "route_access:bundle:v1";
const REDIS_VERSION_KEY = "route_access:policy_version";
const REDIS_INVALIDATION_CHANNEL = "route_access:invalidate";

const L1_BUNDLE_TTL_MS = 5_000;
const L1_DECISION_TTL_MS = 10_000;
const L1_MAX_DECISIONS = 2000;

interface L1BundleState {
  bundle: RouteAccessBundle;
  compiledIndex: CompiledRouteIndex;
  policyVersion: number;
  expiresAt: number;
}

interface L1DecisionEntry {
  decision: EvaluationDecision;
  policyVersion: number;
  expiresAt: number;
}

declare global {
  var __routeAccessL1Bundle: L1BundleState | null | undefined;
  var __routeAccessL1Decisions: Map<string, L1DecisionEntry> | undefined;
  var __routeAccessLocalVersion: number | undefined;
  var __routeAccessPubSubStarted: boolean | undefined;
}

function getDecisionMap(): Map<string, L1DecisionEntry> {
  if (!globalThis.__routeAccessL1Decisions) {
    globalThis.__routeAccessL1Decisions = new Map();
  }
  return globalThis.__routeAccessL1Decisions;
}

export function getLocalPolicyVersion(): number {
  return globalThis.__routeAccessLocalVersion ?? 1;
}

function setLocalPolicyVersion(v: number) {
  globalThis.__routeAccessLocalVersion = v;
}

/**
 * Ensures this PM2 worker subscribes to cluster-wide route-access invalidations
 * whenever Redis is active. Safe no-op during build phase or if Redis is offline.
 */
export function ensureClusterCacheSubscription(): void {
  if (globalThis.__routeAccessPubSubStarted) return;
  if (!isRedisAvailable()) return;

  try {
    globalThis.__routeAccessPubSubStarted = true;
    const sub = createRedisSubscriber();
    sub.subscribe(REDIS_INVALIDATION_CHANNEL).catch(() => {});
    sub.on("message", (channel, message) => {
      if (channel === REDIS_INVALIDATION_CHANNEL) {
        try {
          const payload = JSON.parse(message);
          if (typeof payload?.policyVersion === "number") {
            setLocalPolicyVersion(payload.policyVersion);
          }
        } catch {
          // Ignore malformed payload
        }
        flushLocalRouteAccessCaches();
      }
    });
    sub.on("error", () => {
      // Silently ignore subscriber disconnect; L1 TTL + Redis version polling handles sync
    });
  } catch {
    globalThis.__routeAccessPubSubStarted = false;
  }
}

export function flushLocalRouteAccessCaches(): void {
  globalThis.__routeAccessL1Bundle = null;
  getDecisionMap().clear();
}

export async function getClusterPolicyVersion(): Promise<number> {
  if (isRedisAvailable()) {
    try {
      const raw = await redisConnection.get(REDIS_VERSION_KEY);
      if (raw) {
        const parsed = parseInt(raw, 10);
        if (!Number.isNaN(parsed) && parsed > 0) {
          return parsed;
        }
      }
    } catch {
      // Fall back to local version
    }
  }
  return getLocalPolicyVersion();
}

export function getCachedL1Bundle(expectedVersion?: number): L1BundleState | null {
  const entry = globalThis.__routeAccessL1Bundle;
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    globalThis.__routeAccessL1Bundle = null;
    return null;
  }
  if (expectedVersion !== undefined && entry.policyVersion !== expectedVersion) {
    globalThis.__routeAccessL1Bundle = null;
    return null;
  }
  return entry;
}

export function setCachedL1Bundle(
  bundle: RouteAccessBundle,
  compiledIndex: CompiledRouteIndex,
  policyVersion: number
): L1BundleState {
  const state: L1BundleState = {
    bundle,
    compiledIndex,
    policyVersion,
    expiresAt: Date.now() + L1_BUNDLE_TTL_MS,
  };
  globalThis.__routeAccessL1Bundle = state;
  setLocalPolicyVersion(policyVersion);
  return state;
}

export async function getCachedL2Bundle(): Promise<RouteAccessBundle | null> {
  if (!isRedisAvailable()) return null;
  try {
    return await cacheGet<RouteAccessBundle>(REDIS_BUNDLE_KEY);
  } catch {
    return null;
  }
}

export async function setCachedL2Bundle(bundle: RouteAccessBundle): Promise<void> {
  if (!isRedisAvailable()) return;
  try {
    await cacheSet(REDIS_BUNDLE_KEY, bundle, 30, 30);
  } catch {
    // Non-fatal
  }
}

export function buildDecisionCacheKey(params: {
  companyId?: string | null;
  routeId: string;
  method: string;
  role: string;
  userId?: string | null;
  environment: string;
  policyVersion: number;
}): string {
  return buildTenantCacheKey(params.companyId || "anon", "route_access_eval", {
    r: params.routeId,
    m: params.method,
    role: params.role,
    u: params.userId || "anon",
    env: params.environment,
    v: params.policyVersion,
  });
}

export function getCachedDecision(
  key: string,
  expectedVersion: number
): EvaluationDecision | null {
  const map = getDecisionMap();
  const entry = map.get(key);
  if (!entry) return null;
  if (entry.policyVersion !== expectedVersion || Date.now() > entry.expiresAt) {
    map.delete(key);
    return null;
  }
  return entry.decision;
}

export function setCachedDecision(
  key: string,
  decision: EvaluationDecision,
  policyVersion: number
): void {
  const map = getDecisionMap();
  if (map.size >= L1_MAX_DECISIONS) {
    const oldest = map.keys().next().value;
    if (oldest) map.delete(oldest);
  }
  map.set(key, {
    decision,
    policyVersion,
    expiresAt: Date.now() + L1_DECISION_TTL_MS,
  });
}

/**
 * Invalidates L1 + L2 route-access caches, increments policy version, and broadcasts
 * invalidation across all PM2 cluster workers.
 */
export async function invalidateRouteAccessCache(
  reason: string = "policy_update",
  explicitVersion?: number
): Promise<number> {
  const nextVersion = explicitVersion ?? getLocalPolicyVersion() + 1;
  setLocalPolicyVersion(nextVersion);
  flushLocalRouteAccessCaches();

  await cacheDel(REDIS_BUNDLE_KEY).catch(() => {});
  await cacheDel("tenant:*:route_access_eval:*").catch(() => {});

  if (isRedisAvailable()) {
    try {
      await redisConnection.set(REDIS_VERSION_KEY, String(nextVersion));
      await redisConnection.publish(
        REDIS_INVALIDATION_CHANNEL,
        JSON.stringify({ policyVersion: nextVersion, reason, ts: Date.now() })
      );
    } catch {
      // Non-fatal
    }
  }

  return nextVersion;
}
