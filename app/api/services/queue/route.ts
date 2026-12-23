import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { createAuthoritativeServiceBooking } from "@/lib/services/serviceLifecycle";
import { transitionServiceBookingStatus } from "@/lib/services/serviceLifecycle";
import { businessNow, normalizeBookingPolicies } from "@/lib/services/bookingPolicies";
import { deliverToCustomer } from "@/lib/services/bookingNotifier";
import { NotificationService } from "@/lib/notifications/notificationService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
async function sendQueueAlert(companyId: string, phone: string, name: string, text: string) {
  const delivery = await deliverToCustomer({ companyId, phone, name, subject: "Your place in the queue", text });
  if (delivery.status === "FAILED") console.warn("[QUEUE_ALERT]", delivery.error);
}

/** Queue tickets belong to the business's own day, not the UTC one. */
async function startOfBusinessDay(companyId: string) {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { serviceBookingPolicies: true } });
  const policies = normalizeBookingPolicies(company?.serviceBookingPolicies);
  const now = businessNow(policies);
  return { now, start: new Date(Date.parse(`${now.date}T00:00:00Z`) - policies.timezoneOffsetMinutes * 60_000) };
}

const QUEUE_STATUSES = ["WAITING", "CALLED", "SERVING", "COMPLETED", "NO_SHOW"];
/** What a queue step means for the visit itself. */
const BOOKING_STATUS: Record<string, string> = { CALLED: "CHECKED_IN", SERVING: "IN_PROGRESS", COMPLETED: "COMPLETED", NO_SHOW: "NO_SHOW" };

export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const { start: startOfDay } = await startOfBusinessDay(companyId);

    const tickets = await (prisma as any).serviceQueueTicket.findMany({
      take: 500,
      where: {
        companyId,
        createdAt: { gte: startOfDay },
        status: { in: ["WAITING", "CALLED", "SERVING"] },
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json({
      success: true,
      data: tickets,
      summary: {
        waitingCount: tickets.filter((t: any) => t.status === "WAITING").length,
        servingCount: tickets.filter((t: any) => t.status === "SERVING").length,
      },
    });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage", "pos.access"] }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { customerName, customerPhone, serviceName, staffId, marketplaceListingId, durationMinutes = 30 } = body;

    if (!customerName || !customerPhone) {
      return NextResponse.json({ success: false, error: "customerName and customerPhone are required" }, { status: 400 });
    }

    const { now, start: startOfDay } = await startOfBusinessDay(companyId);
    const [todayCount, waitingCount] = await Promise.all([
      (prisma as any).serviceQueueTicket.count({ where: { companyId, createdAt: { gte: startOfDay } } }),
      (prisma as any).serviceQueueTicket.count({ where: { companyId, status: "WAITING", createdAt: { gte: startOfDay } } }),
    ]);

    const ticketNumber = `A-${String(todayCount + 1).padStart(3, "0")}`;
    const estimatedWaitMinutes = waitingCount * Math.max(10, Number(durationMinutes) || 30);

    let bookingId: string | null = null;
    if (body.createBooking !== false) {
      try {
        const { booking } = await createAuthoritativeServiceBooking({
          companyId,
          marketplaceListingId: marketplaceListingId || null,
          assignedStaffId: staffId || null,
          customerName,
          customerPhone,
          bookingDate: now.date,
          startTime: now.time,
          durationMinutes: Number(durationMinutes) || 30,
          isWalkIn: true,
          channel: "POS",
          notes: serviceName || "Walk-In Queue",
          actorId: context.user?.id || "STAFF",
          actorRole: context.user?.role || "STAFF",
        });
        bookingId = booking.id;
      } catch (err: any) {
        // The customer still gets a ticket; the visit can be recorded at the counter.
        console.warn("[QUEUE_WALK_IN_BOOKING]", err?.message || err);
      }
    }

    const ticket = await (prisma as any).serviceQueueTicket.create({
      data: {
        companyId,
        bookingId,
        staffId: staffId || null,
        ticketNumber,
        customerName,
        customerPhone,
        serviceName: serviceName || "Walk-In Service",
        status: "WAITING",
        estimatedWaitMinutes,
      },
    });

    const queuePosition = waitingCount + 1;
    // Best-effort customer WhatsApp + staff notification
    void sendQueueAlert(
      companyId,
      customerPhone,
      customerName,
      `Hi ${customerName}, your queue ticket is ${ticketNumber} for ${serviceName || "Walk-In Service"}. Position: #${queuePosition} (~${estimatedWaitMinutes} mins est. wait).`
    );
    void NotificationService.publishEvent({
      companyId,
      eventType: "ORDER_CREATED",
      severity: "INFO",
      scope: "STORE",
      title: `Walk-In Ticket ${ticketNumber}`,
      message: `${customerName} joined the queue for ${serviceName || "Walk-In Service"} (#${queuePosition}).`,
      resourceType: "order",
      resourceId: ticket.id,
      recipientPolicy: { type: "STORE_STAFF" },
    }).catch(() => {});

    return NextResponse.json({ success: true, data: ticket, position: queuePosition }, { status: 201 });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage", "pos.access"] }
);

export const PATCH = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { id, status, staffId } = body;
    if (!id || !status) {
      return NextResponse.json({ success: false, error: "id and status are required" }, { status: 400 });
    }

    if (!QUEUE_STATUSES.includes(status)) {
      return NextResponse.json({ success: false, error: "Unknown queue status" }, { status: 400 });
    }

    const existing = await (prisma as any).serviceQueueTicket.findFirst({ where: { id, companyId } });
    if (!existing) {
      return NextResponse.json({ success: false, error: "Queue ticket not found" }, { status: 404 });
    }

    const updated = await (prisma as any).serviceQueueTicket.update({
      where: { id },
      data: {
        status,
        ...(staffId !== undefined ? { staffId: staffId || null } : {}),
        ...(status === "CALLED" ? { calledAt: new Date() } : {}),
        ...(status === "COMPLETED" || status === "NO_SHOW" ? { completedAt: new Date() } : {}),
      },
    });

    // Keep the visit in step with the queue, so the diary, job card and dashboard agree.
    if (existing.bookingId && BOOKING_STATUS[status] && status !== existing.status) {
      await transitionServiceBookingStatus({
        bookingId: existing.bookingId,
        companyId,
        toStatus: BOOKING_STATUS[status],
        actorId: context.user?.id || "STAFF",
        actorRole: context.user?.role || "STAFF",
        reason: `Queue ticket ${existing.ticketNumber}: ${status.toLowerCase()}`,
      }).catch((err: any) => console.warn("[QUEUE_BOOKING_SYNC]", err?.message || err));
    }

    if (status === "CALLED") {
      void sendQueueAlert(
        companyId,
        existing.customerPhone,
        existing.customerName,
        `Hi ${existing.customerName}, your queue ticket ${existing.ticketNumber} is NOW BEING CALLED for ${existing.serviceName}. You're up next — please proceed to the counter/station.`
      );
      void NotificationService.publishEvent({
        companyId,
        eventType: "ORDER_UPDATED",
        severity: "INFO",
        scope: "STORE",
        title: `Ticket ${existing.ticketNumber} Called`,
        message: `${existing.customerName} has been called for ${existing.serviceName}.`,
        resourceType: "order",
        resourceId: existing.id,
        recipientPolicy: { type: "STORE_STAFF" },
      }).catch(() => {});
    }

    return NextResponse.json({ success: true, data: updated });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage", "pos.access"] }
);

