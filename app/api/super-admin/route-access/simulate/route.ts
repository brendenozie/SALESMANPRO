import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { requireRouteAccessSuperAdmin, RouteAccessAdminError } from "@/lib/route-access/adminAuth";
import { evaluateFeatureFlag, evaluateRouteAccess } from "@/lib/route-access/evaluator";

export const dynamic = "force-dynamic";

const simulateSchema = z.object({
  targetType: z.enum(["ROUTE", "FEATURE_FLAG"]).default("ROUTE"),
  pathname: z.string().default("/"),
  httpMethod: z.string().default("GET"),
  routeId: z.string().optional(),
  flagKey: z.string().optional(),
  environment: z.enum(["development", "staging", "production"]).optional(),
  role: z.string().default("USER"),
  userId: z.string().optional(),
  companyId: z.string().optional().nullable(),
  unverifiedCompanyId: z.string().optional().nullable(),
  authenticated: z.boolean().default(true),
  planName: z.string().optional(),
  subscriptionActive: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  try {
    await requireRouteAccessSuperAdmin(req, { isMutation: false });
    const parsed = await parseJsonBody(req, simulateSchema);
    if (!parsed.success) return parsed.response;
    const b = parsed.data;

    const user = b.authenticated
      ? {
          id: b.userId || "sim-user-01",
          email: "simulator@salesmanpro.store",
          role: b.role,
          companyId: b.companyId || null,
          emailVerified: true,
          isActive: true,
          hasTenantAccess: Boolean(b.companyId),
        }
      : null;

    const subOverride = b.planName
      ? {
          planName: b.planName,
          tierWeight: b.planName.toLowerCase().includes("growth")
            ? 4
            : b.planName.toLowerCase().includes("pro") || b.planName.toLowerCase().includes("enterprise")
            ? 3
            : b.planName.toLowerCase().includes("business") || b.planName.toLowerCase().includes("starter")
            ? 2
            : 1,
          isActive: b.subscriptionActive ?? true,
        }
      : undefined;

    const decision =
      b.targetType === "FEATURE_FLAG" && b.flagKey
        ? await evaluateFeatureFlag(b.flagKey, {
            pathname: b.pathname ?? "/",
            environment: b.environment,
            user,
            authoritativeCompanyId: b.companyId || null,
            unverifiedCompanyId: b.unverifiedCompanyId || null,
            subscriptionOverride: subOverride,
            skipCache: true,
          })
        : await evaluateRouteAccess({
            pathname: b.pathname ?? "/",
            httpMethod: b.httpMethod ?? "GET",
            routeId: b.routeId,
            environment: b.environment,
            user,
            authoritativeCompanyId: b.companyId || null,
            unverifiedCompanyId: b.unverifiedCompanyId || null,
            subscriptionOverride: subOverride,
            skipCache: true,
          });

    return NextResponse.json({ success: true, data: decision });
  } catch (err: any) {
    const status = err instanceof RouteAccessAdminError ? err.statusCode : 500;
    return NextResponse.json(
      { success: false, error: err?.message || "Simulation failed" },
      { status }
    );
  }
}
