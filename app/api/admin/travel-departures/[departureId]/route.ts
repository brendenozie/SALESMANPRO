import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { parseJsonBody } from "@/lib/api/parseBody";
import { departureScope, travelAbilities } from "@/lib/travel/access";
import { actorOf, answerError, memberName } from "@/lib/travel/adminBookings";
import { DEPARTURE_STATUSES, formatDay } from "@/lib/travel/bookingRules";
import { reportTravelIssue } from "@/lib/travel/bookings";
import { changeDeparture, departureFields } from "@/lib/travel/departures";

const change = departureFields.extend({
  status: z.enum(DEPARTURE_STATUSES).optional(),
  problem: z.object({ text: z.string().trim().min(3, "Describe the problem").max(2000), urgent: z.boolean().optional() }).optional(),
});

// PUT /api/admin/travel-departures/[departureId]. The person leading the trip reports progress and problems.
async function handlePUT(request: Request, context: HandlerContext) {
  const companyId = context.companyId!;
  const id = context.params?.departureId;
  try {
    if (!isValidObjectId(id)) return formatResponse(false, null, "Departure not found", 404);
    const parsed = await parseJsonBody(request, change);
    if (!parsed.success) return parsed.response;
    const { problem, ...details } = parsed.data;
    const may = travelAbilities(context.authContext);
    const scope = departureScope(context.authContext);
    const fields = Object.keys(details).filter((k) => (details as any)[k] !== undefined);
    if (!may.manage && !fields.every((k) => k === "messageToTravellers" || k === "notes" || (k === "status" && ["IN_PROGRESS", "COMPLETED"].includes(details.status!)))) {
      return formatResponse(false, null, "Only a manager or the booking desk can change this", 403);
    }
    const current = await prisma.tourDeparture.findFirst({ where: { id, companyId, ...scope }, include: { tourPackage: { select: { name: true } } } });
    if (!current) return formatResponse(false, null, "Departure not found", 404);
    const actor = actorOf(context);
    if (details.guideId && details.guideId !== current.guideId) details.guideName = await memberName(companyId, details.guideId);
    else if (details.guideId === "" && details.guideName === undefined) details.guideName = null;
    if (problem) await reportTravelIssue({ companyId, departureId: id, about: `${current.tourPackage?.name || "Trip"}, ${formatDay(current.departureDate)}`, dueDate: current.departureDate, ...problem, actor });
    const result = fields.length ? await changeDeparture(companyId, id, details as any, actor, scope) : { departure: current, bookingsChanged: 0, bookingsFailed: 0 };
    return formatResponse(
      true,
      result.departure,
      result.bookingsFailed ? `Saved, but ${result.bookingsFailed} bookings could not be updated. Please check them.` : result.bookingsChanged ? `Saved. ${result.bookingsChanged} bookings were updated.` : "Saved",
    );
  } catch (error) {
    return answerError(error, "[TRAVEL_DEPARTURE_PUT]");
  }
}

async function handleDELETE(_request: Request, context: HandlerContext) {
  const id = context.params?.departureId;
  try {
    if (!isValidObjectId(id)) return formatResponse(false, null, "Departure not found", 404);
    if (!travelAbilities(context.authContext).manage) return formatResponse(false, null, "Only a manager or the booking desk can delete departures", 403);
    const used = await prisma.booking.count({ where: { departureId: id, companyId: context.companyId! } });
    if (used > 0) return formatResponse(false, null, "Bookings belong to this departure, so it must stay on record. Cancel it instead.", 409);
    const { count } = await prisma.tourDeparture.deleteMany({ where: { id, companyId: context.companyId!, bookedSeats: 0 } });
    return count ? formatResponse(true, null, "Departure deleted") : formatResponse(false, null, "Departure not found", 404);
  } catch (error) {
    return answerError(error, "[TRAVEL_DEPARTURE_DELETE]");
  }
}

export const PUT = withApiHandler(handlePUT, { requireAuth: true, requireTenant: true, requireRateLimit: true, timeoutMs: 60_000, requiredPermissions: ["services.manage"], companyRecords: { departureId: "tourDeparture" } });
export const DELETE = withApiHandler(handleDELETE, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { departureId: "tourDeparture" } });
