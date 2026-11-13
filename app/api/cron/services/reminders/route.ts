import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { scanAndSendUpcomingBookingReminders } from "@/lib/services/bookingReminderNotifier";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handleReminderTrigger(req);
}

export async function POST(req: Request) {
  return handleReminderTrigger(req);
}

async function handleReminderTrigger(req: Request) {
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

    const hoursAhead = Math.max(1, Math.min(168, parseInt(searchParams.get("hours") || "24", 10) || 24));
    const report = await scanAndSendUpcomingBookingReminders(hoursAhead);

    return NextResponse.json({
      success: true,
      message: `Scanned ${report.scanned} bookings within ${hoursAhead}h. Sent ${report.sent} reminders.`,
      report,
    });
  } catch (err: any) {
    console.error("[CRON_SERVICE_BOOKING_REMINDERS_ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to process booking reminders" },
      { status: 500 }
    );
  }
}

