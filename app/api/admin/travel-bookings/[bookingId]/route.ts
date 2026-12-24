import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";
import { OWN_BOOKING_STATUSES } from "@/lib/services/serviceAccess";
import { travelAbilities, travelBookingScope, TRAVEL_VIEW } from "@/lib/travel/access";
import { actorOf, answerError, BOOKING_FOR_STAFF, bookingFields, bookingViews, memberName } from "@/lib/travel/adminBookings";
import { changeTravelBooking, giveBackSeats, inTransaction, messageCustomer, reportTravelIssue, TravelError, TRAVEL_WHERE } from "@/lib/travel/bookings";
import { holdsSeats, referenceOf, seatsOf } from "@/lib/travel/bookingRules";
import { recordStaffPayment, recordStaffRefund } from "@/lib/travel/payments";

const LINKS = { bookingId: "booking", clientId: "client", tourPackageId: "tourPackage", destinationId: "destination", departureId: "tourDeparture" };

const change = bookingFields.partial().extend({
  recordPaymentAmount: z.coerce.number().positive().optional(),
  paymentMethod: z.string().max(40).nullish(),
  paymentReference: z.string().max(80).nullish(),
  refundAmount: z.coerce.number().positive().optional(),
  refundReference: z.string().max(80).nullish(),
  refundNote: z.string().max(300).nullish(),
  messageToCustomer: z.string().trim().min(2).max(3000).optional(),
  problem: z.object({ text: z.string().trim().min(3, "Describe the problem").max(2000), urgent: z.boolean().optional() }).optional(),
});

async function read(companyId: string, id: string, scope: Record<string, any>) {
  const booking = await prisma.booking.findFirst({ where: { id, companyId, ...TRAVEL_WHERE, ...scope }, include: BOOKING_FOR_STAFF });
  if (!booking) throw new TravelError("Booking not found.", 404);
  return (await bookingViews([booking]))[0];
}

async function handleGET(_request: Request, context: HandlerContext) {
  try {
    if (!isValidObjectId(context.params?.bookingId)) return formatResponse(false, null, "Booking not found", 404);
    return formatResponse(true, await read(context.companyId!, context.params.bookingId, travelBookingScope(context.authContext)));
  } catch (error) {
    return answerError(error, "[TRAVEL_BOOKING_GET]");
  }
}

// PUT /api/admin/travel-bookings/[bookingId]: change details, move it on, take or return money, write, report.
async function handlePUT(request: Request, context: HandlerContext) {
  const companyId = context.companyId!;
  const id = context.params?.bookingId;
  try {
    if (!isValidObjectId(id)) return formatResponse(false, null, "Booking not found", 404);
    const parsed = await parseJsonBody(request, change);
    if (!parsed.success) return parsed.response;
    const { recordPaymentAmount, paymentMethod, paymentReference, refundAmount, refundReference, refundNote, messageToCustomer, problem, currency: _currency, ...details } = parsed.data;
    const may = travelAbilities(context.authContext);
    const scope = travelBookingScope(context.authContext);
    const actor = actorOf(context);
    const current = await read(companyId, id, scope);

    // All permissions are checked before anything is written.
    const fields = Object.keys(details).filter((k) => (details as any)[k] !== undefined);
    if (fields.length && !may.manage) {
      const progress = may.operate && fields.every((k) => k === "status" || k === "notes") && (!details.status || OWN_BOOKING_STATUSES.has(details.status));
      if (!progress) return formatResponse(false, null, "Only a manager or the booking desk can change this", 403);
    }
    if ((messageToCustomer || problem) && !may.operate) return formatResponse(false, null, "You can view this booking but not act on it", 403);
    if (recordPaymentAmount && !may.takePayment) return formatResponse(false, null, "Recording a payment needs the finance or sales permission", 403);
    if (refundAmount && !may.refund) return formatResponse(false, null, "Recording a refund needs the refund permission", 403);
    if (details.assignedToId && details.assignedToId !== current.assignedToId) await memberName(companyId, details.assignedToId);

    if (recordPaymentAmount) await recordStaffPayment({ companyId, bookingId: id, amount: recordPaymentAmount, method: paymentMethod || "CASH", reference: paymentReference, actor, scope });
    if (refundAmount) await recordStaffRefund({ companyId, bookingId: id, amount: refundAmount, reference: refundReference, note: refundNote, actor, scope });
    if (fields.length) await changeTravelBooking(companyId, id, details as any, actor, { scope });
    if (messageToCustomer) await messageCustomer(companyId, id, messageToCustomer, actor, scope);
    if (problem) {
      await reportTravelIssue({ companyId, bookingId: id, about: `${current.title} (${referenceOf({ id, bookingRef: current.bookingRef })})`, dueDate: current.startDate ? new Date(current.startDate) : null, ...problem, actor });
    }
    // Someone who just handed the booking on can no longer see it.
    const after = await read(companyId, id, {});
    return formatResponse(true, after, "Saved");
  } catch (error) {
    return answerError(error, "[TRAVEL_BOOKING_PUT]");
  }
}

// DELETE removes a booking entered by mistake. One with money on it is cancelled instead, so the record stays.
async function handleDELETE(_request: Request, context: HandlerContext) {
  const id = context.params?.bookingId;
  try {
    if (!isValidObjectId(id)) return formatResponse(false, null, "Booking not found", 404);
    if (!travelAbilities(context.authContext).manage) return formatResponse(false, null, "Only a manager or the booking desk can delete bookings", 403);
    await inTransaction(async (tx) => {
      const booking = await tx.booking.findFirst({ where: { id, companyId: context.companyId!, ...TRAVEL_WHERE } });
      if (!booking) throw new TravelError("Booking not found.", 404);
      if ((booking.amountPaid || 0) > 0) throw new TravelError("Money was received for this booking, so its record must stay. Cancel it instead.", 409);
      if (booking.status === "PENDING" && booking.holdExpiresAt) throw new TravelError("The customer is paying for this booking right now. Cancel it instead.", 409);
      if (booking.departureId && holdsSeats(booking.status)) await giveBackSeats(tx, booking.departureId, seatsOf(booking));
      await tx.booking.delete({ where: { id } });
    });
    return formatResponse(true, null, "Booking deleted");
  } catch (error) {
    return answerError(error, "[TRAVEL_BOOKING_DELETE]");
  }
}

export const GET = withApiHandler(handleGET, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: TRAVEL_VIEW, companyRecords: LINKS });
export const PUT = withApiHandler(handlePUT, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage", "finance.transactions"], companyRecords: LINKS });
export const DELETE = withApiHandler(handleDELETE, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: LINKS });
