import { NextRequest, NextResponse } from "next/server";
import { addTicketMessage, getTicketById } from "@/lib/support/supportService";
import { resolveSupportActor, canPostTicketMessage } from "@/lib/support/supportAuth";
import { getAuthSession } from "@/lib/auth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getAuthSession();
    const actor = resolveSupportActor(session);

    if (!actor) {
      return NextResponse.json(
        { success: false, error: "Authentication required" },
        { status: 401 }
      );
    }

    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const content = typeof body.message === "string" ? body.message.trim() : "";

    if (!content) {
      return NextResponse.json(
        { success: false, error: "Message content cannot be empty" },
        { status: 400 }
      );
    }

    const ticket = await getTicketById(params.id);
    if (!ticket) {
      return NextResponse.json(
        { success: false, error: "Ticket not found" },
        { status: 404 }
      );
    }

    if (!canPostTicketMessage(actor, ticket)) {
      return NextResponse.json(
        { success: false, error: "Forbidden: you do not have access to this ticket" },
        { status: 403 }
      );
    }

    // Only SUPER_ADMIN support staff may post as AGENT or create internal notes
    const isStaff = actor.isSuperAdmin;
    const senderRole = isStaff ? "AGENT" : "CUSTOMER";
    const isInternal = Boolean(isStaff && body.isInternal);

    const message = await addTicketMessage(ticket.id, {
      senderId: actor.userId,
      senderName: actor.name || (isStaff ? "Support Agent" : ticket.customerName),
      senderEmail: actor.email || ticket.customerEmail,
      senderRole,
      isInternal,
      message: content,
      attachments: Array.isArray(body.attachments) ? body.attachments : [],
    });

    return NextResponse.json({ success: true, message }, { status: 201 });
  } catch (err: any) {
    console.error(`POST /api/support/tickets/${params.id}/messages error:`, err);
    return NextResponse.json(
      { success: false, error: "Failed to post message" },
      { status: 500 }
    );
  }
}

