import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { deliverWeeklyLearningImpactDigests } from "@/lib/learning-engine/weeklyDigestDeliveryService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  return handleWeeklyDigestTrigger(req);
}

export async function POST(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  return handleWeeklyDigestTrigger(req);
}

async function handleWeeklyDigestTrigger(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const authHeader = req.headers.get("authorization");
    const bearerSecret = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    const cronSecret =
      req.headers.get("x-cron-secret") ||
      bearerSecret ||
      searchParams.get("secret");
    const configuredSecret = process.env.CRON_SECRET;

    const requestedCompanyId = searchParams.get("companyId") || undefined;
    const dryRun = searchParams.get("dryRun") === "true";
    const hasValidCronSecret = Boolean(configuredSecret && cronSecret === configuredSecret);

    if (!hasValidCronSecret) {
      const session = await getAuthSession();
      const user = session?.user as any;
      if (!user) {
        return NextResponse.json(
          { success: false, error: "Unauthorized: Invalid cron secret or session" },
          { status: 401 }
        );
      }

      const isSuperAdmin = String(user.role || "").toUpperCase() === "SUPER_ADMIN";
      if (!requestedCompanyId) {
        if (!isSuperAdmin) {
          return NextResponse.json(
            { success: false, error: "Forbidden: Global digest trigger requires SUPER_ADMIN" },
            { status: 403 }
          );
        }
      } else {
        const authRes = await resolveAuthorizedCompany(user, requestedCompanyId);
        if (!authRes.authorized || !authRes.companyId) {
          return NextResponse.json(
            { success: false, error: "Forbidden: Cross-tenant digest trigger denied" },
            { status: 403 }
          );
        }
      }
    }

    const result = await deliverWeeklyLearningImpactDigests({
      companyId: requestedCompanyId,
      dryRun,
    });

    return NextResponse.json({
      success: true,
      dryRun,
      ...result,
    });
  } catch (error: any) {
    console.error("[Cron Weekly Learning Digest] Failed:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}
