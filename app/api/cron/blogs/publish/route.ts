import { NextResponse } from "next/server";
import { executeScheduledPublications } from "@/lib/blog/lifecycle";
import { getAuthSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handleScheduledPublishTrigger(req);
}

export async function POST(req: Request) {
  return handleScheduledPublishTrigger(req);
}

async function handleScheduledPublishTrigger(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const authHeader = req.headers.get("authorization");
    const bearerSecret = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    const cronSecret =
      req.headers.get("x-cron-secret") ||
      bearerSecret ||
      searchParams.get("secret");
    const configuredSecret =
      process.env.CRON_SECRET || "salesmanpro-cron-secret-key-2026";

    const session = await getAuthSession();
    const userRole = (session?.user as any)?.role;
    const isSuperAdmin = userRole === "SUPER_ADMIN" || userRole === "ADMIN";

    // Verify authorization: valid cron secret OR active Super Admin session
    if (cronSecret !== configuredSecret && !isSuperAdmin) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Invalid cron secret or session" },
        { status: 401 }
      );
    }

    const companyId = searchParams.get("companyId") || undefined;
    const report = await executeScheduledPublications(companyId);

    return NextResponse.json({
      success: true,
      message: `Published ${report.publishedCount} scheduled post(s) and archived ${report.expiredArchivedCount} expired post(s).`,
      report,
    });
  } catch (err: any) {
    console.error("[CRON_BLOG_PUBLISH_ERROR]", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to process scheduled blog publications" },
      { status: 500 }
    );
  }
}

