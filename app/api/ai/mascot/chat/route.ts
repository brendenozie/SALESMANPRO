import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/mascot/chat/route.ts
 *
 * Natural Language Chat API for SalesmanPro AI Mascot.
 * Processes user text/voice queries, orchestrates role-based capability resolution,
 * executes canonical operations, and enforces Human-in-the-loop approvals.
 */

import { NextRequest, NextResponse } from "next/server";
import { MascotContextResolver } from "@/lib/ai/mascot/contextResolver";
import { MascotTaskPlanner } from "@/lib/ai/mascot/taskPlanner";
import { MascotActionEngine } from "@/lib/ai/mascot/actionEngine";
import { MascotConversationMemory } from "@/lib/ai/mascot/conversationMemory";
import { creditLedger } from "@/lib/ai/creditLedger";
import { MascotMessage } from "@/lib/ai/mascot/types";
import { PromptGuard } from "@/lib/ai/promptGuard";
import crypto from "crypto";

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
    const {
      message,
      companyId,
      currentPath,
      isVoice,
      conversationId: requestedConversationId,
      agentKey = "SALESMANPRO_MASCOT",
      stream: wantStream = false,
    } = body;

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { success: false, error: "A message string is required." },
        { status: 400 },
      );
    }

    // 1. Resolve authentic context and authorized capabilities
    const { context, authorizedCapabilities, suggestedActions } =
      await MascotContextResolver.resolveContext({
        req,
        companyId,
        currentPath,
      });

    // 2. Verify Mascot is enabled for this store
    if (!context.mascotEnabled) {
      return NextResponse.json({
        success: true,
        reply: "The AI Business Mascot is currently turned off for this store. An administrator can enable it under Settings → AI Assistant → Mascot.",
        state: "unavailable",
      });
    }

    // 3. Load or initialize persistent conversation thread
    const activeConv = await MascotConversationMemory.getOrCreateActiveConversation({
      companyId: context.companyId,
      userId: context.userId,
      storeSlug: context.storeSlug,
      agentKey,
      conversationId: requestedConversationId,
    });

    // Guard against duplicate re-submission of the exact same prompt within 8 seconds
    const existingMsgs = Array.isArray(activeConv.messages) ? activeConv.messages : [];
    if (existingMsgs.length >= 2) {
      const prevUserMsg = existingMsgs[existingMsgs.length - 2];
      const prevMascotMsg = existingMsgs[existingMsgs.length - 1];
      const prevCreatedAt = prevUserMsg?.createdAt ? new Date(prevUserMsg.createdAt).getTime() : 0;
      if (
        prevUserMsg?.sender === "user" &&
        prevMascotMsg?.sender === "mascot" &&
        prevUserMsg.text.trim().toLowerCase() === message.trim().toLowerCase() &&
        prevCreatedAt > 0 &&
        Date.now() - prevCreatedAt < 8_000
      ) {
        const dedupedPayload = {
          success: true,
          idempotentHit: true,
          conversationId: activeConv.conversationId,
          reply: prevMascotMsg.text,
          state: prevMascotMsg.state || "idle",
          data: prevMascotMsg.data,
          deepLinks: prevMascotMsg.deepLinks,
          actionCard: prevMascotMsg.actionCard,
          suggestedActions,
          creditCost: 0,
          creditsConsumed: 0,
          creditBalance: context.aiCreditBalance,
          userMessage: prevUserMsg,
          mascotMessage: prevMascotMsg,
          messages: existingMsgs,
        };
        if (wantStream) {
          const encoder = new TextEncoder();
          const stream = new ReadableStream({
            start(controller) {
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: "delta", delta: prevMascotMsg.text })}\n\n`),
              );
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: "done", payload: dedupedPayload })}\n\n`),
              );
              controller.close();
            },
          });
          return new Response(stream, {
            headers: {
              "Content-Type": "text/event-stream; charset=utf-8",
              "Cache-Control": "no-cache, no-transform",
              Connection: "keep-alive",
            },
          });
        }
        return NextResponse.json(dedupedPayload);
      }
    }

    const nowTimeStr = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    const userMessageItem: MascotMessage = {
      id: `msg_${Date.now()}_u`,
      conversationId: activeConv.conversationId,
      sender: "user",
      role: "user",
      text: message,
      timestamp: nowTimeStr,
      createdAt: new Date().toISOString(),
    };

    // Persist user turn to both Layer A Memory and Database Conversation Store
    await MascotConversationMemory.appendTurnAndPersist({
      conversationId: activeConv.conversationId,
      companyId: context.companyId,
      userId: context.userId,
      storeSlug: context.storeSlug,
      agentKey,
      messageItem: userMessageItem,
    });

    const { sanitized: cleanMessage } = PromptGuard.sanitizePlainText(message);
    const idempotencyKey =
      body.idempotencyKey ||
      `mchat_${crypto
        .createHash("sha256")
        .update(`${activeConv.conversationId}:${cleanMessage}:${Math.floor(Date.now() / 10000)}`)
        .digest("hex")
        .slice(0, 20)}`;

    // 4. Plan task & parse intent within tenant permissions
    const planned = await MascotTaskPlanner.planTask(
      cleanMessage,
      context,
      authorizedCapabilities,
    );

    planned.entities = {
      ...(planned.entities || {}),
      conversationId: activeConv.conversationId,
      agentKey,
      authorizedCapabilities,
    };

    // 5. If action requires approval (either from planner or capability registry), enforce HITL gate
    if (planned.requiresApproval || planned.capability.requiresApproval) {
      const result = await MascotActionEngine.executeAction({
        capability: planned.capability,
        entities: planned.entities,
        context,
        approved: false,
        idempotencyKey,
      });

      const resolvedCard = result.actionCard || planned.actionCard;
      const approvalMascotMsg: MascotMessage = {
        id: `msg_${Date.now()}_m`,
        conversationId: activeConv.conversationId,
        sender: "mascot",
        role: "mascot",
        text: result.summary,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
        createdAt: new Date().toISOString(),
        intent: planned.intent,
        entities: planned.entities,
        actionCard: resolvedCard,
        state: "needs_approval",
        creditCost: planned.creditCost,
        creditsConsumed: 0,
      };

      const updatedConv = await MascotConversationMemory.appendTurnAndPersist({
        conversationId: activeConv.conversationId,
        companyId: context.companyId,
        userId: context.userId,
        storeSlug: context.storeSlug,
        agentKey,
        messageItem: approvalMascotMsg,
      });

      const authoritativeBalance =
        context.companyId && context.companyId !== "platform"
          ? await creditLedger
            .getBalance(context.companyId)
            .catch(() => context.aiCreditBalance)
          : context.aiCreditBalance;

      return NextResponse.json({
        success: true,
        conversationId: activeConv.conversationId,
        reply: result.summary,
        state: "needs_approval",
        actionCard: resolvedCard,
        suggestedActions,
        creditCost: planned.creditCost,
        creditsConsumed: 0,
        creditBalance: authoritativeBalance,
        userMessage: userMessageItem,
        mascotMessage: approvalMascotMsg,
        messages: updatedConv.messages,
      });
    }

    // 6. Execute safe action or prepare preview
    const result = await MascotActionEngine.executeAction({
      capability: planned.capability,
      entities: planned.entities,
      context,
      approved: true,
      idempotencyKey,
    });

    const responseState = result.requiresApproval
      ? "needs_approval"
      : result.delegatedAgent
        ? "delegating"
        : result.success
          ? "success"
          : "error";

    const creditsConsumed =
      result.creditsConsumed !== undefined
        ? result.creditsConsumed
        : result.success
          ? planned.creditCost
          : 0;

    const mascotMessageItem: MascotMessage = {
      id: `msg_${Date.now()}_m`,
      conversationId: activeConv.conversationId,
      sender: "mascot",
      role: "mascot",
      text: result.summary,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      createdAt: new Date().toISOString(),
      intent: planned.intent,
      entities: planned.entities,
      deepLinks: result.deepLinks,
      actionCard: result.actionCard || planned.actionCard,
      data: result.data,
      state: responseState,
      creditsConsumed,
    };

    // Persist mascot response to both Layer A Memory and Database Conversation Store
    const updatedConv = await MascotConversationMemory.appendTurnAndPersist({
      conversationId: activeConv.conversationId,
      companyId: context.companyId,
      userId: context.userId,
      storeSlug: context.storeSlug,
      agentKey,
      messageItem: mascotMessageItem,
      resultData: result.data,
    });

    // Fetch authoritative post-execution credit balance from ledger
    const authoritativeBalance =
      context.companyId && context.companyId !== "platform"
        ? await creditLedger
          .getBalance(context.companyId)
          .catch(() =>
            Math.max(0, context.aiCreditBalance - creditsConsumed),
          )
        : context.aiCreditBalance;

    const responsePayload = {
      success: true,
      conversationId: activeConv.conversationId,
      reply: result.summary,
      state: responseState,
      data: result.data,
      deepLinks: result.deepLinks,
      actionCard: result.actionCard || planned.actionCard,
      delegatedAgent: result.delegatedAgent,
      suggestedActions,
      creditsConsumed,
      creditBalance: authoritativeBalance,
      userMessage: userMessageItem,
      mascotMessage: mascotMessageItem,
      messages: updatedConv.messages,
    };

    // Optional SSE token-by-token streaming for responsive chat UX
    if (wantStream) {
      const encoder = new TextEncoder();
      const text = result.summary || "";
      const chunkSize = Math.max(18, Math.ceil(text.length / 18));
      const sseStream = new ReadableStream<Uint8Array>({
        start(controller) {
          for (let i = 0; i < text.length; i += chunkSize) {
            const delta = text.slice(i, i + chunkSize);
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: "delta", delta })}\n\n`),
            );
          }
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: "done", payload: responsePayload })}\n\n`),
          );
          controller.close();
        },
      });
      return new NextResponse(sseStream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    return NextResponse.json(responsePayload);
  } catch (error: any) {
    console.error("[MASCOT_CHAT_API_ERROR]", error);
    const status = error?.message?.includes("Authentication") ? 401 : 400;
    return NextResponse.json(
      {
        success: false,
        reply: "An error occurred while processing your request.",
        error: "Mascot chat processing failed",
        state: "error",
      },
      { status },
    );
  }
}
