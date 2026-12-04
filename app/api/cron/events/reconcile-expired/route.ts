import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { releaseExpiredPendingEventPurchases } from "@/lib/events/paymentReconciliation";

async function authorizeCronOrSuperAdmin(request: Request): Promise<boolean> {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true;
  }
  const session = await getServerSession(authOptions);
  const role = (session?.user as any)?.role;
  return role === "SUPER_ADMIN";
}

export async function POST(request: Request) {
  const authorized = await authorizeCronOrSuperAdmin(request);
  if (!authorized) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const rawMinutes = Number(url.searchParams.get("maxAgeMinutes") || 30);
    const maxAgeMinutes = Number.isFinite(rawMinutes) && rawMinutes >= 5 ? rawMinutes : 30;
    const companyId = url.searchParams.get("companyId") || undefined;

    const summary = await releaseExpiredPendingEventPurchases({
      maxAgeMinutes,
      companyId,
    });

    return NextResponse.json({ success: true, data: summary });
  } catch (err: any) {
    console.error("[CRON_EVENT_RECONCILE_EXPIRED_ERROR]", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Reconciliation run failed" },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  return POST(request);
}
