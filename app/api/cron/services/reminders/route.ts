import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { scanAndSendUpcomingBookingReminders } from "@/lib/services/bookingReminderNotifier";
import { scanAndSendUnclaimedRackReminders } from "@/lib/services/jobCardNotifier";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  return handleReminderTrigger(req);
}

export async function POST(req: Request) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  return handleReminderTrigger(req);
}

async function handleReminderTrigger(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const cronSecret = req.headers.get("x-cron-secret") || searchParams.get("secret");
    const configuredSecret = process.env.CRON_SECRET;

    // Without a configured secret, only a signed-in manager can run this.
    const hasCronSecret = Boolean(configuredSecret) && cronSecret === configuredSecret;

    const session = await getAuthSession();
    const role = String(session?.user?.role || "").toUpperCase();
    const isAuthorizedRole = ["SUPER_ADMIN", "ADMIN", "OWNER", "MANAGER"].includes(role);

    if (!hasCronSecret && !isAuthorizedRole) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Invalid cron secret or session" },
        { status: 401 }
      );
    }

    const requestedCompanyId = searchParams.get("companyId") || undefined;
    const sessionCompanyId = (session?.user as any)?.companyId as string | undefined;
    const targetCompanyId =
      role === "SUPER_ADMIN" || hasCronSecret
        ? requestedCompanyId
        : sessionCompanyId;
    if (!hasCronSecret && role !== "SUPER_ADMIN" && !targetCompanyId) {
      return NextResponse.json({ success: false, error: "No business is linked to this account" }, { status: 403 });
    }

    const hoursAhead = Math.max(1, Math.min(168, parseInt(searchParams.get("hours") || "24", 10) || 24));
    const rackDays = Math.max(1, Math.min(30, parseInt(searchParams.get("rackDays") || "3", 10) || 3));
    const [report, unclaimedRackReport] = await Promise.all([
      scanAndSendUpcomingBookingReminders(hoursAhead, targetCompanyId),
      scanAndSendUnclaimedRackReminders(rackDays, targetCompanyId),
    ]);

    return NextResponse.json({
      success: true,
      message: `Scanned ${report.scanned} bookings (${report.sent} reminders) and ${unclaimedRackReport.scanned} unclaimed rack tickets (${unclaimedRackReport.sent} reminders).`,
      report,
      unclaimedRackReport,
    });
  } catch (err: any) {
    console.error("[CRON_SERVICE_BOOKING_REMINDERS_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to process booking reminders" },
      { status: 500 }
    );
  }
}

