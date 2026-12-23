/**
 * lib/ai/authHelper.ts
 *
 * Secure Authentication and Tenant Isolation Helper for AI APIs.
 */

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { AIPlatformError } from "./types";
import { isUnset } from "@/lib/isUnset";

export interface AuthenticatedAIContext {
  userId: string;
  userEmail: string;
  companyId: string;
  companyName: string;
  role: string;
  isFirstStore?: boolean;
}

export async function resolveAIAuth(req?: Request): Promise<AuthenticatedAIContext> {
  const session = (await getServerSession(authOptions as any)) as {
    user?: { email?: string | null; name?: string | null; id?: string };
  } | null;

  if (!session?.user?.email) {
    throw new AIPlatformError("UNAUTHORIZED", "Authentication required to access AI services", 401);
  }

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: {
      id: true,
      email: true,
      role: true,
      companyId: true,
      company: {
        select: { id: true, name: true, deletedAt: true },
      },
    },
  });

  if (!user) {
    throw new AIPlatformError("UNAUTHORIZED", "User record not found", 401);
  }

  // Allow explicit companyId from query/header if user has access or is Admin/Owner
  let targetCompanyId = user.companyId || user.company?.id;

  if (req) {
    const url = new URL(req.url);
    const requestedCompanyId = url.searchParams.get("companyId") || req.headers.get("x-company-id");

    if (requestedCompanyId && requestedCompanyId !== targetCompanyId) {
      // Verify user owns or is staff/agent of requested company.
      // ONLY SUPER_ADMIN is allowed to switch to an unowned/unaffiliated company.
      const [company, staffMember, salesAgent] = await Promise.all([
        prisma.company.findFirst({
          where: {
            id: requestedCompanyId,
            AND: isUnset("deletedAt"),
            OR: [
              { userId: user.id },
              { id: user.companyId || "" },
            ],
          },
          select: { id: true, name: true },
        }),
        prisma.staffProfile.findFirst({
          where: { userId: user.id, companyId: requestedCompanyId, employmentStatus: "ACTIVE" },
          select: { companyId: true },
        }).catch(() => null),
        prisma.salesAgent.findFirst({
          where: { userId: user.id, companyId: requestedCompanyId },
          select: { companyId: true },
        }).catch(() => null),
      ]);

      if (company || staffMember?.companyId || salesAgent?.companyId) {
        targetCompanyId = requestedCompanyId;
      } else if (user.role === "SUPER_ADMIN") {
        targetCompanyId = requestedCompanyId;
      } else {
        throw new AIPlatformError(
          "UNAUTHORIZED",
          "Cross-tenant access forbidden. You do not own or have permission to access the requested company tenant.",
          403,
        );
      }
    }
  }

  if (!targetCompanyId) {
    // Attempt to find any active company owned by user, or where user is active staff / sales agent
    const [ownedCompany, staffProfile, salesAgent] = await Promise.all([
      prisma.company.findFirst({
        where: { userId: user.id, AND: isUnset("deletedAt") },
        select: { id: true, name: true },
      }),
      prisma.staffProfile.findFirst({
        where: { userId: user.id, employmentStatus: "ACTIVE" },
        select: { companyId: true },
      }).catch(() => null),
      prisma.salesAgent.findFirst({
        where: { userId: user.id },
        select: { companyId: true },
      }).catch(() => null),
    ]);

    if (ownedCompany) {
      targetCompanyId = ownedCompany.id;
    } else if (staffProfile?.companyId) {
      targetCompanyId = staffProfile.companyId;
    } else if (salesAgent?.companyId) {
      targetCompanyId = salesAgent.companyId;
    } else {
      // Check if user has zero active stores - allow free first store onboarding
      const ownedCount = await prisma.company.count({
        where: { userId: user.id, AND: isUnset("deletedAt") },
      });

      if (ownedCount === 0) {
        return {
          userId: user.id,
          userEmail: user.email,
          companyId: "first_store_onboarding",
          companyName: "First Store Onboarding",
          role: user.role || "USER",
          isFirstStore: true,
        };
      }

      throw new AIPlatformError(
        "TENANT_NOT_FOUND",
        "No active company tenant associated with this account. Please create or join a store to use AI features.",
        403,
      );
    }
  }

  let companyName = "Store";
  if (targetCompanyId && /^[0-9a-fA-F]{24}$/.test(targetCompanyId)) {
    const company = await prisma.company.findUnique({
      where: { id: targetCompanyId },
      select: { id: true, name: true },
    }).catch(() => null);
    if (company?.name) companyName = company.name;
  }

  if (req) {
    try {
      const { evaluateRouteAccess } = await import("@/lib/route-access/evaluator");
      const reqUrl = new URL(req.url);
      const requestedCompanyId =
        reqUrl.searchParams.get("companyId") || req.headers.get("x-company-id") || undefined;
      const decision = await evaluateRouteAccess({
        pathname: reqUrl.pathname,
        httpMethod: req.method || "GET",
        user: { id: user.id, email: user.email, role: user.role || "USER", companyId: user.companyId },
        authoritativeCompanyId:
          targetCompanyId && targetCompanyId !== "first_store_onboarding" ? targetCompanyId : undefined,
        unverifiedCompanyId: requestedCompanyId,
      });
      if (!decision.allowed) {
        const aiCode =
          decision.code === "UNAUTHORIZED"
            ? "UNAUTHORIZED"
            : decision.code === "POLICY_UNAVAILABLE"
              ? "AI_TEMPORARILY_UNAVAILABLE"
              : decision.code === "TENANT_SPOOFING_DETECTED"
                ? "CROSS_TENANT_FORBIDDEN"
                : "AI_KILLED";
        throw new AIPlatformError(aiCode, decision.publicMessage, decision.httpStatus, {
          routeAccessCode: decision.code,
        });
      }
    } catch (err) {
      if (err instanceof AIPlatformError) throw err;
    }
  }

  return {
    userId: user.id,
    userEmail: user.email,
    companyId: targetCompanyId,
    companyName,
    role: user.role || "USER",
    isFirstStore: false,
  };
}

export async function requireSuperAdmin(req?: Request): Promise<{
  id: string;
  email: string;
  name?: string | null;
  role: string;
}> {
  const session = (await getServerSession(authOptions as any)) as {
    user?: { email?: string | null; name?: string | null; id?: string };
  } | null;

  if (!session?.user?.email) {
    throw new AIPlatformError("UNAUTHORIZED", "Authentication required", 401);
  }

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { id: true, email: true, name: true, role: true },
  });

  if (!user) {
    throw new AIPlatformError("UNAUTHORIZED", "User record not found", 401);
  }

  // Strict Super Admin security enforcement
  if (user.role !== "SUPER_ADMIN") {
    throw new AIPlatformError(
      "UNAUTHORIZED",
      "Super Admin privileges required to access this AI control center",
      403,
    );
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
}
