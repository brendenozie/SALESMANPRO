import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import {
  ADMIN_ROUTE_POLICIES,
  buildPermissionPreview,
  canAccessRoute,
  getAuthorizedStores,
  resolveAuthorizationContext,
} from "@/lib/rbac";

/**
 * GET /api/admin/rbac/simulate?staffId=<id>
 *
 * Read-only Staff Access Simulator for Company Owners, SUPER_ADMINs,
 * and administrators with staff.assign_roles / roles.manage.
 * Never creates or switches a session — strictly computes effective access.
 */
export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId!;
    const staffId = new URL(req.url).searchParams.get("staffId");

    if (!staffId || !isValidObjectId(staffId)) {
      return formatResponse(false, null, "Valid staffId is required", 400);
    }

    const [staff, company] = await Promise.all([
      (prisma.staffProfile as any).findFirst({
        where: { id: staffId, companyId },
        include: {
          user: { select: { id: true, name: true, email: true, role: true, isActive: true, status: true } },
          role: { select: { id: true, name: true, permissions: true } },
        },
      }),
      prisma.company.findUnique({
        where: { id: companyId },
        select: { id: true, slug: true, name: true },
      }),
    ]);

    if (!staff || !staff.user || !company) {
      return formatResponse(false, null, "Staff member not found in this company", 404);
    }

    const simulatedCtx = await resolveAuthorizationContext(
      {
        id: staff.user.id,
        role: staff.user.role,
        companyId,
        isActive: staff.user.isActive,
        status: staff.user.status,
      },
      companyId,
      { bypassCache: true },
    );

    const authorizedStores = await getAuthorizedStores(simulatedCtx);
    const preview = buildPermissionPreview({
      slug: company.slug,
      rolePermissions: simulatedCtx.permissions,
      accessScope: simulatedCtx.accessScope,
      assignedStoreNames: authorizedStores.map((s) => s.name),
    });

    const routeChecks = ADMIN_ROUTE_POLICIES.map((policy) => {
      const path = `/admin/${company.slug}/${policy.prefix}`;
      const result = canAccessRoute(simulatedCtx, path);
      return {
        label: policy.label,
        path,
        allowed: result.allowed,
        reason: result.reason || null,
      };
    });

    return formatResponse(
      true,
      {
        staff: {
          id: staff.id,
          name: staff.user.name,
          email: staff.user.email,
          jobTitle: staff.jobTitle,
          department: staff.department,
          employmentStatus: staff.employmentStatus,
          roleName: simulatedCtx.roleName,
          accessScope: simulatedCtx.accessScope,
          authorized: simulatedCtx.authorized,
          denialReason: simulatedCtx.reason || null,
        },
        authorizedStores,
        preview,
        accessibleRoutes: routeChecks.filter((r) => r.allowed),
        blockedRoutes: routeChecks.filter((r) => !r.allowed),
      },
      "Staff access simulation generated (read-only)",
      200,
    );
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["staff.assign_roles", "roles.manage"],
  },
);
