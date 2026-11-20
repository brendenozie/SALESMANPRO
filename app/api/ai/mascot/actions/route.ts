import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/mascot/actions/route.ts
 *
 * Direct Action Execution API for SalesmanPro AI Mascot.
 * Executes confirmed actions from interactive cards or preview drawers.
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { MascotContextResolver } from "@/lib/ai/mascot/contextResolver";
import { MascotCapabilityRegistry } from "@/lib/ai/mascot/capabilityRegistry";
import { MascotActionEngine } from "@/lib/ai/mascot/actionEngine";
import { MascotConversationMemory } from "@/lib/ai/mascot/conversationMemory";
import { creditLedger } from "@/lib/ai/creditLedger";
import { MascotMessage } from "@/lib/ai/mascot/types";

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
    const { capabilityId, payload, companyId, currentPath, conversationId, approvalId } = body;

    if (!capabilityId) {
      return NextResponse.json(
        { success: false, error: "A capabilityId is required." },
        { status: 400 },
      );
    }

    const { context, authorizedCapabilities } = await MascotContextResolver.resolveContext({
      req,
      companyId,
      currentPath,
    });

    const capability = authorizedCapabilities.find((c) => c.id === capabilityId);
    if (!capability) {
      throw new Error(`You are not authorized to perform action '${capabilityId}'.`);
    }

    // Security Gate (P0): Never allow bypassing human-in-the-loop approval via direct /actions POST
    const isSensitiveApprovalCap = Boolean(capability.requiresApproval);
    if (isSensitiveApprovalCap && capability.id !== "onboarding:create_store") {
      if (!approvalId || typeof approvalId !== "string" || !/^[0-9a-fA-F]{24}$/.test(approvalId)) {
        return NextResponse.json(
          {
            success: false,
            error: `Action '${capability.name}' requires formal approval via /api/ai/mascot/approve with a valid approvalId.`,
            requiresApproval: true,
          },
          { status: 403 },
        );
      }

      const approvalRecord = await prisma.aIAgentApproval.findUnique({
        where: { id: approvalId },
        select: { id: true, status: true, companyId: true, actionType: true },
      });

      if (
        !approvalRecord ||
        approvalRecord.status !== "APPROVED" ||
        (approvalRecord.companyId &&
          context.companyId &&
          approvalRecord.companyId !== context.companyId &&
          context.userRole !== "SUPER_ADMIN")
      ) {
        return NextResponse.json(
          {
            success: false,
            error: `Approval ticket '${approvalId}' is not valid, not APPROVED, or does not belong to this store.`,
            requiresApproval: true,
          },
          { status: 403 },
        );
      }
    }

    const result = await MascotActionEngine.executeAction({
      capability,
      entities: payload || {},
      context,
      approved: true, // Verified user confirmation on card or approved ticket
      approvalId,
      idempotencyKey: `act_${context.companyId}_${capability.id}_${conversationId || Date.now()}`,
    });

    const confirmMessage: MascotMessage = {
      id: `msg_${Date.now()}_exec`,
      sender: "mascot",
      role: "mascot",
      text: result.summary,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      createdAt: new Date().toISOString(),
      deepLinks: result.deepLinks,
      state: result.success ? "success" : "error",
      creditsConsumed: result.creditsConsumed ?? 0,
    };

    await MascotConversationMemory.updateMessageActionCard({
      conversationId,
      companyId: context.companyId,
      userId: context.userId,
      capabilityId: capability.id,
      newStatus: result.success ? "executed" : "failed",
      replyMessage: confirmMessage,
    });

    const creditBalance =
      context.companyId && context.companyId !== "platform"
        ? await creditLedger
          .getBalance(context.companyId)
          .catch(() =>
            Math.max(
              0,
              context.aiCreditBalance - (result.creditsConsumed || 0),
            ),
          )
        : context.aiCreditBalance;

    return NextResponse.json({
      success: result.success,
      reply: result.summary,
      data: result.data,
      deepLinks: result.deepLinks,
      creditsConsumed: result.creditsConsumed,
      creditBalance,
    });
  } catch (error: any) {
    console.error("[MASCOT_ACTIONS_API_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to execute mascot action." },
      { status: 400 },
    );
  }
}
