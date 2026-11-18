import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { resolveSupportActor } from "@/lib/support/supportAuth";
import { summarizeAndDraftReply } from "@/lib/support/supportIntelligence";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    const actor = resolveSupportActor(session);

    if (!actor) {
      return NextResponse.json(
        { success: false, error: "Authentication required" },
        { status: 401 }
      );
    }

    if (!actor.isSuperAdmin) {
      return NextResponse.json(
        { success: false, error: "Forbidden: SUPER_ADMIN required" },
        { status: 403 }
      );
    }

    const assist = await summarizeAndDraftReply(params.id);
    return NextResponse.json({ success: true, assist });
  } catch (err: any) {
    console.error(`POST /api/support/tickets/${params.id}/assist error:`, err);
    return NextResponse.json(
      { success: false, error: "AI Assist failed" },
      { status: 500 }
    );
  }
}
