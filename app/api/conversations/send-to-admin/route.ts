import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import prisma from "@/server/db/prismadb";
import { authOptions, getAuthSession } from "@/lib/auth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getCorsHeaders } from "@/lib/cors";

import { z } from "zod";
import { objectIdSchema, parseJsonBody } from "@/lib/api/parseBody";
import { NotificationService } from "@/lib/notifications/notificationService";

const requestPayloadSchema = z.object({
  companyId: objectIdSchema,
  content: z.string().trim().min(1).max(10_000),
  email: z.string().trim().max(254).optional().nullable(),
  name: z.string().trim().max(120).optional().nullable(),
});
const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, cache-control, x-api-key, X-Requested-With",
};

function withCors(
  json: any,
  status = 200,
  extraHeaders: Record<string, string> = {},
) {
  return new NextResponse(JSON.stringify(json), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export async function POST(request: Request) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    const parsed_body = await parseJsonBody(request, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const { companyId, content, name } = parsed_body.data;
    // Most theme forms send the address only inside the message text ("Email: a@b.com").
    const email = parsed_body.data.email || content.match(/^\s*Email:\s*(\S+@\S+)\s*$/im)?.[1];

    // The message goes to this company's own people, never to another tenant's.
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, slug: true, userId: true, deletedAt: true },
    });
    if (!company || company.deletedAt) {
      return withCors({ message: "Store not found" }, 404);
    }
    const admin =
      (company.userId && (await prisma.user.findUnique({ where: { id: company.userId }, select: { id: true } }))) ||
      (await prisma.user.findFirst({ where: { role: "ADMIN", companyId, isActive: true }, select: { id: true } }));
    if (!admin) {
      return withCors({ message: "No administrator found to receive this message" }, 404);
    }

    let targetUserId: string;

    // 1️⃣ Resolve or Auto-Create the Contact User
    if (session?.user?.id) {
      targetUserId = session.user.id;
    } else {
      // If no session exists, we require an email to link the conversation
      if (!email || !z.string().email().safeParse(email.trim()).success) {
        return withCors(
          { message: "Authentication or email is required to send a message." },
          400,
        );
      }

      const formattedEmail = email.trim().toLowerCase();

      // Find an existing user with this email, or silently create a "guest/lead" profile
      const guestUser = await prisma.user.upsert({
        where: { email: formattedEmail },
        update: {}, // If they exist, keep them as is
        create: {
          email: formattedEmail,
          name: name?.trim() || "Anonymous Lead",
          role: "USER", // Assign standard user or "LEAD" role if your schema supports it
        },
      });

      targetUserId = guestUser.id;
    }

    // 2️⃣ Check for the Consumer profile; if it doesn't exist, create it
    await prisma.consumer.upsert({
      where: { userId: targetUserId },
      update: {}, // Keep existing consumer data if they are already a consumer
      create: {
        userId: targetUserId,
        companyId: companyId,
        // Defaults from your schema (type: lead, stage: new, status: active, etc.) will automatically apply
      },
    });

    // Prevent administrators from starting a conversation with themselves
    if (targetUserId === admin.id) {
      return withCors(
        { message: "Administrators cannot send contact forms to themselves." },
        400,
      );
    }

    // 4️⃣ Find or Create the Conversation between the contact and the admin
    const existingConversation = await prisma.conversation.findFirst({
      where: {
        companyId,
        AND: [
          { participants: { some: { userId: targetUserId } } },
          { participants: { some: { userId: admin.id } } },
          { participants: { every: { userId: { in: [targetUserId, admin.id] } } } },
        ],
      },
      include: { participants: true },
    });

    let conversationId: string;

    if (existingConversation) {
      conversationId = existingConversation.id;
    } else {
      const newConversation = await prisma.conversation.create({
        data: {
          companyId,
          title: null,
          participants: {
            create: [{ userId: targetUserId }, { userId: admin.id }],
          },
        },
      });
      conversationId = newConversation.id;
    }

    // 5️⃣ Create and append the message
    const message = await prisma.message.create({
      data: {
        content: content.trim(),
        senderId: targetUserId,
        conversationId,
      },
    });

    // 6️⃣ Update the timestamp on the conversation for inbox sorting
    await prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: new Date() },
    });

    void NotificationService.publishEvent({
      eventType: "CUSTOMER_MESSAGE",
      severity: "INFO",
      scope: "STORE",
      companyId,
      title: "New message from your website",
      message: message.content.slice(0, 160),
      actionUrl: `/admin/${company.slug || companyId}/messages`,
      resourceType: "message",
      resourceId: conversationId,
      actorId: targetUserId,
      recipientPolicy: { type: "COMPANY_ADMINS", excludeUserIds: [targetUserId] },
      channels: ["IN_APP"],
      idempotencyKey: `website-message:${message.id}`,
    }).catch((err) => console.warn("[SEND_TO_ADMIN_NOTIFY]", err));

    return withCors(
      { message: "Message sent successfully", conversationId },
      201,
    );
  } catch (error) {
    console.error("Error sending message to admin:", error);
    return withCors(
      {
        message:
          "An internal server error occurred while sending your message.",
      },
      500,
    );
  }
}
