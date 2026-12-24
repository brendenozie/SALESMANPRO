import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { scanAndSendDueServiceReminders } from "@/lib/automotive/serviceRetentionNotifier";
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
    const cronSecret = req.headers.get("x-cron-secret") || searchParams.get("secret");
    const configuredSecret = process.env.CRON_SECRET;

    const session = await getAuthSession();
    // It messages every dealership's customers, so a store's own administrator may not run it.
    const isPlatformAdmin = session?.user?.role === "SUPER_ADMIN";
    const hasSecret = Boolean(configuredSecret) && cronSecret === configuredSecret;

    if (!hasSecret && !isPlatformAdmin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Invalid cron secret or session" },
        { status: 401 },
      );
    }

    const limit = Math.max(1, Math.min(200, parseInt(searchParams.get("limit") || "50", 10) || 50));
    const report = await scanAndSendDueServiceReminders(limit);

    return NextResponse.json({
      success: true,
      message: `Scanned ${report.scanned} due automotive service reminders. Sent ${report.sent}.`,
      report,
    });
  } catch (err: any) {
    console.error("[CRON_AUTOMOTIVE_SERVICE_REMINDERS_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to process automotive service reminders" },
      { status: 500 },
    );
  }
}
