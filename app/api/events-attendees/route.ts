import prisma from "@/server/db/prismadb";
import { NextResponse } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const attendeePatchSchema = z.object({
  attendeeId: z.string().min(1),
  checkInStatus: z.enum(["CHECKED_IN", "PENDING", "CANCELLED", "NO_SHOW"]),
  companyId: z.string().optional(),
});

const ALLOWED_STAFF_ROLES = ["SUPER_ADMIN", "ADMIN", "STAFF", "CASHIER"];

async function handleGet(req: Request, context: any) {
  try {
    const { searchParams } = new URL(req.url);
    const requestedCompanyId = searchParams.get("companyId");
    const eventId = searchParams.get("eventId");
    const search = searchParams.get("search")?.toLowerCase();

    const authRes = await resolveAuthorizedCompany(context.user as any, requestedCompanyId || context.companyId);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json(
        { success: false, error: authRes.error || "Forbidden" },
        { status: authRes.status || 403 },
      );
    }
    const companyId = authRes.companyId;

    const whereClause: any = { companyId };
    if (eventId) {
      if (!isValidObjectId(eventId)) {
        return NextResponse.json({ success: false, error: "Invalid eventId format" }, { status: 400 });
      }
      whereClause.eventId = eventId;
    }

    if (search) {
      whereClause.OR = [
        { fullName: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { ticketCode: { contains: search, mode: "insensitive" } },
        { purchase: { buyerName: { contains: search, mode: "insensitive" } } },
      ];
    }

    const attendees = await prisma.eventTicketAttendee.findMany({
      where: whereClause,
      include: {
        ticket: {
          select: {
            name: true,
            ticketType: true,
            price: true,
            currency: true,
          },
        },
        event: {
          select: {
            title: true,
          },
        },
        purchase: {
          select: {
            paymentStatus: true,
            paymentMethod: true,
            buyerName: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    return NextResponse.json({ success: true, data: attendees });
  } catch (error: any) {
    console.error("[ATTENDEES_INDEX_CRASH]:", error);
    return NextResponse.json(
      { success: false, error: "Failed to pull attendee list contexts." },
      { status: 500 },
    );
  }
}

async function handlePatch(req: Request, context: any) {
  try {
    const parsed_body = await parseJsonBody(req, attendeePatchSchema);
    if (!parsed_body.success) return parsed_body.response;
    const { attendeeId, checkInStatus, companyId: requestedCompanyId } = parsed_body.data;

    if (!isValidObjectId(attendeeId)) {
      return NextResponse.json({ success: false, error: "Invalid attendeeId format" }, { status: 400 });
    }

    const authRes = await resolveAuthorizedCompany(context.user as any, requestedCompanyId || context.companyId);
    if (!authRes.authorized || !authRes.companyId) {
      return NextResponse.json(
        { success: false, error: authRes.error || "Forbidden" },
        { status: authRes.status || 403 },
      );
    }
    const companyId = authRes.companyId;

    // Enforce tenant ownership before updating check-in status
    const existing = await prisma.eventTicketAttendee.findFirst({
      where: {
        id: attendeeId,
        event: { companyId },
      },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Attendee not found in your store" },
        { status: 404 },
      );
    }

    const updatedAttendee = await prisma.eventTicketAttendee.update({
      where: { id: attendeeId },
      data: {
        checkInStatus,
        checkedInAt: checkInStatus === "CHECKED_IN" ? new Date() : null,
      },
    });

    return NextResponse.json({ success: true, data: updatedAttendee });
  } catch (error: any) {
    console.error("[ATTENDEES_PATCH_ERROR]:", error);
    return NextResponse.json(
      { success: false, error: "Status swap failure" },
      { status: 500 },
    );
  }
}

export const GET = withApiHandler(handleGet, {
  requireAuth: true,
  allowedRoles: ALLOWED_STAFF_ROLES,
});

export const PATCH = withApiHandler(handlePatch, {
  requireAuth: true,
  allowedRoles: ALLOWED_STAFF_ROLES,
});
