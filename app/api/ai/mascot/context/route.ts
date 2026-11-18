import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/mascot/context/route.ts
 *
 * Provides real-time Mascot context, current user role, store scope,
 * credit balance, authorized capabilities, and route-aware suggestions.
 */

import { NextRequest, NextResponse } from "next/server";
import { MascotContextResolver } from "@/lib/ai/mascot/contextResolver";
import { MascotConversationMemory } from "@/lib/ai/mascot/conversationMemory";

export async function GET(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId") || undefined;
    const currentPath = searchParams.get("currentPath") || undefined;
    const conversationId = searchParams.get("conversationId") || undefined;
    const agentKey = searchParams.get("agentKey") || "SALESMANPRO_MASCOT";

    const data = await MascotContextResolver.resolveContext({
      req,
      companyId,
      currentPath,
    });

    const [activeConversation, conversations] = await Promise.all([
      MascotConversationMemory.getOrCreateActiveConversation({
        companyId: data.context.companyId,
        userId: data.context.userId,
        storeSlug: data.context.storeSlug,
        agentKey,
        conversationId,
      }),
      MascotConversationMemory.listConversations({
        companyId: data.context.companyId,
        userId: data.context.userId,
        agentKey,
        limit: 15,
      }),
    ]);

    return NextResponse.json({
      success: true,
      context: data.context,
      capabilitiesCount: data.authorizedCapabilities.length,
      capabilities: data.authorizedCapabilities.map((c) => ({
        id: c.id,
        module: c.module,
        name: c.name,
        description: c.description,
        riskLevel: c.riskLevel,
        creditCost: c.creditCost,
        requiresApproval: c.requiresApproval,
      })),
      suggestedActions: data.suggestedActions,
      conversationId: activeConversation.conversationId,
      activeConversation,
      messages: activeConversation.messages || [],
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
    console.error("[MASCOT_CONTEXT_API_ERROR]", error);
    return NextResponse.json(
      {
        success: false,
        error: "Failed to resolve mascot context",
      },
      { status: 400 },
    );
  }
}
