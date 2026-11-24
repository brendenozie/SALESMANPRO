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
import { MascotConversationIntelligence } from "@/lib/ai/mascot/conversationIntelligence";
import { MascotVoiceEngine } from "@/lib/ai/mascot/voiceService";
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
    const reqStartedAt = Date.now();
    const {
      message,
      companyId,
      currentPath,
      isVoice,
      conversationId: requestedConversationId,
      correlationId: requestedCorrelationId,
      agentKey = "SALESMANPRO_MASCOT",
      stream: wantStream = false,
    } = body;
    const correlationId =
      typeof requestedCorrelationId === "string" && requestedCorrelationId.trim()
        ? requestedCorrelationId.trim()
        : `mchat_${reqStartedAt}_${crypto.randomBytes(3).toString("hex")}`;

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { success: false, error: "A message string is required." },
        { status: 400 },
      );
    }

    // 1. Resolve authentic context and authorized capabilities
    const ctxStartAt = Date.now();
    const { context, authorizedCapabilities, suggestedActions } =
      await MascotContextResolver.resolveContext({
        req,
        companyId,
        currentPath,
      });
    const contextResolveMs = Date.now() - ctxStartAt;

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

    const executeTurnPipeline = async (
      emit?: (event: Record<string, any>) => void,
      onLiveToken?: (delta: string) => void,
    ): Promise<Record<string, any>> => {
      // Immediate processing acknowledgement (<50ms after context resolution)
      emit?.({
        type: "ack",
        correlationId,
        conversationId: activeConv.conversationId,
        status: "processing",
        serverTimeMs: Date.now() - reqStartedAt,
      });

      const planStartAt = Date.now();
      const planned = await MascotTaskPlanner.planTask(
        cleanMessage,
        context,
        authorizedCapabilities,
      );
      const planMs = Date.now() - planStartAt;

      planned.entities = {
        ...(planned.entities || {}),
        conversationId: activeConv.conversationId,
        agentKey,
        authorizedCapabilities,
        isVoice: Boolean(isVoice),
        correlationId,
      };

      // 5. If action requires approval (either from planner or capability registry), enforce HITL gate
      if (planned.requiresApproval || planned.capability.requiresApproval) {
        const execStartAt = Date.now();
        const result = await MascotActionEngine.executeAction({
          capability: planned.capability,
          entities: planned.entities,
          context,
          approved: false,
          idempotencyKey,
        });
        const executeMs = Date.now() - execStartAt;

        const resolvedCard = result.actionCard || planned.actionCard;
        const spokenReply = MascotConversationIntelligence.buildSpokenSummary(result.summary, {
          isVoice: Boolean(isVoice),
          intent: planned.intent,
        });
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

        const persistStartAt = Date.now();
        const updatedConv = await MascotConversationMemory.appendTurnAndPersist({
          conversationId: activeConv.conversationId,
          companyId: context.companyId,
          userId: context.userId,
          storeSlug: context.storeSlug,
          agentKey,
          messageItem: approvalMascotMsg,
        });
        const persistMs = Date.now() - persistStartAt;

        const authoritativeBalance =
          context.companyId && context.companyId !== "platform"
            ? await creditLedger
              .getBalance(context.companyId)
              .catch(() => context.aiCreditBalance)
            : context.aiCreditBalance;

        return {
          success: true,
          correlationId,
          conversationId: activeConv.conversationId,
          reply: result.summary,
          spokenReply,
          state: "needs_approval",
          actionCard: resolvedCard,
          suggestedActions,
          creditCost: planned.creditCost,
          creditsConsumed: 0,
          creditBalance: authoritativeBalance,
          userMessage: userMessageItem,
          mascotMessage: approvalMascotMsg,
          messages: updatedConv.messages,
          timings: {
            contextResolveMs,
            planMs,
            executeMs,
            persistMs,
            totalMs: Date.now() - reqStartedAt,
          },
        };
      }

      // 6. Execute safe action or prepare preview
      const execStartAt = Date.now();
      const result = await MascotActionEngine.executeAction({
        capability: planned.capability,
        entities: planned.entities,
        context,
        approved: true,
        idempotencyKey,
        onToken: onLiveToken,
      });
      const executeMs = Date.now() - execStartAt;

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

      const spokenReply = MascotConversationIntelligence.buildSpokenSummary(result.summary, {
        isVoice: Boolean(isVoice),
        intent: planned.intent,
      });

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

      const persistStartAt = Date.now();
      const updatedConv = await MascotConversationMemory.appendTurnAndPersist({
        conversationId: activeConv.conversationId,
        companyId: context.companyId,
        userId: context.userId,
        storeSlug: context.storeSlug,
        agentKey,
        messageItem: mascotMessageItem,
        resultData: result.data,
      });
      const persistMs = Date.now() - persistStartAt;

      const authoritativeBalance =
        context.companyId && context.companyId !== "platform"
          ? await creditLedger
            .getBalance(context.companyId)
            .catch(() =>
              Math.max(0, context.aiCreditBalance - creditsConsumed),
            )
          : context.aiCreditBalance;

      return {
        success: true,
        correlationId,
        conversationId: activeConv.conversationId,
        reply: result.summary,
        spokenReply,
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
        timings: {
          contextResolveMs,
          planMs,
          executeMs,
          persistMs,
          totalMs: Date.now() - reqStartedAt,
        },
      };
    };

    // Real-time SSE Streaming: opens stream IMMEDIATELY with an <100ms ack frame,
    // executes the authoritative pipeline, emits sentence-aligned speech segments + text deltas,
    // and closes cleanly with the verified `done` payload.
    if (wantStream) {
      const encoder = new TextEncoder();
      const sseStream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const push = (obj: Record<string, any>) => {
            try {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
            } catch {
              // Client disconnected / aborted stream
            }
          };

          let liveTokensEmitted = 0;
          let liveSpeechBuffer = "";
          let speechSegmentIndex = 0;
          let firstTokenAtMs: number | null = null;
          let firstSentenceAtMs: number | null = null;

          const onLiveToken = (delta: string) => {
            if (!delta) return;
            if (firstTokenAtMs === null) {
              firstTokenAtMs = Date.now() - reqStartedAt;
            }
            liveTokensEmitted += 1;
            push({ type: "delta", delta, correlationId });

            if (isVoice) {
              liveSpeechBuffer += delta;
              const { ready, remainder } = MascotVoiceEngine.extractSpeakableSegments(
                liveSpeechBuffer,
                24,
              );
              liveSpeechBuffer = remainder;
              for (const segment of ready) {
                if (firstSentenceAtMs === null) {
                  firstSentenceAtMs = Date.now() - reqStartedAt;
                }
                push({
                  type: "speech_segment",
                  index: speechSegmentIndex++,
                  segment,
                  correlationId,
                });
              }
            }
          };

          try {
            const responsePayload = await executeTurnPipeline(push, onLiveToken);
            if (responsePayload.timings) {
              responsePayload.timings.firstTokenMs = firstTokenAtMs;
              responsePayload.timings.firstSentenceMs = firstSentenceAtMs;
              responsePayload.timings.liveTokenStreamed = liveTokensEmitted > 0;
            }

            const text = String(responsePayload.reply || "");
            const spokenText = String(responsePayload.spokenReply || text);

                if (liveTokensEmitted > 0) {
                  // Flush any final remaining phrase from live speech buffer
                  if (isVoice && liveSpeechBuffer.trim().length > 0) {
                    const cleanedTail = MascotVoiceEngine.cleanTextForSpeech(liveSpeechBuffer);
                    if (cleanedTail) {
                      push({
                        type: "speech_segment",
                        index: speechSegmentIndex++,
                        segment: cleanedTail,
                        correlationId,
                      });
                    }
                  }
                } else {
                  // Deterministic / tool-driven reply: emit sentence-aligned speech segments + text deltas
                  if (isVoice && spokenText) {
                    const speechChunks = MascotVoiceEngine.splitIntoSpeechChunks(spokenText, 180);
                    for (let idx = 0; idx < speechChunks.length; idx++) {
                      push({
                        type: "speech_segment",
                        index: idx,
                        total: speechChunks.length,
                        segment: speechChunks[idx],
                        correlationId,
                      });
                    }
                  }

                  const chunkSize = Math.max(24, Math.ceil(text.length / 16));
                  for (let i = 0; i < text.length; i += chunkSize) {
                    push({
                      type: "delta",
                      delta: text.slice(i, i + chunkSize),
                      correlationId,
                    });
                  }
                }

                push({ type: "done", payload: responsePayload });
              } catch (streamErr: any) {
                push({
                  type: "error",
                  error: streamErr?.message || "Mascot chat processing failed",
                  correlationId,
                });
              } finally {
                try {
                  controller.close();
                } catch {
                  // already closed
                }
              }
            },
          });
      return new NextResponse(sseStream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-Mascot-Correlation-Id": correlationId,
        },
      });
    }

    const responsePayload = await executeTurnPipeline();
    return NextResponse.json(responsePayload, {
      headers: { "X-Mascot-Correlation-Id": correlationId },
    });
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
