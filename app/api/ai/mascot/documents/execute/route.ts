import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/mascot/documents/execute/route.ts
 *
 * Scoped API endpoint for executing an approved document action into canonical store records.
 */

import { NextRequest, NextResponse } from "next/server";
import { MascotContextResolver } from "@/lib/ai/mascot/contextResolver";
import { MascotDocumentActionEngine } from "@/lib/ai/mascot/documentActionEngine";
import { DocumentActionType } from "@/lib/ai/mascot/documentTypes";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const { actionType, proposedRecord, companyId } = body;

    if (!actionType || !proposedRecord) {
      return NextResponse.json(
        { success: false, error: "actionType and proposedRecord are required" },
        { status: 400 }
      );
    }

    const { context } = await MascotContextResolver.resolveContext({
      req,
      companyId,
    });

    const result = await MascotDocumentActionEngine.executeApprovedAction({
      actionType: actionType as DocumentActionType,
      companyId: context.companyId,
      storeSlug: context.storeSlug,
      userId: context.userId,
      userRole: context.userRole,
      proposedRecord,
    });

    return NextResponse.json({
      ...result,
      success: result.success ?? true,
    });
  } catch (error: any) {
    console.error("[MASCOT_DOCUMENT_EXECUTE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to execute document action" },
      { status: 400 }
    );
  }
}
