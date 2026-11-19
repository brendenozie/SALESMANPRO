import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { createAuthoritativeServiceBooking } from "@/lib/services/serviceLifecycle";
import { MetaWhatsAppClient } from "@/lib/whatsapp/metaClient";
import { decryptWhatsAppAccessToken } from "@/lib/whatsapp/credentials";
import { normalizePhoneNumber } from "@/lib/whatsapp/normalizePhone";
import { NotificationService } from "@/lib/notifications/notificationService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
async function sendQueueWhatsAppAlert(companyId: string, phone: string, text: string) {
  try {
    const normalized = normalizePhoneNumber(phone);
    if (!normalized || normalized.replace(/\D/g, "").length < 7) return;

    const account = await prisma.whatsAppAccount.findFirst({
      where: { companyId, status: "CONNECTED" } as any,
    });
    if (!account || !account.phoneNumberId) return;

    const accessToken = decryptWhatsAppAccessToken(account);
    if (!accessToken) return;

    const client = new MetaWhatsAppClient({
      accessToken,
      phoneNumberId: account.phoneNumberId,
    });
    await client.sendTextMessage({ to: normalized, body: text });
  } catch (err) {
    console.warn("[Queue WhatsApp Alert] skipped:", err);
  }
}

export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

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
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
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

    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const [todayCount, waitingCount] = await Promise.all([
      (prisma as any).serviceQueueTicket.count({ where: { companyId, createdAt: { gte: startOfDay } } }),
      (prisma as any).serviceQueueTicket.count({ where: { companyId, status: "WAITING", createdAt: { gte: startOfDay } } }),
    ]);

    const ticketNumber = `A-${String(todayCount + 1).padStart(3, "0")}`;
    const estimatedWaitMinutes = waitingCount * Math.max(10, Number(durationMinutes) || 30);

    let bookingId: string | null = null;
    if (body.createBooking !== false) {
      const now = new Date();
      const startTime = `${String(now.getUTCHours()).padStart(2, "0")}:${String(now.getUTCMinutes()).padStart(2, "0")}`;
      try {
        const { booking } = await createAuthoritativeServiceBooking({
          companyId,
          marketplaceListingId: marketplaceListingId || null,
          assignedStaffId: staffId || null,
          customerName,
          customerPhone,
          bookingDate: now.toISOString().split("T")[0],
          startTime,
          durationMinutes: Number(durationMinutes) || 30,
          isWalkIn: true,
          channel: "POS",
          notes: serviceName || "Walk-In Queue",
          actorId: context.user?.id || "STAFF",
          actorRole: context.user?.role || "STAFF",
        });
        bookingId = booking.id;
      } catch {
        // Queue ticket still issues even if instant walk-in slot collides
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
    void sendQueueWhatsAppAlert(
      companyId,
      customerPhone,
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
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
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

    if (status === "CALLED") {
      void sendQueueWhatsAppAlert(
        companyId,
        existing.customerPhone,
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
  { requireAuth: true, requireTenant: true, requireRateLimit: true }
);

