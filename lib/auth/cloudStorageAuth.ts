/**
 * lib/auth/cloudStorageAuth.ts
 *
 * Server-side Security & Authorization Guard for the Centralized AWS S3 Cloud Asset Manager.
 *
 * Strictly enforces:
 * - ONLY SUPER_ADMIN and GHUBA_ADMIN are granted access to the Cloud Asset Manager & its APIs.
 * - Ordinary store/company ADMINs, STAFF, RIDERS, EDUCATORS, STUDENTS, and CONSUMERS are strictly blocked (403).
 * - Verifies session identity against the live database record (never trusts client-supplied role headers).
 * - Enforces rate limiting for destructive / bulk storage operations.
 * - Enforces CSRF Origin/Referer validation for state-mutating requests.
 */

import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { verifyAuth } from "@/lib/verifyAuth";
import { getAuthSession } from "@/lib/auth";
import crypto from "crypto";
import { isUnset } from "@/lib/isUnset";

export type AuthorizedStorageAdminRole = "SUPER_ADMIN" | "GHUBA_ADMIN";

export interface AuthorizedStorageAdmin {
  id: string;
  email: string;
  name: string;
  dbRole: string;
  effectiveRole: AuthorizedStorageAdminRole;
  correlationId: string;
  ipAddress: string;
  userAgent: string;
}

export class CloudStorageAuthError extends Error {
  public statusCode: number;
  public code: string;

  constructor(code: string, message: string, statusCode: number = 403) {
    super(message);
    this.name = "CloudStorageAuthError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

// In-memory sliding window rate limiter for destructive/bulk operations per admin ID
const destructiveRateMap = new Map<string, number[]>();
const DESTRUCTIVE_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_DESTRUCTIVE_OPS_PER_MINUTE = 30;

export function enforceDestructiveRateLimit(actorId: string): void {
  const now = Date.now();
  const timestamps = (destructiveRateMap.get(actorId) || []).filter(
    (t) => now - t < DESTRUCTIVE_WINDOW_MS
  );
  if (timestamps.length >= MAX_DESTRUCTIVE_OPS_PER_MINUTE) {
    throw new CloudStorageAuthError(
      "RATE_LIMIT_EXCEEDED",
      "Rate limit exceeded for destructive storage operations. Please wait a moment before retrying.",
      429
    );
  }
  timestamps.push(now);
  destructiveRateMap.set(actorId, timestamps);
}

/**
 * Validates that a storage object key does not contain path traversal or illegal sequences.
 */
export function validateSafeStorageKey(key?: string | null): string {
  if (!key || typeof key !== "string") {
    throw new CloudStorageAuthError("INVALID_OBJECT_KEY", "A valid S3 object key is required.", 400);
  }
  const trimmed = key.trim();
  if (
    !trimmed ||
    trimmed.length > 1024 ||
    trimmed.includes("..") ||
    trimmed.includes("\0") ||
    trimmed.startsWith("/") ||
    trimmed.includes("\\")
  ) {
    throw new CloudStorageAuthError(
      "UNSAFE_OBJECT_KEY",
      "Rejected unsafe or malformed S3 object key.",
      400
    );
  }
  return trimmed;
}

/**
 * Determines whether a database User record + assigned UserRoles qualifies as SUPER_ADMIN or GHUBA_ADMIN,
 * while strictly rejecting ordinary tenant/store ADMINs, STAFF, and CUSTOMERS.
 */
export async function evaluateGlobalStorageRole(user: {
  id: string;
  email: string;
  role?: string | null;
  isActive?: boolean | null;
}): Promise<AuthorizedStorageAdminRole | null> {
  if (user.isActive === false) return null;

  const normalizedRole = String(user.role || "").trim().toUpperCase();
  const normalizedEmail = String(user.email || "").trim().toLowerCase();

  // 1. Explicit SUPER_ADMIN
  if (normalizedRole === "SUPER_ADMIN") {
    return "SUPER_ADMIN";
  }

  // 2. Explicit GHUBA_ADMIN enum role
  if (normalizedRole === "GHUBA_ADMIN") {
    return "GHUBA_ADMIN";
  }

  // 3. Explicit platform ADMIN_EMAIL configured in environment variables
  const envAdminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const envGhubaAdminEmails = (process.env.GHUBA_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (envAdminEmail && normalizedEmail === envAdminEmail) {
    return "GHUBA_ADMIN";
  }
  if (envGhubaAdminEmails.includes(normalizedEmail)) {
    return "GHUBA_ADMIN";
  }

  // 4. Check explicit UserRole RBAC assignment for GHUBA_ADMIN or SUPER_ADMIN
  try {
    const assignedRoles = await prisma.userRole.findMany({
      where: { userId: user.id },
      include: { role: { select: { name: true } } },
    });
    for (const ur of assignedRoles) {
      const rName = String(ur.role?.name || "").trim().toUpperCase();
      if (rName === "SUPER_ADMIN") return "SUPER_ADMIN";
      if (rName === "GHUBA_ADMIN" || rName === "GHUBA MARKETPLACE ADMIN") return "GHUBA_ADMIN";
    }
  } catch {
    // Ignore if UserRole query fails
  }

  // 5. Check if user is an ADMIN specifically owning/assigned to the root "ghuba" marketplace company
  if (normalizedRole === "ADMIN") {
    try {
      const ghubaCompany = await prisma.company.findFirst({
        where: {
          OR: [{ slug: "ghuba" }, { domain: "ghuba.shop" }],
          AND: isUnset("deletedAt"),
        },
        select: { id: true, userId: true },
      });
      if (ghubaCompany && ghubaCompany.userId === user.id) {
        return "GHUBA_ADMIN";
      }
    } catch {
      // Ignore
    }
  }

  // All other roles (including ordinary store/company ADMINs, STAFF, RIDER, USER, CONSUMER) are denied!
  return null;
}

/**
 * Server-side guard for API Route Handlers (`NextRequest` / `Request`).
 * Verifies session, checks live DB user status & role, validates CSRF for mutating methods,
 * and returns the verified `AuthorizedStorageAdmin` context.
 */
export async function requireCloudStorageAdmin(
  req: Request | NextRequest,
  options: { isDestructive?: boolean } = {}
): Promise<AuthorizedStorageAdmin> {
  const correlationId =
    req.headers.get("x-correlation-id") ||
    req.headers.get("x-request-id") ||
    crypto.randomUUID();

  const ipAddress =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";

  const userAgent = req.headers.get("user-agent") || "unknown";

  // CSRF / Origin check for state-changing requests
  const method = (req.method || "GET").toUpperCase();
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("host");
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (
          originHost !== host &&
          !originHost.endsWith(".salesmanpro.store") &&
          !originHost.endsWith(".salesmanpro.site") &&
          !originHost.endsWith(".ghuba.shop") &&
          !originHost.includes("localhost") &&
          !originHost.includes("127.0.0.1")
        ) {
          throw new CloudStorageAuthError(
            "CSRF_ORIGIN_MISMATCH",
            "Cross-origin state mutation blocked by security policy.",
            403
          );
        }
      } catch (e) {
        if (e instanceof CloudStorageAuthError) throw e;
      }
    }
  }

