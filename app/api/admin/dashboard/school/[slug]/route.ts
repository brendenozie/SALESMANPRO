/**
 * GET /api/admin/dashboard/school/[slug]
 *
 * School Admin / Principal dashboard payload by slug.
 * Enforces:
 * - Authenticated session
 * - Strict tenant membership via resolveAuthorizationContext
 * - EducationModel separation (blocks ONLINE_COURSES / TRAINING_INSTITUTE)
 * - Role & permission checks (blocks STUDENT/PARENT/unauthorized staff; gates finance)
 */

import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { resolveAuthorizationContext } from "@/lib/rbac";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";
import { getPrincipalDashboardData } from "@/lib/school/schoolService";

const SCHOOL_ADMIN_ROLES = new Set([
  "SUPER_ADMIN",
  "ADMIN",
  "PRINCIPAL",
  "HEAD_TEACHER",
  "HEADTEACHER",
  "HEAD_OF_SCHOOL",
  "SCHOOL_HEAD",
  "EDUCATIONAL_ADMIN",
  "EDUCATIONAL_LEADER",
  "EDUCATIONAL_MANAGER",
  "EDUCATIONAL_COORDINATOR",
  "EDUCATIONAL_DIRECTOR",
  "EDUCATIONAL_SUPERVISOR",
  "EDUCATIONAL_ADMINISTRATOR",
  "EDUCATIONAL_OFFICER",
]);

const FINANCE_ROLES = new Set([
  "SUPER_ADMIN",
  "ADMIN",
  "PRINCIPAL",
  "HEAD_TEACHER",
  "HEADTEACHER",
  "HEAD_OF_SCHOOL",
  "SCHOOL_HEAD",
  "ACCOUNTANT",
  "FINANCE",
  "FINANCE_OFFICER",
]);

export const GET = withApiHandler(
  async (request: NextRequest, { params }: { params?: { slug?: string } }) => {
    const session = await getAuthSession();
    const user = session?.user as any;
    if (!user?.id) {
      return formatResponse(false, null, "Unauthorized", 401);
    }

    const slug = params?.slug;
    const { searchParams } = new URL(request.url);
    const companyIdParam = searchParams.get("companyId");
    const identifier = slug || companyIdParam;

    if (!identifier) {
      return formatResponse(false, null, "Company identifier required", 400);
    }

    const company = await findCompanyCached(identifier, "api");
    if (!company) {
      return formatResponse(false, null, "School not found", 404);
    }

    const roleUpper = String(user.role || "").toUpperCase();
    const taxonomy = resolveVerticalTaxonomy(company as any, company.slug, roleUpper);
    if (
      taxonomy.educationModel === "ONLINE_COURSES" ||
      taxonomy.educationModel === "TRAINING_INSTITUTE" ||
      (!taxonomy.isPhysicalSchoolCategory && taxonomy.educationModel !== "SCHOOL" && taxonomy.educationModel !== "HYBRID")
    ) {
      return formatResponse(
        false,
        null,
        "School Admin dashboard is only available for School or Hybrid tenants.",
        403
      );
    }

    const authCtx = await resolveAuthorizationContext(user, company.id);
    if (!authCtx.authorized) {
      return formatResponse(false, null, "Cross-tenant or inactive account access denied", 403);
    }

    const hasSchoolAccess =
      authCtx.isSuperAdmin ||
      authCtx.isCompanyOwner ||
      SCHOOL_ADMIN_ROLES.has(roleUpper) ||
      authCtx.permissionSet.has("school.view") ||
      authCtx.permissionSet.has("school.manage");

    if (!hasSchoolAccess) {
      return formatResponse(
        false,
        null,
        "Insufficient permissions to access School Admin dashboard",
        403
      );
    }

    const includeFinance =
      authCtx.isSuperAdmin ||
      authCtx.isCompanyOwner ||
      FINANCE_ROLES.has(roleUpper) ||
      authCtx.permissionSet.has("finance.view") ||
      authCtx.permissionSet.has("school.manage");

    const academicYearId = searchParams.get("academicYearId") || undefined;
    const termId = searchParams.get("termId") || undefined;
    const academicLevelId = searchParams.get("academicLevelId") || undefined;

    const payload = await getPrincipalDashboardData(company.id, company.slug, {
      academicYearId,
      termId,
      academicLevelId,
      includeFinance,
    });

    return formatResponse(true, payload, "School dashboard data retrieved", 200);
  },
  { requireAuth: true }
);
