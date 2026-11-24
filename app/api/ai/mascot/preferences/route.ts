/**
 * app/api/ai/mascot/preferences/route.ts
 *
 * Authenticated cross-device user voice & conversational preference sync API
 * backed by MongoDB (`prisma.aIAgentMemory`, scope=CONVERSATION).
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { MascotConversationMemory } from "@/lib/ai/mascot/conversationMemory";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = (await getServerSession(authOptions as any)) as {
      user?: { id?: string; companyId?: string };
    } | null;
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Authentication required." }, { status: 401 });
    }

    const preferences = await MascotConversationMemory.getUserPreferences(session.user.id);
    return NextResponse.json({ success: true, preferences });
  } catch (err: any) {
    console.warn("[MASCOT_PREFERENCES_GET_WARN]", err?.message || err);
    return NextResponse.json({ success: false, error: "Failed to load preferences." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = (await getServerSession(authOptions as any)) as {
      user?: { id?: string; companyId?: string };
    } | null;
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Authentication required." }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const patch: Record<string, any> = {};

    if (typeof body.voiceVolume === "number" && body.voiceVolume >= 0.1 && body.voiceVolume <= 1.0) {
      patch.voiceVolume = Number(body.voiceVolume.toFixed(2));
    }
    if (body.voiceType === "friendly" || body.voiceType === "professional" || body.voiceType === "executive") {
      patch.voiceType = body.voiceType;
    }
    if (typeof body.voiceSpeed === "number" && body.voiceSpeed >= 0.75 && body.voiceSpeed <= 1.5) {
      patch.voiceSpeed = Number(body.voiceSpeed.toFixed(2));
    }
    if (typeof body.chimesEnabled === "boolean") {
      patch.chimesEnabled = body.chimesEnabled;
    }
    if (typeof body.listeningTimeoutSec === "number" && [30, 45, 60, 120].includes(body.listeningTimeoutSec)) {
      patch.listeningTimeoutSec = body.listeningTimeoutSec;
    }
    if (typeof body.preferredLanguage === "string" && body.preferredLanguage.trim().length <= 16) {
      patch.preferredLanguage = body.preferredLanguage.trim();
    }
    if (typeof body.conciseResponses === "boolean") {
      patch.conciseResponses = body.conciseResponses;
    }

    const preferences = await MascotConversationMemory.saveUserPreferencesToDb(
      session.user.id,
      patch,
      session.user.companyId || null,
    );

    return NextResponse.json({ success: true, preferences });
  } catch (err: any) {
    console.warn("[MASCOT_PREFERENCES_PATCH_WARN]", err?.message || err);
    return NextResponse.json({ success: false, error: "Failed to save preferences." }, { status: 500 });
  }
}
