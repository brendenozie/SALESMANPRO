import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { invalidateUserAuthCache, recordRbacAuditLog } from "@/lib/rbac";

const emergencyActionSchema = z.object({
  action: z.enum(["revoke_user_sessions", "suspend_user", "reactivate_user"]),
  targetUserId: z.string().trim().min(1),
  reason: z.string().trim().max(500).optional(),
});

/**
 * GET /api/super-admin/rbac/overview
 *
 * Platform-wide RBAC governance & audit summary strictly for SUPER_ADMIN.
 */
export const GET = withApiHandler(
  async (req: NextRequest) => {
    const companyId = new URL(req.url).searchParams.get("companyId") || undefined;
    const limit = Math.min(parseInt(new URL(req.url).searchParams.get("limit") || "50", 10) || 50, 200);

    const [totalRoles, activeStaff, suspendedStaff, pendingInvites, recentAudits] = await Promise.all([
      prisma.role.count({ where: companyId && isValidObjectId(companyId) ? { companyId } : {} }),
      prisma.staffProfile.count({
        where: {
          employmentStatus: "ACTIVE",
          ...(companyId && isValidObjectId(companyId) ? { companyId } : {}),
        },
      }),
      (prisma.staffProfile as any).count({
        where: {
          suspendedAt: { not: null },
          ...(companyId && isValidObjectId(companyId) ? { companyId } : {}),
        },
      }),
      (prisma as any).staffInvitation.count({
        where: {
          status: "PENDING",
          ...(companyId && isValidObjectId(companyId) ? { companyId } : {}),
        },
      }),
      (prisma as any).rbacAuditLog.findMany({
        where: companyId && isValidObjectId(companyId) ? { companyId } : {},
        orderBy: { createdAt: "desc" },
        take: limit,
      }),
    ]);

    return formatResponse(
      true,
      {
        summary: {
          totalRoles,
          activeStaff,
          suspendedStaff,
          pendingInvites,
        },
        recentAudits,
      },
      "Platform RBAC overview fetched",
      200,
    );
  },
  {
    requireAuth: true,
    requireTenant: false,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN"],
  },
);

/**
 * POST /api/super-admin/rbac/overview
 *
 * Super Admin emergency RBAC actions: revoke sessions, suspend, or reactivate any user.
 */
export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const parsed = await parseJsonBody(req, emergencyActionSchema);
    if (!parsed.success) return parsed.response;
    const { action, targetUserId, reason } = parsed.data;

    if (!isValidObjectId(targetUserId)) {
      return formatResponse(false, null, "Invalid targetUserId", 400);
    }

    const target = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, email: true, name: true, companyId: true, role: true },
    });
    if (!target) {
      return formatResponse(false, null, "Target user not found", 404);
    }

    if (action === "revoke_user_sessions") {
      await (prisma.user as any).update({
        where: { id: targetUserId },
        data: { authVersion: { increment: 1 } },
      });
    } else if (action === "suspend_user") {
      await (prisma.user as any).update({
        where: { id: targetUserId },
        data: { isActive: false, status: "SUSPENDED", authVersion: { increment: 1 } },
      });
    } else if (action === "reactivate_user") {
      await (prisma.user as any).update({
        where: { id: targetUserId },
        data: { isActive: true, status: "ACTIVE" },
      });
    }

    await invalidateUserAuthCache(targetUserId, target.companyId);

    if (target.companyId) {
      await recordRbacAuditLog({
        companyId: target.companyId,
        actorUserId: context.user!.id,
        actorName: context.user!.name,
        actorEmail: context.user!.email,
        targetUserId,
        action:
          action === "suspend_user"
            ? "STAFF_SUSPENDED"
            : action === "reactivate_user"
              ? "STAFF_REACTIVATED"
              : "STAFF_SESSIONS_REVOKED",
        summary: `SUPER_ADMIN executed ${action} on ${target.email}${reason ? `: ${reason}` : ""}`,
      });
    }

    return formatResponse(true, { targetUserId, action }, `Successfully executed ${action}`, 200);
  },
  {
    requireAuth: true,
    requireTenant: false,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN"],
  },
);
