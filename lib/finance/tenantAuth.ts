import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { verifyAuth } from "@/lib/verifyAuth";
import { resolveAuthorizedCompany, isValidObjectId } from "@/lib/auth/tenantScope";
import { formatResponse } from "@/lib/formatResponse";

export interface AuthorizedTenantResult {
  authorized: true;
  companyId: string;
  userId: string;
  userRole?: string;
}

export interface UnauthorizedTenantResult {
  authorized: false;
  response: Response;
}

/**
 * Authenticates the caller and resolves/verifies the authorized companyId
 * from query parameters or explicit identifier (ObjectId or company slug).
 */
export async function authorizeFinanceTenant(
  req: NextRequest | Request,
  explicitCompanyId?: string | null,
  explicitSlug?: string | null
): Promise<AuthorizedTenantResult | UnauthorizedTenantResult> {
  const authResult = await verifyAuth(req as NextRequest);
  if (!authResult.success || !authResult.user) {
    return {
      authorized: false,
      response: formatResponse(false, null, authResult.error || "Unauthorized: Valid session required", 401),
    };
  }
  const authUser = authResult.user;

  const { searchParams } = new URL(req.url);
  const rawCompanyId =
    explicitCompanyId ??
    searchParams.get("companyId") ??
    searchParams.get("schoolId");
  const rawSlug = explicitSlug ?? searchParams.get("slug");

  let targetCompanyId: string | null | undefined = rawCompanyId?.trim() || null;

  if (!targetCompanyId && rawSlug?.trim()) {
    const slugVal = rawSlug.trim();
    const company = await prisma.company.findFirst({
      where: {
        OR: [
          ...(isValidObjectId(slugVal) ? [{ id: slugVal }] : []),
          { slug: slugVal },
        ],
      },
      select: { id: true },
    });
    if (!company) {
      return {
        authorized: false,
        response: formatResponse(false, null, "Company not found", 404),
      };
    }
    targetCompanyId = company.id;
  }

  const tenantScope = await resolveAuthorizedCompany(authUser, targetCompanyId);
  if (!tenantScope.authorized || !tenantScope.companyId) {
    return {
      authorized: false,
      response: formatResponse(
        false,
        null,
        tenantScope.error || "Forbidden: Tenant isolation check failed",
        tenantScope.status || 403
      ),
    };
  }

  return {
    authorized: true,
    companyId: tenantScope.companyId,
    userId: authUser.id,
    userRole: authUser.role,
  };
}