  // Resolve session via JWT token or NextAuth Server Session
  let sessionUserId: string | undefined;
  let sessionEmail: string | undefined;

  const tokenAuth = await verifyAuth(req as NextRequest);
  if (tokenAuth.success && tokenAuth.user) {
    sessionUserId = tokenAuth.user.id;
    sessionEmail = tokenAuth.user.email;
  } else {
    const srvSession = await getAuthSession();
    const sUser = srvSession?.user as any;
    if (sUser) {
      sessionUserId = sUser.id;
      sessionEmail = sUser.email;
    }
  }

  if (!sessionUserId && !sessionEmail) {
    throw new CloudStorageAuthError(
      "UNAUTHENTICATED",
      "Authentication required. Only SUPER_ADMIN and GHUBA_ADMIN may access the Cloud Asset Manager.",
      401
    );
  }

  // Always verify against live database record (never trust browser/JWT role claim alone)
  const dbUser = await prisma.user.findUnique({
    where: sessionUserId ? { id: sessionUserId } : { email: sessionEmail! },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      deletedAt: true,
    },
  });

  if (!dbUser || dbUser.deletedAt || dbUser.isActive === false) {
    throw new CloudStorageAuthError(
      "ACCOUNT_INACTIVE",
      "Administrator account not found or inactive.",
      401
    );
  }

  const effectiveRole = await evaluateGlobalStorageRole(dbUser);

  if (!effectiveRole) {
    throw new CloudStorageAuthError(
      "FORBIDDEN_ROLE",
      "Access Denied: Only SUPER_ADMIN and GHUBA_ADMIN are authorized to access the centralized AWS S3 Cloud Asset Manager. Ordinary store administrators and staff must manage their own store media via their store dashboard.",
      403
    );
  }

  if (options.isDestructive) {
    enforceDestructiveRateLimit(dbUser.id);
  }

  return {
    id: dbUser.id,
    email: dbUser.email,
    name: dbUser.name || dbUser.email,
    dbRole: String(dbUser.role || "USER"),
    effectiveRole,
    correlationId,
    ipAddress,
    userAgent,
  };
}

