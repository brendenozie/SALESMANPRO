import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { processDuePackageRenewals } from "@/lib/packages/packageRenewalWorker";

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
    const dryRun = url.searchParams.get("dryRun") === "true";
    const companyId = url.searchParams.get("companyId") || undefined;

    const summary = await processDuePackageRenewals({ dryRun, companyId });
    return NextResponse.json({ success: true, data: summary });
  } catch (err: any) {
    console.error("[CRON_PACKAGE_RENEWALS_ERROR]", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Renewal run failed" },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  return POST(request);
}
