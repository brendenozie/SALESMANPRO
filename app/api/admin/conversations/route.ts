import { cacheGet, cacheSet, cacheDel } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const serializeConversation = (entry: any) => {
  const conv = entry.conversation;
  const lastMessage = conv.messages?.[0] ?? null;

  return {
    id: conv.id,
    title: conv.title,
    companyId: conv.companyId,
    createdAt: conv.createdAt ? conv.createdAt.toISOString() : null,
    updatedAt: conv.updatedAt ? conv.updatedAt.toISOString() : null,
    lastMessageAt: conv.lastMessageAt ? conv.lastMessageAt.toISOString() : null,
    isArchived: entry.isArchived,
    isDeleted: entry.isDeleted,
    unreadCount: entry.unreadCount,
    participants: conv.participants.map((p: any) => {
      const consumerData =
        Array.isArray(p.user?.consumerProfile) &&
        p.user?.consumerProfile.length > 0
          ? p.user.consumerProfile[0]
          : (p.user?.consumerProfile ?? null);

      return {
        id: p.user?.id ?? p.userId,
        name: p.user?.name ?? "Unknown User",
        email: p.user?.email ?? "N/A",
        phone: p.user?.phone ?? null,
        consumer: consumerData
          ? {
              id: consumerData.id,
              type: consumerData.type,
              stage: consumerData.stage,
              status: consumerData.status,
              membershipStatus: consumerData.membershipStatus,
              totalOrders: consumerData.totalOrders
                ? Number(consumerData.totalOrders)
                : 0,
              totalSpent: consumerData.totalSpent
                ? Number(consumerData.totalSpent)
                : 0,
              inquiryCount: consumerData.inquiryCount
                ? Number(consumerData.inquiryCount)
                : 0,
            }
          : null,
      };
    }),
    lastMessage: lastMessage
      ? {
          id: lastMessage.id,
          content: lastMessage.content,
          createdAt: lastMessage.createdAt
            ? lastMessage.createdAt.toISOString()
            : null,
          senderName: lastMessage.sender?.name ?? "Unknown",
        }
      : null,
  };
};

/** Owners and administrators see every conversation of the business. Everyone else sees their own. */
const seesEveryConversation = (context: any) =>
  Boolean(context.authContext?.isSuperAdmin || context.authContext?.isCompanyOwner || ["ADMIN", "HEADTEACHER"].includes(context.authContext?.userRole));

