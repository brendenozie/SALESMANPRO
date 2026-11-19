import { NextRequest, NextResponse } from "next/server";
import {
  getTicketById,
  updateTicket,
  submitTicketCsat,
  VALID_TICKET_PRIORITIES,
  VALID_TICKET_STATUSES,
} from "@/lib/support/supportService";
import {
  resolveSupportActor,
  canViewTicket,
  canSubmitCsat,
} from "@/lib/support/supportAuth";
import { getAuthSession } from "@/lib/auth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const payloadSchema = z.object({}).passthrough();
export const dynamic = "force-dynamic";

export async function GET(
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

    const ticket = await getTicketById(params.id, {
      includeInternal: actor.isSuperAdmin,
    });

    if (!ticket) {
      return NextResponse.json(
        { success: false, error: "Ticket not found" },
        { status: 404 }
      );
    }

    if (!canViewTicket(actor, ticket)) {
      return NextResponse.json(
        { success: false, error: "Forbidden: you do not have access to this ticket" },
        { status: 403 }
      );
    }

    return NextResponse.json({ success: true, ticket });
  } catch (err: any) {
    console.error(`GET /api/support/tickets/${params.id} error:`, err);
    return NextResponse.json(
      { success: false, error: "Failed to fetch ticket" },
      { status: 500 }
    );
  }
}

export async function PATCH(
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

    const ticket = await getTicketById(params.id);
    if (!ticket) {
      return NextResponse.json(
        { success: false, error: "Ticket not found" },
        { status: 404 }
      );
    }

    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;

    // CSAT submission (allowed for ticket owner / tenant admin)
    if (body.csatRating !== undefined) {
      if (!canSubmitCsat(actor, ticket) && !actor.isSuperAdmin) {
        return NextResponse.json(
          { success: false, error: "Forbidden: cannot submit feedback for this ticket" },
          { status: 403 }
        );
      }

      const rating = Number(body.csatRating);
      if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
        return NextResponse.json(
          { success: false, error: "csatRating must be between 1 and 5" },
          { status: 400 }
        );
      }

      const updated = await submitTicketCsat(
        ticket.id,
        rating,
        typeof body.csatFeedback === "string" ? body.csatFeedback.trim() : undefined
      );
      return NextResponse.json({ success: true, ticket: updated });
    }

    // Administrative updates (status, priority, assignment) require SUPER_ADMIN
    if (!actor.isSuperAdmin) {
      return NextResponse.json(
        { success: false, error: "Forbidden: support staff authorization required" },
        { status: 403 }
      );
    }

    const hasUpdates =
      body.status !== undefined ||
      body.priority !== undefined ||
      body.severity !== undefined ||
      body.departmentId !== undefined ||
      body.assignedToId !== undefined;

    if (!hasUpdates) {
      return NextResponse.json(
        { success: false, error: "No valid update operation provided" },
        { status: 400 }
      );
    }

    if (body.status !== undefined && !VALID_TICKET_STATUSES.includes(body.status)) {
      return NextResponse.json(
        { success: false, error: `Invalid status: ${body.status}` },
        { status: 400 }
      );
    }

    if (body.priority !== undefined && !VALID_TICKET_PRIORITIES.includes(body.priority)) {
      return NextResponse.json(
        { success: false, error: `Invalid priority: ${body.priority}` },
        { status: 400 }
      );
    }

    const updated = await updateTicket(ticket.id, {
      status: body.status,
      priority: body.priority,
      severity: body.severity,
      departmentId: body.departmentId,
      assignedToId:
        body.assignedToId !== undefined
          ? body.assignedToId
          : body.status
            ? ticket.assignedToId || actor.userId
            : undefined,
      assignedToName:
        body.assignedToName !== undefined
          ? body.assignedToName
          : body.status
            ? ticket.assignedToName || actor.name || "Support Staff"
            : undefined,
      actorId: actor.userId,
      actorName: actor.name || "Support Staff",
      actorRole: actor.role,
    });

    return NextResponse.json({ success: true, ticket: updated });
  } catch (err: any) {
    console.error(`PATCH /api/support/tickets/${params.id} error:`, err);
    return NextResponse.json(
      { success: false, error: "Failed to update ticket" },
      { status: 500 }
    );
  }
}

