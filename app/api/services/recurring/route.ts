import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { BookingInputError, createAuthoritativeServiceBooking, SlotConflictError } from "@/lib/services/serviceLifecycle";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();

const book = async (input: Parameters<typeof createAuthoritativeServiceBooking>[0]) => {
  try {
    return { booking: (await createAuthoritativeServiceBooking(input)).booking as any, refused: null };
  } catch (error: any) {
    if (!(error instanceof SlotConflictError) && !(error instanceof BookingInputError)) throw error;
    return {
      booking: null as any,
      refused: NextResponse.json({ success: false, error: error.message.replace(/^Slot conflict: /, "") }, { status: error.statusCode }),
    };
  }
};
function computeNextRunDate(current: Date, frequency: string, interval: number): Date {
  const next = new Date(current);
  const step = Math.max(1, interval || 1);
  if (frequency === "DAILY") next.setUTCDate(next.getUTCDate() + step);
  else if (frequency === "BI_WEEKLY") next.setUTCDate(next.getUTCDate() + 14 * step);
  else if (frequency === "MONTHLY") next.setUTCMonth(next.getUTCMonth() + step);
  else next.setUTCDate(next.getUTCDate() + 7 * step);
  return next;
}

export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ success: false, error: "Authorized companyId required" }, { status: 403 });
    }

    const rules = await (prisma as any).serviceRecurrenceRule.findMany({
      where: { companyId },
      take: 100,
      orderBy: { nextRunDate: "asc" },
    });

    return NextResponse.json({ success: true, data: rules });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"] }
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
    const {
      customerName,
      customerPhone,
      customerEmail,
      consumerId,
      marketplaceListingId,
      assignedStaffId,
      vertical = "GENERAL_SERVICE",
      frequency = "WEEKLY",
      interval = 1,
      daysOfWeek = [],
      startTime = "09:00",
      durationMinutes = 60,
      firstDate,
      endDate,
    } = body;

    if (!customerName || !customerPhone || !firstDate) {
      return NextResponse.json({ success: false, error: "customerName, customerPhone, and firstDate are required" }, { status: 400 });
    }

    const firstRun = new Date(`${String(firstDate).slice(0, 10)}T00:00:00.000Z`);
    const nextRunDate = computeNextRunDate(firstRun, frequency, Number(interval));

    const { booking, refused } = await book({
      companyId,
      marketplaceListingId: marketplaceListingId || null,
      consumerId: consumerId || null,
      assignedStaffId: assignedStaffId || null,
      customerName,
      customerPhone,
      customerEmail: customerEmail || null,
      vertical,
      bookingDate: firstRun,
      startTime,
      durationMinutes: Number(durationMinutes) || 60,
      channel: "POS",
      notes: `Recurring (${frequency})`,
      actorId: context.user?.id || "STAFF",
      actorRole: context.user?.role || "ADMIN",
    });
    if (refused) return refused;

    const rule = await (prisma as any).serviceRecurrenceRule.create({
      data: {
        companyId,
        consumerId: consumerId || null,
        marketplaceListingId: marketplaceListingId || null,
        assignedStaffId: assignedStaffId || null,
        customerName,
        customerPhone,
        customerEmail: customerEmail || null,
        vertical,
        frequency,
        interval: Number(interval) || 1,
        daysOfWeek,
        startTime,
        durationMinutes: Number(durationMinutes) || 60,
        nextRunDate,
        endDate: endDate ? new Date(`${String(endDate).slice(0, 10)}T23:59:59.999Z`) : null,
      },
    });

    await prisma.serviceBooking.update({
      where: { id: booking.id },
      data: { recurrenceRuleId: rule.id } as any,
    });

    return NextResponse.json({ success: true, data: { rule, firstBooking: booking } }, { status: 201 });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"] }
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
    const { id, action, isActive } = body;
    if (!id) {
      return NextResponse.json({ success: false, error: "Rule id is required" }, { status: 400 });
    }

    const rule = await (prisma as any).serviceRecurrenceRule.findFirst({ where: { id, companyId } });
    if (!rule) {
      return NextResponse.json({ success: false, error: "Recurrence rule not found" }, { status: 404 });
    }

    if (action === "GENERATE_NEXT") {
      const targetDate = new Date(rule.nextRunDate);
      const { booking, refused } = await book({
        companyId,
        marketplaceListingId: rule.marketplaceListingId || null,
        consumerId: rule.consumerId || null,
        assignedStaffId: rule.assignedStaffId || null,
        customerName: rule.customerName,
        customerPhone: rule.customerPhone,
        customerEmail: rule.customerEmail || null,
        vertical: rule.vertical,
        bookingDate: targetDate,
        startTime: rule.startTime,
        durationMinutes: rule.durationMinutes,
        channel: "POS",
        notes: `Recurring (${rule.frequency})`,
        idempotencyKey: `recur-${rule.id}-${targetDate.toISOString().split("T")[0]}`,
        actorId: context.user?.id || "STAFF",
        actorRole: context.user?.role || "ADMIN",
      });
      if (refused) return refused;
      await prisma.serviceBooking.update({
        where: { id: booking.id },
        data: { recurrenceRuleId: rule.id } as any,
      });
      const updatedRule = await (prisma as any).serviceRecurrenceRule.update({
        where: { id: rule.id },
        data: { nextRunDate: computeNextRunDate(targetDate, rule.frequency, rule.interval) },
      });
      return NextResponse.json({ success: true, data: { rule: updatedRule, booking } });
    }

    const updated = await (prisma as any).serviceRecurrenceRule.update({
      where: { id: rule.id },
      data: { ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}) },
    });

    return NextResponse.json({ success: true, data: updated });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"] }
);

