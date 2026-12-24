import { z } from "zod";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import prisma from "@/server/db/prismadb";
import { bookClassWithCapacity, createSession } from "@/server/services/fitnessService";
import { bookingScope, FITNESS_DESK, FITNESS_MONEY_VIEW, fitnessAbilities } from "@/lib/fitness/access";
import { actorOf, answer } from "@/lib/fitness/http";
import { findMember } from "@/lib/fitness/members";
import { BOOKING_INCLUDE, presentBooking } from "@/lib/fitness/presentBooking";
import { FITNESS_BOOKING, FitnessError } from "@/lib/fitness/rules";

const schema = z.object({
  title: z.string().trim().max(120).optional(),
  description: z.string().max(2000).optional().nullable(),
  bookingType: z.enum(["CLASS", "PERSONAL_TRAINING"]).optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  status: z.enum(["PENDING", "CONFIRMED"]).optional(),
  clientId: z.string().optional().nullable(),
  consumerId: z.string().optional().nullable(),
  educatorId: z.string().optional().nullable(),
  locationId: z.string().optional().nullable(),
  classScheduleId: z.string().optional().nullable(),
  price: z.coerce.number().min(0).optional(),
  notes: z.string().max(1000).optional().nullable(),
});

export const GET = withApiHandler(
  async (request, context) => {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const consumerId = searchParams.get("consumerId");
    const bookings = await prisma.booking.findMany({
      take: 500,
      where: { companyId: context.companyId!, ...FITNESS_BOOKING, ...bookingScope(context.authContext), ...(status ? { status: status as any } : {}), ...(consumerId ? { consumerId } : {}) },
      include: BOOKING_INCLUDE,
      orderBy: { startTime: "desc" },
    });
    return formatResponse(true, bookings.map(presentBooking), "Bookings retrieved successfully", 200, { abilities: fitnessAbilities(context.authContext) } as any);
  },
  { requireAuth: true, requireTenant: true, requiredPermissions: FITNESS_MONEY_VIEW }
);

/** Booked by the gym: a place in a class, or a personal session. */
export const POST = withApiHandler(
  (request, context) =>
    answer(async () => {
      const companyId = context.companyId!;
      const parsed = await parseJsonBody(request, schema);
      if (!parsed.success) return parsed.response;
      const body = parsed.data;
      const actor = actorOf(context);
      const memberId = body.consumerId || body.clientId;
      if (!memberId) throw new FitnessError("Choose a member.");

      if (body.classScheduleId) {
        const res = await bookClassWithCapacity(companyId, { classScheduleId: body.classScheduleId, consumerId: memberId, notes: body.notes || undefined, byStaff: true, actor });
        const booking = presentBooking(await prisma.booking.findUniqueOrThrow({ where: { id: res.booking.id }, include: BOOKING_INCLUDE }));
        return formatResponse(true, { ...booking, booking, waitlisted: res.waitlisted, waitlistPosition: res.waitlistPosition }, res.waitlisted ? "Class is full; added to waitlist." : "Class spot reserved.", 201);
      }

      if (!body.title || !body.startTime || !body.endTime) throw new FitnessError("Title, start time and end time are required.");
      // Older members can still be known by their client record.
      const member = await findMember(companyId, memberId);
      const client = await prisma.client.findFirst({ where: member ? { userId: member.userId, companyId } : { id: memberId, companyId }, select: { id: true, userId: true } }).catch(() => null);
      const consumer = member || (client ? await prisma.consumer.findFirst({ where: { userId: client.userId, companyId }, select: { id: true } }) : null);
      if (!consumer && !client) throw new FitnessError("Member not found for this company.", 404);
      const created = await createSession(companyId, {
        consumerId: consumer?.id, clientId: client?.id, educatorId: body.educatorId, locationId: body.locationId, title: body.title, description: body.description, notes: body.notes, startTime: body.startTime, endTime: body.endTime,
        bookingType: body.bookingType, price: body.price, status: body.status, byStaff: true, actor,
      });
      return formatResponse(true, presentBooking(await prisma.booking.findUniqueOrThrow({ where: { id: created.id }, include: BOOKING_INCLUDE })), "Booking created successfully", 201);
    }, "[FITNESS_BOOKING_CREATE]"),
  { requireAuth: true, requireTenant: true, requiredPermissions: FITNESS_DESK }
);
