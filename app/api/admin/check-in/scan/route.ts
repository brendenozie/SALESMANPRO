// =========================================================
// app/api/admin/check-in/scan/route.ts
// Fast QR Code & Ticket Code Validation Endpoint
// =========================================================

import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(
  async (req, context) => {
    const raw_body = await req.json().catch(() => ({}));
    const parsed_body = portalPayloadSchema.safeParse(raw_body);
    if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
    const body = parsed_body.data as any;
    let { code, ticketCode, eventId, companyId, autoCheckIn = true } = body;

    // Support either code or ticketCode
    const rawCode = (code || ticketCode || "").trim();

    if (!rawCode) {
      return formatResponse(false, null, "Ticket code or QR token is required", 400);
    }

    // Parse potential JSON QR payload (e.g. { ticketCode: "...", eventId: "..." })
    let parsedTicketCode = rawCode;
    try {
      if (rawCode.startsWith("{") && rawCode.endsWith("}")) {
        const parsed = JSON.parse(rawCode);
        if (parsed.ticketCode) {
          parsedTicketCode = parsed.ticketCode;
        }
        if (parsed.eventId && !eventId) {
          eventId = parsed.eventId;
        }
      }
    } catch (e) {}

    // Look up attendee by ticketCode or attendee id (only query id if valid ObjectId)
    const lookupOr: any[] = [{ ticketCode: parsedTicketCode }];
    if (isValidObjectId(parsedTicketCode)) {
      lookupOr.push({ id: parsedTicketCode });
    }

    const attendee = await prisma.eventTicketAttendee.findFirst({
      where: {
        // Another company's ticket is simply not found, so nothing about its event is shown.
        event: { companyId: context.companyId! },
        OR: lookupOr,
      },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            companyId: true,
            startDateTime: true,
            location: true,
            eventStatus: true,
          },
        },
        ticket: {
          select: {
            id: true,
            name: true,
            ticketType: true,
            price: true,
          },
        },
        purchase: {
          select: {
            id: true,
            paymentStatus: true,
            buyerName: true,
            buyerEmail: true,
            totalAmount: true,
          },
        },
      },
    });

    if (!attendee) {
      return formatResponse(
        false,
        { code: parsedTicketCode, status: "INVALID" },
        "Invalid Ticket: No matching ticket record found",
        404
      );
    }

    // Validate Event match if eventId is specified
    if (eventId && attendee.eventId !== eventId) {
      return formatResponse(
        false,
        {
          code: parsedTicketCode,
          status: "WRONG_EVENT",
          expectedEvent: attendee.event?.title,
        },
        `Invalid Ticket: This ticket is for "${attendee.event?.title}", not this event.`,
        400
      );
    }

    // Validate Tenant match strictly against authorized context.companyId
    const targetCompanyId = context.companyId;
    if (targetCompanyId && attendee.event?.companyId !== targetCompanyId) {
      return formatResponse(
        false,
        { code: parsedTicketCode, status: "TENANT_MISMATCH" },
        "Unauthorized: Ticket belongs to a different company organization.",
        403
      );
    }

    if (attendee.event?.eventStatus === "CANCELLED") {
      return formatResponse(false, { code: parsedTicketCode, status: "EVENT_CANCELLED" }, "This event has been cancelled.", 400);
    }

    // Check cancellation / refund
    if ((attendee.checkInStatus as string) === "CANCELLED" || attendee.purchase?.paymentStatus === "CANCELLED" || attendee.purchase?.paymentStatus === "REFUNDED") {
      return formatResponse(
        false,
        {
          code: parsedTicketCode,
          status: "CANCELLED",
          attendee: {
            id: attendee.id,
            name: attendee.fullName,
            email: attendee.email,
            ticketType: attendee.ticket?.name,
          },
        },
        "This ticket has been cancelled or refunded and is not valid for entry.",
        400
      );
    }

    // Reject unpaid / failed tickets
    if (attendee.purchase?.paymentStatus === "PENDING" || attendee.purchase?.paymentStatus === "FAILED") {
      return formatResponse(
        false,
        {
          code: parsedTicketCode,
          status: "UNPAID",
          paymentStatus: attendee.purchase.paymentStatus,
          attendee: {
            id: attendee.id,
            name: attendee.fullName,
            email: attendee.email,
            ticketType: attendee.ticket?.name,
          },
        },
        `Ticket payment is ${attendee.purchase.paymentStatus}. Payment must be confirmed before check-in.`,
        402
      );
    }

    // Check if already checked in
    if ((attendee.checkInStatus as string) === "CHECKED_IN") {
      return formatResponse(
        false,
        {
          code: parsedTicketCode,
          status: "ALREADY_CHECKED_IN",
          checkedInAt: attendee.checkedInAt?.toISOString() || null,
          checkedInBy: (attendee as any).checkedInBy || "Staff",
          attendee: {
            id: attendee.id,
            name: attendee.fullName,
            email: attendee.email,
            ticketType: attendee.ticket?.name,
            eventTitle: attendee.event?.title,
          },
        },
        `ALREADY CHECKED IN at ${attendee.checkedInAt ? new Date(attendee.checkedInAt).toLocaleTimeString() : "earlier"} by ${(attendee as any).checkedInBy || "Staff"}`,
        409
      );
    }

    // Valid ticket! If autoCheckIn is true, perform atomic check-in
    let finalStatus: string = attendee.checkInStatus;
    let checkedInAt = attendee.checkedInAt;
    const operator = context.user?.name || context.user?.email || "Check-in Scanner";

    if (autoCheckIn) {
      const checkInTime = new Date();
      const claim = await prisma.eventTicketAttendee.updateMany({
        where: { id: attendee.id, checkInStatus: "PENDING" },
        data: {
          checkInStatus: "CHECKED_IN",
          checkedInAt: checkInTime,
          checkedInBy: operator,
        } as any,
      });

      if (claim.count === 0) {
        return formatResponse(
          false,
          { code: parsedTicketCode, status: "ALREADY_CHECKED_IN" },
          "ALREADY CHECKED IN or no longer valid. Scan again to see why.",
          409
        );
      }

      finalStatus = "CHECKED_IN";
      checkedInAt = checkInTime;
    }

    return formatResponse(
      true,
      {
        valid: true,
        checkedIn: autoCheckIn,
        checkInStatus: finalStatus,
        checkedInAt: checkedInAt?.toISOString(),
        checkedInBy: operator,
        attendee: {
          id: attendee.id,
          name: attendee.fullName,
          email: attendee.email,
          phone: attendee.phone,
          ticketCode: attendee.ticketCode,
          ticketType: attendee.ticket?.name || "General Admission",
          eventTitle: attendee.event?.title,
          paymentStatus: attendee.purchase?.paymentStatus,
        },
      },
      autoCheckIn
        ? `SUCCESS: Checked in ${attendee.fullName} (${attendee.ticket?.name || "General Admission"})`
        : `VALID TICKET for ${attendee.fullName}`,
      200
    );
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["services.view", "services.manage"], companyRecords: { eventId: "event" },
  }
);
