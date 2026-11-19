import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/mascot/conversations/route.ts
 *
 * Persistent Conversation Thread Management API for SalesmanPro AI Mascot.
 * Supports listing threads, hydrating the active conversation across page reloads
 * and navigation, creating new conversations, switching threads, and archiving/clearing.
 */

import { NextRequest, NextResponse } from "next/server";
import { MascotContextResolver } from "@/lib/ai/mascot/contextResolver";
import { MascotConversationMemory } from "@/lib/ai/mascot/conversationMemory";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export async function GET(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId") || undefined;
    const conversationId = searchParams.get("conversationId") || undefined;
    const agentKey = searchParams.get("agentKey") || "SALESMANPRO_MASCOT";
    const limitParam = searchParams.get("limit");
    const limit = limitParam ? Math.min(50, Math.max(1, parseInt(limitParam, 10) || 20)) : 20;

    const { context } = await MascotContextResolver.resolveContext({
      req,
      companyId,
    });

    const [activeConversation, conversations] = await Promise.all([
      MascotConversationMemory.getOrCreateActiveConversation({
        companyId: context.companyId,
        userId: context.userId,
        storeSlug: context.storeSlug,
        agentKey,
        conversationId,
      }),
      MascotConversationMemory.listConversations({
        companyId: context.companyId,
        userId: context.userId,
        agentKey,
        limit,
      }),
    ]);

    return NextResponse.json({
      success: true,
      activeConversation,
      conversations: conversations.map((c) => ({
        conversationId: c.conversationId,
        title: c.title,
        agentKey: c.agentKey,
        status: c.status,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        lastActivityAt: c.lastActivityAt,
        messageCount: c.messages?.length || 0,
        lastMessagePreview:
          c.messages && c.messages.length > 0
            ? c.messages[c.messages.length - 1].text?.slice(0, 120)
            : "",
      })),
    });
  } catch (error: any) {
    console.error("[MASCOT_CONVERSATIONS_GET_ERROR]", error);
    return NextResponse.json(
      {
        success: false,
        error: "Failed to load mascot conversations.",
      },
      { status: 400 },
    );
  }
}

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
      action = "NEW",
      conversationId,
      companyId,
      agentKey = "SALESMANPRO_MASCOT",
      title,
    } = body;

    const { context } = await MascotContextResolver.resolveContext({
      req,
      companyId,
    });

    const normalizedAction = String(action).toUpperCase();
    let activeConversation;

    if (normalizedAction === "NEW") {
      activeConversation = await MascotConversationMemory.createNewConversation({
        companyId: context.companyId,
        userId: context.userId,
        storeSlug: context.storeSlug,
        agentKey,
        title,
      });
    } else if (normalizedAction === "SWITCH") {
      if (!conversationId) {
        return NextResponse.json(
          { success: false, error: "conversationId is required for SWITCH action." },
          { status: 400 },
        );
      }
      activeConversation = await MascotConversationMemory.getOrCreateActiveConversation({
        companyId: context.companyId,
        userId: context.userId,
        storeSlug: context.storeSlug,
        agentKey,
        conversationId,
      });
    } else if (normalizedAction === "CLEAR") {
      if (conversationId) {
        activeConversation = await MascotConversationMemory.clearConversationMessages({
          companyId: context.companyId,
          userId: context.userId,
          storeSlug: context.storeSlug,
          agentKey,
          conversationId,
        });
      } else {
        activeConversation = await MascotConversationMemory.getOrCreateActiveConversation({
          companyId: context.companyId,
          userId: context.userId,
          storeSlug: context.storeSlug,
          agentKey,
        });
      }
    } else if (normalizedAction === "ARCHIVE") {
      if (conversationId) {
        await MascotConversationMemory.archiveConversation({
          companyId: context.companyId,
          userId: context.userId,
          conversationId,
        });
      }
      activeConversation = await MascotConversationMemory.createNewConversation({
        companyId: context.companyId,
        userId: context.userId,
        storeSlug: context.storeSlug,
        agentKey,
      });
    } else {
      return NextResponse.json(
        { success: false, error: `Unsupported conversation action '${action}'.` },
        { status: 400 },
      );
    }

    const conversations = await MascotConversationMemory.listConversations({
      companyId: context.companyId,
      userId: context.userId,
      agentKey,
      limit: 20,
    });

    return NextResponse.json({
      success: true,
      action: normalizedAction,
      activeConversation,
      conversations: conversations.map((c) => ({
        conversationId: c.conversationId,
        title: c.title,
        agentKey: c.agentKey,
        status: c.status,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        lastActivityAt: c.lastActivityAt,
        messageCount: c.messages?.length || 0,
        lastMessagePreview:
          c.messages && c.messages.length > 0
            ? c.messages[c.messages.length - 1].text?.slice(0, 120)
            : "",
      })),
    });
  } catch (error: any) {
    console.error("[MASCOT_CONVERSATIONS_POST_ERROR]", error);
    return NextResponse.json(
      {
        success: false,
        error: "Failed to update mascot conversation.",
      },
      { status: 400 },
    );
  }
}
