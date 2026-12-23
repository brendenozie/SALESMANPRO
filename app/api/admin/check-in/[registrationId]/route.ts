import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const PUT = withApiHandler(
  async (req, context) => {
    const companyId = context.companyId;
    const registrationId = context.params?.registrationId;
    if (!isValidObjectId(registrationId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }

    if (!registrationId) {
      return formatResponse(
        false,
        null,
        "Attendee registration ID is required",
        400,
      );
    }
    if (!companyId) {
      return formatResponse(
        false,
        null,
        "Authorized company context required",
        403,
      );
    }

    const raw_body = await req.json().catch(() => ({}));
    const parsed_body = portalPayloadSchema.safeParse(raw_body);
    if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
    const body = parsed_body.data as any;
    const { status } = body || {}; // Expected: "REGISTERED" or "ATTENDED"

    const isCheckedIn = status === "ATTENDED" || status === "CHECKED_IN";

    const attendee = await prisma.eventTicketAttendee.findFirst({
      where: {
        id: registrationId,
        event: { companyId },
      },
      include: {
        purchase: { select: { paymentStatus: true } },
      },
    });

    if (!attendee) {
      return formatResponse(false, null, "Attendee record not found in your store.", 404);
    }

    if (
      attendee.checkInStatus === "CANCELLED" ||
      attendee.purchase?.paymentStatus === "CANCELLED" ||
      attendee.purchase?.paymentStatus === "REFUNDED"
    ) {
      return formatResponse(
        false,
        null,
        "This ticket has been cancelled or refunded and cannot be checked in.",
        400
      );
    }

    if (
      isCheckedIn &&
      (attendee.purchase?.paymentStatus === "PENDING" ||
        attendee.purchase?.paymentStatus === "FAILED")
    ) {
      return formatResponse(
        false,
        null,
        `Ticket payment is ${attendee.purchase.paymentStatus}. Confirm payment before check-in.`,
        400
      );
    }

    const operator = context.user?.name || context.user?.email || "Staff";

    // Update attendee check-in state
    const updatedRecord = await prisma.eventTicketAttendee.update({
      where: { id: registrationId },
      data: {
        checkInStatus: isCheckedIn ? "CHECKED_IN" : "PENDING",
        checkedInAt: isCheckedIn ? new Date() : null,
        checkedInBy: isCheckedIn ? operator : null,
      },
    });

    const message = isCheckedIn
      ? `Successfully checked in ${updatedRecord.fullName}. Welcome!`
      : `Reverted check-in tracking for ${updatedRecord.fullName}.`;

    return NextResponse.json({
      success: true,
      message,
      attendee: {
        id: updatedRecord.id,
        fullName: updatedRecord.fullName,
        checkedIn: isCheckedIn,
        checkInStatus: updatedRecord.checkInStatus,
        checkedInAt: updatedRecord.checkedInAt,
        checkedInBy: updatedRecord.checkedInBy,
      },
    });
  },
  {
    requireAuth: true,
    requireTenant: true,
    requiredPermissions: ["services.view", "services.manage"], companyRecords: { registrationId: "eventTicketAttendee" },
  },
);

export const PATCH = PUT;
