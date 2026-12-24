import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { hasAnyPermission } from "@/lib/rbac";
import { listTeam } from "@/lib/tasks/taskBoard";
import { TAKE_PAYMENT, travelAbilities, travelBookingScope, TRAVEL_VIEW } from "@/lib/travel/access";
import { actorOf, answerError, BOOKING_FOR_STAFF, bookingFields, bookingViews, memberName } from "@/lib/travel/adminBookings";
import { isTravelStatus, TRAVEL_BOOKING_TYPES } from "@/lib/travel/bookingRules";
import { createTravelBooking } from "@/lib/travel/bookings";
import { recordStaffPayment } from "@/lib/travel/payments";
import { z } from "zod";

const LINKS = { clientId: "client", tourPackageId: "tourPackage", departureId: "tourDeparture", destinationId: "destination" };

// GET /api/admin/travel-bookings?status=&search=&departureId=&cursor=
async function handleGET(request: Request, context: HandlerContext) {
  const companyId = context.companyId!;
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const search = searchParams.get("search")?.trim().slice(0, 100);
    const departureId = searchParams.get("departureId");
    const cursor = searchParams.get("cursor");
    const contains = { contains: search, mode: "insensitive" as const };
    const take = 200;
    const base = { companyId, bookingType: { in: [...TRAVEL_BOOKING_TYPES] } };
    const bookings = await prisma.booking.findMany({
      where: {
        ...base,
        ...(isTravelStatus(status) ? { status } : {}),
        ...(departureId && /^[0-9a-f]{24}$/i.test(departureId) ? { departureId } : {}),
        ...(search ? { OR: [{ bookingRef: contains }, { title: contains }, { contactName: contains }, { contactEmail: contains }, { contactPhone: contains }] } : {}),
        ...travelBookingScope(context.authContext),
      },
      include: BOOKING_FOR_STAFF,
      orderBy: { createdAt: "desc" },
      take,
      ...(cursor && /^[0-9a-f]{24}$/i.test(cursor) ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    const abilities = travelAbilities(context.authContext);
    const [views, team] = await Promise.all([bookingViews(bookings), abilities.manage ? listTeam(companyId) : []]);
    return formatResponse(true, {
      bookings: views,
      nextCursor: bookings.length === take ? bookings[take - 1].id : null,
      abilities,
      team,
    });
  } catch (error) {
    return answerError(error, "[TRAVEL_BOOKINGS_GET]");
  }
}

const newBooking = bookingFields
  .partial()
  .required({ title: true, bookingType: true, startDate: true, endDate: true, totalPrice: true })
  .extend({ status: z.enum(["PENDING", "CONFIRMED"]).optional(), amountPaid: z.coerce.number().min(0).optional(), paymentMethod: z.string().max(40).nullish(), paymentReference: z.string().max(80).nullish() });

// POST /api/admin/travel-bookings: a booking taken by phone, at the desk or by message.
async function handlePOST(request: Request, context: HandlerContext) {
  const companyId = context.companyId!;
  try {
    if (!travelAbilities(context.authContext).manage) return formatResponse(false, null, "Only a manager or the booking desk can add bookings", 403);
    const parsed = await parseJsonBody(request, newBooking);
    if (!parsed.success) return parsed.response;
    const { amountPaid, paymentMethod, paymentReference, status, ...body } = parsed.data;
    if (body.startDate > body.endDate) return formatResponse(false, null, "The trip cannot end before it starts", 400);
    if (!body.clientId && !body.contactName) return formatResponse(false, null, "Choose a customer or enter their name", 400);
    const paid = amountPaid || 0;
    if (paid > 0 && !hasAnyPermission(context.authContext!, TAKE_PAYMENT)) return formatResponse(false, null, "Recording a payment needs the finance or sales permission", 403);
    if (paid > body.totalPrice) return formatResponse(false, null, "The payment is more than the price", 400);
    await memberName(companyId, body.assignedToId || null);

    const [client, company, pkg] = await Promise.all([
      body.clientId ? prisma.client.findFirst({ where: { id: body.clientId, companyId }, select: { user: { select: { name: true, email: true, phone: true } } } }) : null,
      prisma.company.findUnique({ where: { id: companyId }, select: { currency: true } }),
      body.tourPackageId ? prisma.tourPackage.findFirst({ where: { id: body.tourPackageId, companyId }, select: { currency: true, price: true, supplierCost: true, destinationIds: true } }) : null,
    ]);
    const adultsCount = body.adultsCount ?? 1;
    const childrenCount = body.childrenCount ?? 0;
    const actor = actorOf(context);
    let booking = await createTravelBooking({
      companyId, source: "STAFF", actor,
      title: body.title, description: body.description, bookingType: body.bookingType, tourPackageId: body.tourPackageId, departureId: body.departureId,
      destinationId: body.destinationId || pkg?.destinationIds[0], clientId: body.clientId, assignedToId: body.assignedToId,
      startDate: body.startDate, endDate: body.endDate, adultsCount, childrenCount, travelers: body.travelers?.filter((t) => t.fullName),
      contactName: body.contactName || client?.user?.name, contactEmail: body.contactEmail || client?.user?.email, contactPhone: body.contactPhone || client?.user?.phone,
      specialRequests: body.specialRequests, notes: body.notes, currency: body.currency || pkg?.currency || company?.currency || "KES",
      unitPrice: pkg?.price, totalPrice: body.totalPrice, supplierCost: (pkg?.supplierCost || 0) * (adultsCount + childrenCount), status: status || "PENDING",
    });
    if (paid > 0) booking = await recordStaffPayment({ companyId, bookingId: booking.id, amount: paid, method: paymentMethod || "CASH", reference: paymentReference, actor });
    const saved = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id }, include: BOOKING_FOR_STAFF });
    return formatResponse(true, (await bookingViews([saved]))[0], "Booking created", 201);
  } catch (error) {
    return answerError(error, "[TRAVEL_BOOKINGS_POST]");
  }
}

export const GET = withApiHandler(handleGET, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: TRAVEL_VIEW });
export const POST = withApiHandler(handlePOST, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["services.manage"], companyRecords: LINKS });
