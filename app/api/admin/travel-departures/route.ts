import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { listTeam } from "@/lib/tasks/taskBoard";
import { departureScope, travelAbilities } from "@/lib/travel/access";
import { actorOf, answerError, memberName, namesOf } from "@/lib/travel/adminBookings";
import { formatDay } from "@/lib/travel/bookingRules";
import { departureFields } from "@/lib/travel/departures";
import { notifyTravelTeam } from "@/lib/travel/travelNotifications";

// GET /api/admin/travel-departures?tourPackageId=&when=upcoming|past
async function handleGET(request: Request, context: HandlerContext) {
  const companyId = context.companyId!;
  try {
    const { searchParams } = new URL(request.url);
    const tourPackageId = searchParams.get("tourPackageId");
    const when = searchParams.get("when");
    // A trip that is still running counts as upcoming.
    const running = { OR: [{ departureDate: { gte: new Date(new Date().toISOString().slice(0, 10)) } }, { status: "IN_PROGRESS" }] };
    const departures = await prisma.tourDeparture.findMany({
      take: 200,
      where: { companyId, ...(tourPackageId ? { tourPackageId } : {}), ...(when === "upcoming" ? running : when === "past" ? { NOT: running } : {}), ...departureScope(context.authContext) },
      include: { tourPackage: { select: { id: true, name: true, price: true, currency: true } } },
      orderBy: { departureDate: when === "past" ? "desc" : "asc" },
    });
    const abilities = travelAbilities(context.authContext);
    const [names, team] = await Promise.all([namesOf(departures.map((d) => d.guideId)), abilities.manage ? listTeam(companyId) : []]);
    return formatResponse(true, { departures: departures.map((d) => ({ ...d, guideName: (d.guideId && names.get(d.guideId)) || d.guideName })), abilities, team });
  } catch (error) {
    return answerError(error, "[TRAVEL_DEPARTURES_GET]");
  }
}

const newDeparture = departureFields.required({ departureDate: true, totalCapacity: true }).extend({
  tourPackageId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Choose a package"),
  status: z.enum(["OPEN", "CLOSED"]).default("OPEN"),
});

// POST /api/admin/travel-departures
async function handlePOST(request: Request, context: HandlerContext) {
  const companyId = context.companyId!;
  try {
    if (!travelAbilities(context.authContext).manage) return formatResponse(false, null, "Only a manager or the booking desk can add departures", 403);
    const parsed = await parseJsonBody(request, newDeparture);
    if (!parsed.success) return parsed.response;
    const { reason: _r, messageToTravellers: _m, ...data } = parsed.data;
    const pkg = await prisma.tourPackage.findFirst({ where: { id: data.tourPackageId, companyId }, select: { name: true } });
    if (!pkg) return formatResponse(false, null, "Package not found", 404);
    if (data.returnDate && data.returnDate < data.departureDate) return formatResponse(false, null, "The return date cannot be before the departure date", 400);
    if (data.cutoffDate && data.cutoffDate > data.departureDate) return formatResponse(false, null, "Booking must close before the trip leaves", 400);
    const guide = data.guideId ? await memberName(companyId, data.guideId) : null;
    const departure = await prisma.tourDeparture.create({
      data: { ...data, companyId, bookedSeats: 0, guideId: data.guideId || null, guideName: guide || data.guideName || null },
      include: { tourPackage: { select: { id: true, name: true, price: true, currency: true } } },
    });
    if (departure.guideId) {
      const actor = actorOf(context);
      void notifyTravelTeam({
        companyId, departureId: departure.id, eventType: "TASK_ASSIGNED", only: true, userIds: [departure.guideId], excludeUserId: actor.id,
        title: `You are leading ${pkg.name}`, message: formatDay(departure.departureDate), key: `travel-guide-${departure.id}-${departure.guideId}-new`,
      });
    }
    return formatResponse(true, departure, "Departure created", 201);
  } catch (error) {
    return answerError(error, "[TRAVEL_DEPARTURES_POST]");
  }
}

export const GET = withApiHandler(handleGET, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.view", "services.manage"], companyRecords: { tourPackageId: "tourPackage" } });
export const POST = withApiHandler(handlePOST, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: { tourPackageId: "tourPackage" } });
