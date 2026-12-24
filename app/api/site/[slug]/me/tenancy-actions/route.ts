import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { findLeadCompany, formatViewingTime, leadEvent, notifyTeam } from "@/lib/properties/leads";
import { NotificationService } from "@/lib/notifications/notificationService";

/** Tells the people who run the business about something a tenant did. */
function tellBusiness(company: { id: string; slug: string | null }, page: string, id: string, key: string, title: string, message: string) {
  void NotificationService.publishEvent({
    eventType: "CUSTOMER_MESSAGE",
    severity: "INFO",
    scope: "STORE",
    companyId: company.id,
    title,
    message: message.slice(0, 300),
    actionUrl: `/admin/${company.slug || company.id}/${page}`,
    resourceType: "message",
    resourceId: id,
    recipientPolicy: { type: "COMPANY_ADMINS" },
    channels: ["IN_APP", "EMAIL"],
    idempotencyKey: `tenant:${id}:${key}`,
  } as any).catch((error: any) => console.warn("[TENANT_ACTION_NOTIFY]", error?.message || error));
}

const storefrontPayloadSchema = z.object({}).passthrough();
export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> | { slug: string } }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const { slug } = await context.params;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slug);
    const company = await prisma.company.findFirst({
      where: isObjectId ? { id: slug } : { slug },
      select: { id: true, slug: true },
    });

    if (!company) {
      return NextResponse.json({ success: false, message: "Company not found" }, { status: 404 });
    }

    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const { action, leaseId, moveOutDate, reason } = body;

    if (action === "CANCEL_VIEWING" || action === "RESCHEDULE_VIEWING") {
      const { showingId, dateTime } = body;
      const viewing = isValidObjectId(showingId)
        ? await prisma.showing.findFirst({ where: { id: showingId, companyId: company.id, clientId: session.user.id } })
        : null;
      if (!viewing) return NextResponse.json({ success: false, message: "Viewing not found" }, { status: 404 });
      if (!["Requested", "Scheduled"].includes(viewing.status)) {
        return NextResponse.json({ success: false, message: "This viewing can no longer be changed" }, { status: 409 });
      }
      const canceled = action === "CANCEL_VIEWING";
      const when = canceled ? viewing.dateTime : new Date(dateTime);
      if (!canceled && !(when.getTime() > Date.now())) {
        return NextResponse.json({ success: false, message: "Choose a date and time in the future" }, { status: 400 });
      }
      const text = canceled ? "Canceled by the customer" : `The customer asked to move it to ${formatViewingTime(when)}`;
      const changed = await prisma.showing.update({
        where: { id: viewing.id },
        data: {
          status: canceled ? "Canceled" : "Requested",
          dateTime: when,
          reminderSentAt: null,
          activity: { push: leadEvent("STATUS", text, { by: session.user.name || "Customer" }) as any },
        },
        select: { id: true, status: true, dateTime: true },
      });
      const leadCompany = await findLeadCompany(company.id);
      if (leadCompany) {
        notifyTeam({
          company: leadCompany, model: "showing", id: viewing.id, key: `customer-${action}-${Date.now()}`, agentId: viewing.agentId,
          title: canceled ? `${viewing.clientName} canceled a viewing` : `${viewing.clientName} asked for a new viewing time`,
          message: `${viewing.propertyName}, ${formatViewingTime(when)}`,
        });
      }
      return NextResponse.json({ success: true, data: changed, message: canceled ? "Viewing canceled" : "New time requested. We will confirm it shortly." });
    }

    if (action === "SUBMIT_NOTICE_TO_VACATE") {
      if (!isValidObjectId(leaseId) || !moveOutDate) {
        return NextResponse.json({ success: false, message: "Valid leaseId and moveOutDate are required" }, { status: 400 });
      }

      const consumer = await prisma.consumer.findFirst({
        where: { userId: session.user.id, companyId: company.id },
        include: { hostelMember: true },
      });

      if (!consumer?.hostelMember) {
        return NextResponse.json({ success: false, message: "No tenant profile found" }, { status: 404 });
      }

      const lease = await prisma.propertyLease.findFirst({
        where: {
          id: leaseId,
          companyId: company.id,
          hostelMemberId: consumer.hostelMember.id,
          status: { in: ["ACTIVE", "EXPIRING_SOON"] },
        },
      });

      if (!lease) {
        return NextResponse.json({ success: false, message: "Active lease not found for your account" }, { status: 404 });
      }

      const updated = await prisma.propertyLease.update({
        where: { id: lease.id },
        data: {
          noticeSubmittedAt: new Date(),
          noticeMoveOutDate: new Date(moveOutDate),
          ...(reason ? { terminationReason: String(reason) } : {}),
        },
      });

      tellBusiness(company, "property-leases", lease.id, `notice-${updated.noticeSubmittedAt?.getTime()}`, "Notice to vacate received", `Lease ${lease.leaseNumber}, moving out ${new Date(moveOutDate).toLocaleDateString("en-GB")}`);

      return NextResponse.json(
        { success: true, data: updated, message: "Notice to vacate submitted successfully" },
        { status: 200 }
      );
    }

    if (action === "SUBMIT_MAINTENANCE_REQUEST") {
      const { roomId, category = "GENERAL", priority = "NORMAL", description, photoUrl } = body;
      if (!description || !String(description).trim()) {
        return NextResponse.json({ success: false, message: "Issue description is required" }, { status: 400 });
      }

      const consumer = await prisma.consumer.findFirst({
        where: { userId: session.user.id, companyId: company.id },
        include: { hostelMember: true },
      });
      if (!consumer?.hostelMember) {
        return NextResponse.json({ success: false, message: "No tenant profile found" }, { status: 404 });
      }

      const activeLease = await prisma.propertyLease.findFirst({
        where: {
          companyId: company.id,
          hostelMemberId: consumer.hostelMember.id,
          ...(roomId && isValidObjectId(roomId) ? { roomId } : {}),
          status: { in: ["ACTIVE", "EXPIRING_SOON"] },
        },
        select: { id: true, roomId: true },
      });

      if (!activeLease) {
        return NextResponse.json({ success: false, message: "No active lease found for this unit" }, { status: 404 });
      }

      const descWithPhoto = photoUrl
        ? `${String(description).trim()} [Photo: ${String(photoUrl).trim()}]`
        : String(description).trim();

      const ticket = await prisma.hostelMaintenanceRequest.create({
        data: {
          roomId: activeLease.roomId,
          reportedBy: session.user.id,
          category: String(category),
          // The form calls the middle one "normal".
          priority: (["LOW", "MEDIUM", "HIGH", "URGENT"].includes(String(priority)) ? priority : "MEDIUM") as any,
          description: descWithPhoto,
          status: "PENDING",
        },
      });

      tellBusiness(company, "property-maintenance-requests", ticket.id, "new", `Maintenance request: ${ticket.category}`, ticket.description);

      return NextResponse.json(
        { success: true, data: ticket, message: "Maintenance request submitted successfully" },
        { status: 201 }
      );
    }

    return NextResponse.json({ success: false, message: "Unsupported tenancy action" }, { status: 400 });
  } catch (error) {
    console.error("[TENANCY_ACTIONS_POST]", error);
    return NextResponse.json({ success: false, message: "Failed to process tenancy action" }, { status: 500 });
  }
}
