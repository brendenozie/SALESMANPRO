import { z } from "zod";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { cancelBookingAndPromoteWaitlist, changeSession, markBookingAttendance } from "@/server/services/fitnessService";
import { bookingScope, FITNESS_MONEY_VIEW, FITNESS_WORK, fitnessAbilities } from "@/lib/fitness/access";
import { actorOf, answer } from "@/lib/fitness/http";
import { BOOKING_INCLUDE, presentBooking } from "@/lib/fitness/presentBooking";
import { entriesOf, FITNESS_BOOKING, FitnessError } from "@/lib/fitness/rules";

const schema = z.object({
  title: z.string().trim().max(120).optional(),
  description: z.string().max(2000).optional().nullable(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  status: z.enum(["PENDING", "CONFIRMED", "CANCELLED", "ATTENDED", "NO_SHOW", "COMPLETED", "WAITLISTED"]).optional(),
  educatorId: z.string().optional().nullable(),
  locationId: z.string().optional().nullable(),
  price: z.coerce.number().min(0).optional(),
  notes: z.string().max(1000).optional().nullable(),
  reason: z.string().max(300).optional(),
});
const load = async (id: string) => presentBooking(await prisma.booking.findUniqueOrThrow({ where: { id }, include: BOOKING_INCLUDE }));

export const GET = withApiHandler(
  (_request, context) =>
    answer(async () => {
      if (!isValidObjectId(context.params.bookingId)) throw new FitnessError("Invalid ID format");
      const booking = await prisma.booking.findFirst({ where: { id: context.params.bookingId, companyId: context.companyId!, ...FITNESS_BOOKING, ...bookingScope(context.authContext) }, include: BOOKING_INCLUDE });
      if (!booking) throw new FitnessError("Booking not found.", 404);
      return formatResponse(true, presentBooking(booking), "Booking retrieved", 200, { abilities: fitnessAbilities(context.authContext) } as any);
    }, "[FITNESS_BOOKING_GET]"),
  { requireAuth: true, requireTenant: true, requiredPermissions: FITNESS_MONEY_VIEW }
);

export const PUT = withApiHandler(
  (request, context) =>
    answer(async () => {
      const companyId = context.companyId!;
      const { bookingId } = context.params;
      if (!isValidObjectId(bookingId)) throw new FitnessError("Invalid ID format");
      const parsed = await parseJsonBody(request, schema);
      if (!parsed.success) return parsed.response;
      const { status, reason, ...change } = parsed.data;
      const can = fitnessAbilities(context.authContext);
      const actor = actorOf(context);
      const scope = { ...FITNESS_BOOKING, ...bookingScope(context.authContext) };
      const found = await prisma.booking.findFirst({ where: { id: bookingId, companyId, ...scope }, select: { status: true } });
      if (!found) throw new FitnessError("Booking not found.", 404);

      if (status === "CANCELLED") {
        const res = await cancelBookingAndPromoteWaitlist(companyId, bookingId, { actor, reason, scope });
        return formatResponse(true, await load(bookingId), res.promoted ? "Booking cancelled and next waitlisted member promoted" : "Booking cancelled", 200);
      }
      // The edit form sends the status along with everything else, so a repeated one is not a change.
      const next = status && status !== found.status ? status : undefined;
      if (next === "WAITLISTED") throw new FitnessError("People join the waiting list by booking a full class.", 409);
      if (next === "ATTENDED" || next === "NO_SHOW" || next === "COMPLETED") {
        await markBookingAttendance(companyId, bookingId, next, { actor, scope });
        return formatResponse(true, await load(bookingId), `Booking marked ${next}`, 200);
      }
      // A trainer runs their sessions; the trainer, branch and price are the gym's decision.
      if (!can.desk && (change.educatorId !== undefined || change.locationId !== undefined || change.price !== undefined)) throw new FitnessError("Ask the front desk to change the trainer, branch or price.", 403);
      await changeSession(companyId, bookingId, { ...change, status: next }, { actor, scope });
      return formatResponse(true, await load(bookingId), "Booking updated successfully", 200);
    }, "[FITNESS_BOOKING_UPDATE]"),
  { requireAuth: true, requireTenant: true, requiredPermissions: FITNESS_WORK }
);

/** Removes a booking made by mistake. Its place and credit go back first; one with money on it is only cancelled. */
export const DELETE = withApiHandler(
  (_request, context) =>
    answer(async () => {
      const companyId = context.companyId!;
      const { bookingId } = context.params;
      if (!isValidObjectId(bookingId)) throw new FitnessError("Invalid ID format");
      const found = await prisma.booking.findFirst({ where: { id: bookingId, companyId, ...FITNESS_BOOKING } });
      if (!found) throw new FitnessError("Booking not found.", 404);
      if (["CONFIRMED", "PENDING", "WAITLISTED"].includes(found.status)) await cancelBookingAndPromoteWaitlist(companyId, bookingId, { actor: actorOf(context) });
      if (entriesOf(found).some((p) => p.status === "PAID") || ["ATTENDED", "COMPLETED", "NO_SHOW"].includes(found.status)) {
        return formatResponse(true, await load(bookingId), "This booking has payments or attendance, so it was kept in the records.", 200);
      }
      await prisma.booking.delete({ where: { id: bookingId } });
      await cacheDel(`tenant:${companyId}:fitness-bookings:*`).catch(() => {});
      return formatResponse(true, null, "Booking deleted successfully.", 200);
    }, "[FITNESS_BOOKING_DELETE]"),
  { requireAuth: true, requireTenant: true, requiredPermissions: ["services.manage"] }
);
