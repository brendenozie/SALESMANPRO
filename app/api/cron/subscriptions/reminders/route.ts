import { NextResponse } from "next/server";
import { scanAndSendUpcomingRenewalReminders } from "@/lib/subscriptions/whatsappBillingNotifier";
import { getAuthSession } from "@/lib/auth";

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

    // Verify authorization: valid secret OR active Super Admin session
    if (cronSecret !== configuredSecret && !isSuperAdmin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Invalid cron secret or session" },
        { status: 401 }
      );
    }

    const daysAhead = parseInt(searchParams.get("days") || "3", 10);
    const report = await scanAndSendUpcomingRenewalReminders(daysAhead);

    return NextResponse.json({
      success: true,
      message: `Scanned ${report.scanned} subscriptions expiring within ${daysAhead} days. Sent ${report.sent} WhatsApp reminders.`,
      report,
    });
  } catch (err: any) {
    console.error("[CRON_SUBSCRIPTION_REMINDERS_ERROR]", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to process renewal reminders" },
      { status: 500 }
    );
  }
}

