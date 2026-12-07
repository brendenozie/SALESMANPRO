import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { runLmsInactivityNudgeJob } from "@/lib/lms/inactivityNudgeService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }
  return handleTrigger(req);
}

export async function POST(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }
  return handleTrigger(req);
}

async function handleTrigger(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const authHeader = req.headers.get("authorization");
    const bearerSecret = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    const cronSecret =
      req.headers.get("x-cron-secret") || bearerSecret || searchParams.get("secret");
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
            { success: false, error: "Forbidden: Global nudge trigger requires SUPER_ADMIN" },
            { status: 403 }
          );
        }
      } else {
        const scope = await resolveAuthorizedCompany(user, requestedCompanyId);
        if (!scope.authorized) {
          return NextResponse.json(
            { success: false, error: scope.error || "Forbidden" },
            { status: scope.status }
          );
        }
      }
    }

    const result = await runLmsInactivityNudgeJob({
      companyId: requestedCompanyId,
      dryRun,
    });

    return NextResponse.json({ success: true, data: result });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to execute inactivity nudge job" },
      { status: 500 }
    );
  }
}
