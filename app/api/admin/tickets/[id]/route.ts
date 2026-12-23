// =========================================================
// app/api/admin/tickets/[id]/route.ts
// =========================================================

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { clearEventCaches } from "@/lib/events/eventCache";
import { ticketUpdateProblem } from "@/lib/events/ticketRules";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
interface Params {
  params: Promise<{ id: string }>;
}

const VALID_TICKET_TYPES = [
  "REGULAR",
  "VIP",
  "VVIP",
  "EARLY_BIRD",
  "STUDENT",
  "GROUP",
  "BACKSTAGE",
  "ONLINE",
  "FREE",
];

// =========================================================
// GET SINGLE TICKET
// =========================================================

async function getTicket(request: Request, context: any) {
  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const companyId = context.companyId;
  const ticket = await prisma.eventTicket.findFirst({
    where: {
      id,
      ...(companyId ? { OR: [{ companyId }, { event: { companyId } }] } : {}),
    },
    include: {
      event: true,
    },
  });

  if (!ticket) {
    return formatResponse(false, null, "Ticket not found", 404);
  }

  return formatResponse(true, { data: ticket }, null, 200);
}

// =========================================================
// UPDATE TICKET
// =========================================================

async function updateTicket(request: Request, context: any) {
  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  const companyId = context.companyId;
  const existingTicket = await prisma.eventTicket.findFirst({
    where: {
      id,
      ...(companyId ? { OR: [{ companyId }, { event: { companyId } }] } : {}),
    },
  });

  if (!existingTicket) {
    return formatResponse(false, null, "Ticket not found", 404);
  }

  const problem = ticketUpdateProblem(body, existingTicket);
  if (problem) return formatResponse(false, null, problem, 400);

  const updateData: any = {};

  if (body.name !== undefined) updateData.name = body.name;
  if (body.description !== undefined) updateData.description = body.description;
  if (body.ticketType !== undefined) {
    if (!VALID_TICKET_TYPES.includes(body.ticketType)) {
      return formatResponse(false, null, "Invalid ticket type", 400);
    }
    updateData.ticketType = body.ticketType;
  }
  if (body.price !== undefined) {
    if (typeof body.price !== "number" || body.price < 0) {
      return formatResponse(false, null, "Invalid price", 400);
    }
    updateData.price = body.price;
  }
  if (body.quantityTotal !== undefined) {
    if (typeof body.quantityTotal !== "number" || body.quantityTotal < existingTicket.quantitySold) {
      return formatResponse(
        false,
        null,
        `quantityTotal cannot be less than quantitySold (${existingTicket.quantitySold})`,
        400
      );
    }
    updateData.quantityTotal = body.quantityTotal;
  }
  if (body.currency !== undefined) updateData.currency = body.currency;
  if (body.originalPrice !== undefined) updateData.originalPrice = body.originalPrice;
  if (body.discountAmount !== undefined) updateData.discountAmount = body.discountAmount;
  if (body.minPerOrder !== undefined) updateData.minPerOrder = body.minPerOrder;
  if (body.maxPerOrder !== undefined) updateData.maxPerOrder = body.maxPerOrder;
  if (body.isActive !== undefined) updateData.isActive = body.isActive;
  if (body.isVisible !== undefined) updateData.isVisible = body.isVisible;
  if (body.perks !== undefined) updateData.perks = Array.isArray(body.perks) ? body.perks : [];
  if (body.requiresApproval !== undefined) updateData.requiresApproval = body.requiresApproval;
  if (body.colorHex !== undefined) updateData.colorHex = body.colorHex;
  if (body.imageUrl !== undefined) updateData.imageUrl = body.imageUrl;

  if (body.salesStartDate !== undefined) {
    updateData.salesStartDate = body.salesStartDate ? new Date(body.salesStartDate) : null;
  }
  if (body.salesEndDate !== undefined) {
    updateData.salesEndDate = body.salesEndDate ? new Date(body.salesEndDate) : null;
  }

  const updatedTicket = await prisma.eventTicket.update({
    where: { id },
    data: updateData,
    include: {
      event: true,
    },
  });

  await clearEventCaches(companyId, updatedTicket.eventId);

  return formatResponse(
    true,
    {
      data: updatedTicket,
    },
    "Ticket updated successfully",
    200
  );
}

// =========================================================
// DELETE TICKET
// =========================================================

async function deleteTicket(request: Request, context: any) {
  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }

  const companyId = context.companyId;
  const existingTicket = await prisma.eventTicket.findFirst({
    where: {
      id,
      ...(companyId ? { OR: [{ companyId }, { event: { companyId } }] } : {}),
    },
  });

  if (!existingTicket) {
    return formatResponse(false, null, "Ticket not found", 404);
  }

  const purchases = await prisma.eventTicketPurchase.count({
    where: {
      ticketId: id,
    },
  });

  if (purchases > 0) {
    return formatResponse(
      false,
      null,
      "Cannot delete ticket tier with existing customer purchases. Deactivate the ticket instead.",
      400
    );
  }

  await prisma.eventTicket.delete({
    where: { id },
  });

  await clearEventCaches(companyId, existingTicket.eventId);

  return formatResponse(
    true,
    {
      deletedId: id,
    },
    "Ticket deleted successfully",
    200
  );
}

export const GET = withApiHandler(getTicket, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["services.view", "services.manage"], companyRecords: { id: "eventTicket", eventId: "event", ticketId: "eventTicket" },
});
export const PATCH = withApiHandler(updateTicket, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["services.manage"], companyRecords: { id: "eventTicket", eventId: "event", ticketId: "eventTicket" },
});
export const PUT = withApiHandler(updateTicket, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["services.manage"], companyRecords: { id: "eventTicket", eventId: "event", ticketId: "eventTicket" },
});
export const DELETE = withApiHandler(deleteTicket, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["services.manage"], companyRecords: { id: "eventTicket", eventId: "event", ticketId: "eventTicket" },
});
