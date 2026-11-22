import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/verifyAuth";
import { getAuthSession } from "@/lib/auth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { evaluateFeatureFlag } from "@/lib/route-access/evaluator";
import { getRouteAccessRepository } from "@/lib/route-access/repository";

export const dynamic = "force-dynamic";

/**
 * GET /api/route-access/features
 *
 * Returns resolved capability feature flags (boolean map) for the caller's
 * verified user + authoritative tenant context. Never exposes internal flag
 * configurations, whitelist stores, or disabled feature details.
 */
export async function GET(req: NextRequest) {
  try {
    let user: any = null;
    const authRes = await verifyAuth(req);
    if (authRes.success && authRes.user) {
      user = authRes.user;
    } else {
      const session = await getAuthSession();
      user = session?.user || null;
    }

    const { searchParams } = new URL(req.url);
    const requestedCompanyId =
      searchParams.get("companyId") || req.headers.get("x-company-id") || undefined;

    let authoritativeCompanyId: string | null = null;
    if (user?.id) {
      const tenant = await resolveAuthorizedCompany(user, requestedCompanyId);
      if (tenant.authorized && tenant.companyId) {
        authoritativeCompanyId = tenant.companyId;
      }
    }

    const repo = getRouteAccessRepository();
    const bundle = await repo.getPolicyBundle();

    const capabilities: Record<string, boolean> = {};
    for (const flag of bundle.flags) {
      const decision = await evaluateFeatureFlag(
        flag.flagKey,
        {
          pathname: "/api/route-access/features",
          user: user?.id
            ? {
                id: user.id,
                email: user.email,
                role: user.role,
                companyId: user.companyId,
                emailVerified: user.emailVerified,
                isActive: user.isActive,
                hasTenantAccess: user.hasTenantAccess,
              }
            : null,
          authoritativeCompanyId,
          unverifiedCompanyId: requestedCompanyId,
        },
        repo,
        bundle
      );
      capabilities[flag.flagKey] = decision.allowed;
    }

    return NextResponse.json({
      success: true,
      data: {
        capabilities,
        companyId: authoritativeCompanyId,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Unable to resolve feature capabilities" },
      { status: 503 }
    );
  }
}