async function handleGet(request: Request, context: any) {
  
  // 1. Retrieve the authenticated user from the context
  const currentUser = context.user;
  
  const { searchParams } = new URL(request.url);
  
  // 2. Safely access the user's ID
  const all = seesEveryConversation(context);
  const userId = (all && searchParams.get("userId")) || currentUser?.id || null;

  const companyId = context.companyId;
  const includeArchived = searchParams.get("includeArchived") === "true";

  if (!companyId) {
    return NextResponse.json(
      { message: "Company ID is required." },
      { status: 400 },
    );
  }

  // 1️⃣ Normalize cache segment for company-wide vs user-specific views
  const userSegment = userId || "all";
  const cacheKey = `admin:conversations:${companyId}:user:${userSegment}:${all && !searchParams.get("userId") ? "every:" : ""}archived:${includeArchived}`;

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {
    console.error("Cache get error:", e);
  }

  const participantEntries = await prisma.conversationParticipant.findMany({
    where: {
      isDeleted: false,
      ...(includeArchived ? {} : { isArchived: false }),
      ...(all && !searchParams.get("userId") ? {} : { userId }),
      conversation: { companyId },
    },
    orderBy: {
      conversation: { lastMessageAt: "desc" },
    },
    select: {
      isArchived: true,
      isDeleted: true,
      unreadCount: true,
      conversation: {
        select: {
          id: true,
          title: true,
          companyId: true,
          createdAt: true,
          updatedAt: true,
          lastMessageAt: true,
          participants: {
            select: {
              userId: true,
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  phone: true,
                  consumerProfile: {
                    where: { companyId },
                    select: {
                      id: true,
                      type: true,
                      stage: true,
                      status: true,
                      membershipStatus: true,
                      totalOrders: true,
                      totalSpent: true,
                      inquiryCount: true,
                    },
                  },
                },
              },
            },
          },
          messages: {
            take: 1,
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              content: true,
              createdAt: true,
              sender: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  // Deduplicate conversations so an admin sees unique conversation threads
  const seenConversationIds = new Set<string>();
  const uniqueEntries = participantEntries.filter((entry: any) => {
    const cid = entry.conversation?.id;
    if (!cid || seenConversationIds.has(cid)) return false;
    seenConversationIds.add(cid);
    return true;
  });

  const serializedData = uniqueEntries.map(serializeConversation);

  try {
    if (serializedData) {
      await cacheSet(cacheKey, serializedData, 60);
    }
  } catch (e) {
    console.error("Cache set error:", e);
  }

  return formatResponse(true, serializedData, "Fetched", 200);
}

export const GET = withApiHandler(handleGet, { requireAuth: true });

async function handlePost(request: Request) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { companyId, participantIds, title = null } = body;

  if (!companyId || !Array.isArray(participantIds) || !participantIds.length) {
    return formatResponse(
      false,
      null,
      "Company ID and at least one participant ID are required.",
      400,
    );
  }

  const rawParticipantIds = [...new Set(participantIds)] as string[];

  // 2️⃣ Resolve IDs: Check User table first; fallback to Consumer userId if Consumer IDs were passed
  const foundUsers = await prisma.user.findMany({
    where: { id: { in: rawParticipantIds } },
    select: { id: true },
  });

  let resolvedUserIds = foundUsers.map((u) => u.id);

  if (resolvedUserIds.length !== rawParticipantIds.length) {
    const missingIds = rawParticipantIds.filter(
      (id) => !resolvedUserIds.includes(id),
    );

    // Check if missing IDs belong to the Consumer table
    const consumerRecords = await prisma.consumer.findMany({
      where: { id: { in: missingIds }, companyId },
      select: { userId: true },
    });

    const consumerUserIds = consumerRecords
      .map((c) => c.userId)
      .filter((uId): uId is string => Boolean(uId));

    resolvedUserIds = [...new Set([...resolvedUserIds, ...consumerUserIds])];
  }

  if (resolvedUserIds.length < 1) {
    return formatResponse(
      false,
      null,
      "One or more participant IDs are invalid.",
      400,
    );
  }

  // 3️⃣ Precise 1-on-1 Direct Chat Existence Check
  if (resolvedUserIds.length === 2 && !title) {
    const [user1, user2] = resolvedUserIds;

    const existing = await prisma.conversation.findFirst({
      where: {
        companyId,
        title: null,
        AND: [
          { participants: { some: { userId: user1 } } },
          { participants: { some: { userId: user2 } } },
        ],
      },
      select: {
        id: true,
        _count: { select: { participants: true } },
      },
    });

    if (existing && existing._count.participants === 2) {
      return formatResponse(
        false,
        { conversationId: existing.id },
        "Direct conversation already exists.",
        409,
      );
    }
  }

  // Create new conversation
  const conversation = await prisma.conversation.create({
    data: {
      companyId,
      title,
      lastMessageAt: new Date(),
      participants: {
        create: resolvedUserIds.map((userId: string) => ({
          userId,
          isArchived: false,
          isDeleted: false,
          unreadCount: 0,
        })),
      },
    },
    select: {
      id: true,
      title: true,
      companyId: true,
      createdAt: true,
      updatedAt: true,
      lastMessageAt: true,
      participants: {
        select: {
          user: { select: { id: true, name: true, email: true } },
        },
      },
    },
  });

  // 4️⃣ Complete Cache Invalidation (Individual + Global Inbox)
  try {
    const keysToDelete = [
      ...resolvedUserIds.flatMap((userId: string) => [
        `admin:conversations:${companyId}:user:${userId}:archived:false`,
        `admin:conversations:${companyId}:user:${userId}:archived:true`,
      ]),
      `admin:conversations:${companyId}:user:all:archived:false`,
      `admin:conversations:${companyId}:user:all:archived:true`,
    ];

    await Promise.all(keysToDelete.map((key) => cacheDel(key)));
  } catch (e) {
    console.error("Cache deletion error:", e);
  }

  return formatResponse(true, conversation, "Conversation created", 201);
}

// Scoped to context.companyId
export const POST = withApiHandler(handlePost);

// import { NextResponse } from "next/server";
