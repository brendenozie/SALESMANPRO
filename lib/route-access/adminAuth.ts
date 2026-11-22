/**
 * lib/route-access/adminAuth.ts
 *
 * Strict Authorization & Security Guard for the Route & Feature Access Control Center.
 *
 * Security Invariants:
 * - Only verified platform SUPER_ADMIN users may mutate route policies, feature flags,
 *   whitelists, global config, reconciliation, or emergency snapshots.
 * - Ordinary store ADMINs, STAFF, AGENTS, and even GHUBA_ADMIN cannot modify platform
 *   route controls or grant themselves elevated permissions.
 * - Verifies session identity against the live User document in MongoDB.
 * - Enforces CSRF Origin validation and per-actor mutation rate limiting.
 */

import crypto from "node:crypto";
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { verifyAuth } from "@/lib/verifyAuth";
import { getAuthSession } from "@/lib/auth";
import { normalizeRole } from "@/lib/auth/authorization";

export class RouteAccessAdminError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 403
  ) {
    super(message);
    this.name = "RouteAccessAdminError";
  }
}

export interface VerifiedRouteAccessAdmin {
  id: string;
  email: string;
  name: string;
  role: string;
  correlationId: string;
  ipAddress: string;
  userAgent: string;
}

const mutationRateMap = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const MAX_MUTATIONS_PER_MIN = 60;

function enforceAdminMutationRateLimit(actorId: string): void {
  const now = Date.now();
  const recent = (mutationRateMap.get(actorId) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= MAX_MUTATIONS_PER_MIN) {
    throw new RouteAccessAdminError(
      "RATE_LIMIT_EXCEEDED",
      "Too many route-access policy mutations in a short window. Please wait a moment.",
      429
    );
  }
  recent.push(now);
  mutationRateMap.set(actorId, recent);
}

/**
 * Prevents privilege escalation:
 * - Only SUPER_ADMIN can manage SUPER_ADMIN_ONLY routes or platform config.
 * - No actor can grant roles higher than their own rank.
 */
export function assertNoPrivilegeEscalation(params: {
  actorRole: string;
  targetRequiredRoles?: string[];
  targetAccessScope?: string;
}): void {
  const actorUpper = normalizeRole(params.actorRole);
  if (actorUpper !== "SUPER_ADMIN") {
    throw new RouteAccessAdminError(
      "PRIVILEGE_ESCALATION_BLOCKED",
      "Forbidden: Only SUPER_ADMIN may modify Route & Feature Access policies.",
      403
    );
  }
}

/**
 * Verifies the incoming request belongs to an active, live-DB-confirmed SUPER_ADMIN.
 */
export async function requireRouteAccessSuperAdmin(
  req: Request | NextRequest,
  options: { isMutation?: boolean } = {}
): Promise<VerifiedRouteAccessAdmin> {
  const correlationId =
    req.headers.get("x-correlation-id") ||
    req.headers.get("x-request-id") ||
    crypto.randomUUID();

  const ipAddress =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";

  const userAgent = req.headers.get("user-agent") || "unknown";

  const method = (req.method || "GET").toUpperCase();
  const isMutatingMethod =
    options.isMutation ?? ["POST", "PUT", "PATCH", "DELETE"].includes(method);

  if (isMutatingMethod) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("host");
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (
          originHost !== host &&
          !originHost.endsWith(".salesmanpro.store") &&
          !originHost.endsWith(".salesmanpro.site") &&
          !originHost.includes("localhost") &&
          !originHost.includes("127.0.0.1")
        ) {
          throw new RouteAccessAdminError(
            "CSRF_ORIGIN_MISMATCH",
            "Cross-origin policy mutation blocked by security policy.",
            403
          );
        }
      } catch (err) {
        if (err instanceof RouteAccessAdminError) throw err;
      }
    }
  }

  let userId: string | undefined;
  let userEmail: string | undefined;

  const tokenRes = await verifyAuth(req as NextRequest);
  if (tokenRes.success && tokenRes.user) {
    userId = tokenRes.user.id;
    userEmail = tokenRes.user.email;
  } else {
    const session = await getAuthSession();
    const sUser = session?.user as any;
    if (sUser) {
      userId = sUser.id;
      userEmail = sUser.email;
    }
  }

  if (!userId && !userEmail) {
    throw new RouteAccessAdminError(
      "UNAUTHENTICATED",
      "Authentication required to access Route & Feature Access Control Center.",
      401
    );
  }

  // Always verify against live MongoDB user record (fail closed if DB unavailable)
  let dbUser: any = null;
  try {
    dbUser = await prisma.user.findUnique({
      where: userId ? { id: userId } : { email: userEmail!.toLowerCase().trim() },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        deletedAt: true,
      },
    });
  } catch {
    throw new RouteAccessAdminError(
      "POLICY_DB_UNAVAILABLE",
      "Unable to verify Super Admin authority because database is unavailable.",
      503
    );
  }

  if (!dbUser || dbUser.deletedAt || dbUser.isActive === false) {
    throw new RouteAccessAdminError(
      "ACCOUNT_INACTIVE",
      "Administrator account not found or inactive.",
      401
    );
  }

  const dbRoleUpper = normalizeRole(dbUser.role);
  if (dbRoleUpper !== "SUPER_ADMIN") {
    throw new RouteAccessAdminError(
      "SUPER_ADMIN_REQUIRED",
      "Access Denied: Strictly restricted to platform SUPER_ADMIN accounts.",
      403
    );
  }

  if (isMutatingMethod) {
    enforceAdminMutationRateLimit(dbUser.id);
  }

  return {
    id: dbUser.id,
    email: dbUser.email,
    name: dbUser.name || dbUser.email,
    role: dbRoleUpper,
    correlationId,
    ipAddress,
    userAgent,
  };
}
