import { z } from "zod";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import prisma from "@/server/db/prismadb";
import { cancelClassSchedule, updateClassSchedule } from "@/server/services/fitnessService";
import { classScope, FITNESS_VIEW, fitnessAbilities, seesOwnOnly } from "@/lib/fitness/access";
import { actorOf, answer } from "@/lib/fitness/http";
import { FitnessError, isCurrent, membershipLabel, moneyOf } from "@/lib/fitness/rules";

const schema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().max(2000).optional().nullable(),
  educatorId: z.string().optional().nullable(),
  locationId: z.string().optional().nullable(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  maxCapacity: z.coerce.number().int().min(1).max(5000).optional(),
  price: z.coerce.number().min(0).optional(),
});

/** One class with everyone in it, for the register. */
export const GET = withApiHandler(
  (_request, context) =>
    answer(async () => {
      const companyId = context.companyId!;
      const { scheduleId } = context.params;
      if (!isValidObjectId(scheduleId)) throw new FitnessError("Invalid ID format");
      const schedule = await prisma.fitnessClassSchedule.findFirst({
        where: { id: scheduleId, companyId, ...classScope(context.authContext) },
        include: { educator: { select: { id: true, user: { select: { name: true } } } }, location: { select: { id: true, name: true } } },
      });
      if (!schedule) throw new FitnessError("Class not found", 404);
      const bookings = await prisma.booking.findMany({
        where: { companyId, classScheduleId: schedule.id, status: { not: "CANCELLED" } },
        select: {
          id: true, status: true, waitlistPosition: true, checkedInAt: true, notes: true, consumerId: true, creditUsed: true, totalPrice: true, amountPaid: true, refundAmount: true, currency: true,
          consumer: { select: { id: true, user: { select: { name: true, phone: true } } } },
        },
        orderBy: { createdAt: "asc" }, take: 1000,
      });
      const ids = [...new Set(bookings.map((b) => b.consumerId).filter((v): v is string => Boolean(v)))];
      const memberships = await prisma.fitnessMembership.findMany({ where: { companyId, consumerId: { in: ids } }, select: { consumerId: true, status: true, endDate: true, gracePeriodEndsAt: true, plan: { select: { name: true } } }, orderBy: { endDate: "desc" } });
      const own = seesOwnOnly(context.authContext);
      const roster = bookings.map((b) => {
        const theirs = memberships.filter((m) => m.consumerId === b.consumerId);
        const m = theirs.find((x) => isCurrent(x)) || theirs[0];
        return {
          id: b.id, status: b.status, waitlistPosition: b.waitlistPosition, checkedInAt: b.checkedInAt, notes: b.notes, consumerId: b.consumerId, name: b.consumer?.user?.name || "Member",
          phone: own ? null : b.consumer?.user?.phone || null, balanceDue: moneyOf(b).balanceDue, currency: b.currency, membership: m ? { plan: m.plan.name, status: membershipLabel(m), endDate: m.endDate } : null,
        };
      });
      return formatResponse(true, { schedule, roster }, "Class retrieved", 200, { abilities: fitnessAbilities(context.authContext) } as any);
    }, "[FITNESS_CLASS_GET]"),
  { requireAuth: true, requireTenant: true, requiredPermissions: FITNESS_VIEW }
);

export const PUT = withApiHandler(
  (request, context) =>
    answer(async () => {
      if (!isValidObjectId(context.params.scheduleId)) throw new FitnessError("Invalid ID format");
      const parsed = await parseJsonBody(request, schema);
      if (!parsed.success) return parsed.response;
      return formatResponse(true, await updateClassSchedule(context.companyId!, context.params.scheduleId, parsed.data, actorOf(context)), "Class updated", 200);
    }, "[FITNESS_CLASS_UPDATE]"),
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);

/** Cancels the class and everyone's place in it. The record is kept. */
export const DELETE = withApiHandler(
  (request, context) =>
    answer(async () => {
      if (!isValidObjectId(context.params.scheduleId)) throw new FitnessError("Invalid ID format");
      const reason = new URL(request.url).searchParams.get("reason")?.slice(0, 300) || undefined;
      const result = await cancelClassSchedule(context.companyId!, context.params.scheduleId, actorOf(context), reason);
      return formatResponse(true, result, result.cancelledBookings ? `Class cancelled. ${result.cancelledBookings} people are being told.` : "Class cancelled", 200);
    }, "[FITNESS_CLASS_CANCEL]"),
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);
