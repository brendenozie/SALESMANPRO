import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/mascot/approve/route.ts
 *
 * Human-in-the-Loop Approval API for SalesmanPro AI Mascot.
 * Reviews, approves, or rejects pending sensitive action tickets.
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
    const { approvalId, action, rejectionReason, companyId, conversationId } = body;

    if (!approvalId || !action) {
      return NextResponse.json(
        { success: false, error: "approvalId and action ('APPROVE' or 'REJECT') are required." },
        { status: 400 },
      );
    }

    const { context } = await MascotContextResolver.resolveContext({
      req,
      companyId,
    });

    // Only Admin, SuperAdmin, or Manager can approve
    if (!["ADMIN", "SUPER_ADMIN", "MANAGER"].includes(context.userRole)) {
      return NextResponse.json(
        { success: false, error: "Only store administrators or managers can authorize sensitive actions." },
        { status: 403 },
      );
    }

    const ticket = await prisma.aIAgentApproval.findUnique({
      where: { id: approvalId },
    });

    if (!ticket) {
      return NextResponse.json(
        { success: false, error: "Approval ticket not found." },
        { status: 404 },
      );
    }

    // Strict Cross-Tenant Isolation Enforcement
    if (
      ticket.companyId &&
      ticket.companyId !== context.companyId &&
      !context.isSuperAdmin
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Access denied: You cannot approve actions for another store.",
        },
        { status: 403 },
      );
    }

    if (ticket.status !== "PENDING") {
      return NextResponse.json(
        { success: false, error: `This request has already been ${ticket.status.toLowerCase()}.` },
        { status: 400 },
      );
    }

    if (action === "REJECT") {
      await prisma.aIAgentApproval.update({
        where: { id: approvalId },
        data: {
          status: "REJECTED",
          reviewedBy: context.userId,
          reviewedAt: new Date(),
          rejectionReason: rejectionReason || "Rejected by user.",
        },
      });

      const rejectReply =
        "Action authorization was cancelled. No changes were made to your store.";

      const rejectMessage: MascotMessage = {
        id: `msg_${Date.now()}_rej`,
        sender: "mascot",
        role: "mascot",
        text: rejectReply,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
        createdAt: new Date().toISOString(),
        state: "idle",
      };

      await MascotConversationMemory.updateMessageActionCard({
        conversationId,
        companyId: context.companyId,
        userId: context.userId,
        approvalId: ticket.id,
        capabilityId: ticket.actionType,
        newStatus: "rejected",
        replyMessage: rejectMessage,
      });

      const creditBalance =
        context.companyId && context.companyId !== "platform"
          ? await creditLedger
              .getBalance(context.companyId)
              .catch(() => context.aiCreditBalance)
          : context.aiCreditBalance;

      return NextResponse.json({
        success: true,
        status: "REJECTED",
        reply: rejectReply,
        creditBalance,
      });
    }

    // Action is APPROVE -> Execute the underlying canonical operation
    const capability = MascotCapabilityRegistry.getCapability(ticket.actionType);
    if (!capability) {
      throw new Error(`Capability '${ticket.actionType}' is no longer registered.`);
    }

    const entities = (ticket.proposedAction as any) || {};

    const execution = await MascotActionEngine.executeAction({
      capability,
      entities,
      context,
      approved: true,
      approvalId: ticket.id,
    });

    await prisma.aIAgentApproval.update({
      where: { id: approvalId },
      data: {
        status: execution.success ? "APPROVED" : "REJECTED",
        rejectionReason: execution.success ? undefined : (execution.summary || "Action execution failed"),
        reviewedBy: context.userId,
        reviewedAt: new Date(),
      },
    });

    const approveMessage: MascotMessage = {
      id: `msg_${Date.now()}_app`,
      sender: "mascot",
      role: "mascot",
      text: execution.summary,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      createdAt: new Date().toISOString(),
      deepLinks: execution.deepLinks,
      state: execution.success ? "success" : "error",
      creditsConsumed: execution.creditsConsumed ?? 0,
    };

    await MascotConversationMemory.updateMessageActionCard({
      conversationId,
      companyId: context.companyId,
      userId: context.userId,
      approvalId: ticket.id,
      capabilityId: ticket.actionType,
      newStatus: execution.success ? "executed" : "failed",
      replyMessage: approveMessage,
    });

    const creditBalance =
      context.companyId && context.companyId !== "platform"
        ? await creditLedger
            .getBalance(context.companyId)
            .catch(() =>
              Math.max(
                0,
                context.aiCreditBalance - (execution.creditsConsumed || 0),
              ),
            )
        : context.aiCreditBalance;

    return NextResponse.json({
      success: execution.success,
      status: execution.success ? "APPROVED" : "FAILED",
      reply: execution.summary,
      data: execution.data,
      deepLinks: execution.deepLinks,
      creditsConsumed: execution.creditsConsumed,
      creditBalance,
    });
  } catch (error: any) {
    console.error("[MASCOT_APPROVE_API_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to process approval." },
      { status: 400 },
    );
  }
}
