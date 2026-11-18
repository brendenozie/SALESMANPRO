import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { dispatchExpiringMembershipReminders } from "@/server/services/fitnessService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  return handleFitnessExpiryCron(req);
}

export async function POST(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  return handleFitnessExpiryCron(req);
}

async function handleFitnessExpiryCron(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const cronSecret = req.headers.get("x-cron-secret") || searchParams.get("secret");
    const configuredSecret = process.env.CRON_SECRET || "salesmanpro-cron-secret-key-2026";

    const session = await getAuthSession();
    const isSuperAdmin =
      session?.user?.role === "SUPER_ADMIN" || session?.user?.role === "ADMIN";

    if (cronSecret !== configuredSecret && !isSuperAdmin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Invalid cron secret or session" },
        { status: 401 }
      );
    }

    const daysAhead = parseInt(searchParams.get("days") || "7", 10);

    // Find all companies with active fitness memberships
    const companiesWithMemberships = await prisma.fitnessMembership.findMany({
      where: { status: "ACTIVE" },
      select: { companyId: true },
      distinct: ["companyId"],
      take: 500,
    });

    let totalChecked = 0;
    let totalSent = 0;

    for (const row of companiesWithMemberships) {
      const res = await dispatchExpiringMembershipReminders(row.companyId, daysAhead);
      totalChecked += res.checked;
      totalSent += res.sentCount;
    }

    return NextResponse.json({
      success: true,
      message: `Processed ${companiesWithMemberships.length} gym tenant(s). Checked ${totalChecked} expiring memberships; sent ${totalSent} reminder(s).`,
      companiesProcessed: companiesWithMemberships.length,
      totalChecked,
      totalSent,
    });
  } catch (err: any) {
    console.error("[CRON_FITNESS_EXPIRY_REMINDERS_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to process fitness expiry reminders" },
      { status: 500 }
    );
  }
}
