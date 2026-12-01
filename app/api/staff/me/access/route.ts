import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  getAuthorizedStores,
  getRecommendedStaffLandingPath,
  resolveAuthorizationContext,
} from "@/lib/rbac";

/**
 * GET /api/staff/me/access?companyId=...
 *
 * Cross-platform (Web, Desktop, Android) authoritative endpoint returning
 * the authenticated user's live effective permissions, authorized stores,
 * access scope, and recommended landing path.
 */
export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const requestedCompanyId =
      new URL(req.url).searchParams.get("companyId") ||
      req.headers.get("x-company-id") ||
      context.companyId ||
      (context.user as any)?.companyId ||
      undefined;

    const authCtx = await resolveAuthorizationContext(
      context.user as any,
      requestedCompanyId,
    );

    if (!authCtx.authorized) {
      return formatResponse(
        false,
        null,
        authCtx.reason || "Account or staff authorization is not active",
        authCtx.httpStatus || 403,
      );
    }

    const [authorizedStores, company] = await Promise.all([
      getAuthorizedStores(authCtx),
      authCtx.companyId
        ? prisma.company.findUnique({
            where: { id: authCtx.companyId },
            select: { id: true, name: true, slug: true, category: true },
          })
        : Promise.resolve(null),
    ]);

    const recommendedLandingPath = company?.slug
      ? getRecommendedStaffLandingPath(company.slug, authCtx.permissionSet)
      : "/dashboards";

    return formatResponse(
      true,
      {
        userId: authCtx.userId,
        userRole: authCtx.userRole,
        isSuperAdmin: authCtx.isSuperAdmin,
        isCompanyOwner: authCtx.isCompanyOwner,
        isStaff: authCtx.isStaff,
        staffProfileId: authCtx.staffProfileId,
        roleId: authCtx.roleId,
        roleName: authCtx.roleName,
        employmentStatus: authCtx.employmentStatus,
        accessScope: authCtx.accessScope,
        assignedLocationIds: authCtx.assignedLocationIds,
        permissions: authCtx.permissions,
        company,
        authorizedStores,
        recommendedLandingPath,
      },
      "Effective staff access resolved",
      200,
    );
  },
  {
    requireAuth: true,
    requireTenant: false,
    requireRateLimit: true,
  },
);
