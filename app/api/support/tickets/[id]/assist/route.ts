import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { resolveSupportActor } from "@/lib/support/supportAuth";
import { summarizeAndDraftReply } from "@/lib/support/supportIntelligence";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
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
      { success: false, error: err.message || "AI Assist failed" },
      { status: 500 }
    );
  }
}
