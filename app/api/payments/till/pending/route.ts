import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import { TillPaymentService } from "@/lib/payments/tillService";
import { getAuthSession } from "@/lib/auth";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";

export async function GET(req: Request) {
  try {
    const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
      return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
    }

    const session = await getAuthSession();
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const user = session.user as any;
    const role = (user.role || "").toUpperCase();

    if (role !== "ADMIN" && role !== "SUPER_ADMIN") {
      return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const stage = (searchParams.get("stage") as any) || (role === "SUPER_ADMIN" ? "ALL" : "ADMIN");
    const queryCompanyId = searchParams.get("companyId");

    let companyId: string | undefined = undefined;
    if (role === "SUPER_ADMIN") {
      companyId = queryCompanyId || undefined;
    } else {
      const scope = await resolveAuthorizedCompany(user, queryCompanyId || user.companyId);
      if (!scope.authorized || !scope.companyId) {
        return NextResponse.json(
          { success: false, error: scope.error || "Forbidden: Not authorized for this company" },
          { status: scope.status || 403 }
        );
      }
      companyId = scope.companyId;
    }

    const queue = await TillPaymentService.getPendingTillQueue({
      companyId,
      stage,
    });

    return NextResponse.json({ success: true, data: queue });
  } catch (err: any) {
    console.error("[TILL_PENDING_GET_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to fetch pending Till payments" },
      { status: 500 },
    );
  }
}
