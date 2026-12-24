import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { cancelBookingAndPromoteWaitlist, changeSession, createSession } from "@/server/services/fitnessService";
import { findGym, listBranches, listTrainers } from "@/lib/fitness/publicFitness";
import { startFitnessPayment } from "@/lib/fitness/payments";
import { FITNESS_BOOKING } from "@/lib/fitness/rules";
import { failed, limited, refuse, returnUrl, signedIn } from "@/lib/fitness/siteRequest";

const ID = z.string().regex(/^[0-9a-f]{24}$/i);
const requestSchema = z.object({
  educatorId: ID.optional().nullable(),
  locationId: ID.optional().nullable(),
  startTime: z.string().min(1, "Choose a day and time"),
  minutes: z.coerce.number().int().min(15).max(240).default(60),
  notes: z.string().max(1000).optional().nullable(),
});
const changeSchema = z.object({
  bookingId: ID,
  action: z.enum(["MOVE", "CANCEL", "PAY"]),
  startTime: z.string().optional(),
  reason: z.string().max(300).optional(),
  method: z.enum(["MPESA", "PAYSTACK"]).optional(),
  phone: z.string().max(30).optional().nullable(),
});
type Params = { params: Promise<{ slug: string }> };

export async function GET(request: Request, { params }: Params) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const gym = await findGym((await params).slug);
    if (!gym) return refuse("Gym not found", 404);
    const [trainers, locations] = await Promise.all([listTrainers(gym.id, 200), listBranches(gym.id)]);
    return NextResponse.json({ success: true, data: { trainers, locations } });
  } catch (error) {
    return failed(error, "[GYM_TRAINERS]");
  }
}

/** Asks for a personal session. The gym confirms it, and sets its price. */
export async function POST(request: Request, { params }: Params) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const parsed = requestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse(parsed.error.errors[0]?.message || "Check the form and try again");
    const gym = await findGym((await params).slug);
    if (!gym) return refuse("Gym not found", 404);
    const me = await signedIn(gym.id, "Please sign in to book a session");
    const { educatorId, locationId, startTime, minutes, notes } = parsed.data;
    const trainer = educatorId ? await prisma.educator.findFirst({ where: { id: educatorId, companyId: gym.id, status: "ACTIVE" }, select: { user: { select: { name: true } } } }) : null;
    if (educatorId && !trainer) return refuse("This trainer is not taking bookings", 404);
    const start = new Date(startTime);
    if (Number.isNaN(start.getTime())) return refuse("Choose a day and time");
    const booking = await createSession(gym.id, {
      consumerId: me.consumerId, educatorId, locationId, notes, startTime: start, endTime: new Date(start.getTime() + minutes * 60_000), title: trainer?.user?.name ? `Personal training with ${trainer.user.name}` : "Personal training", actor: me.actor,
    });
    return NextResponse.json({ success: true, data: { id: booking.id, title: booking.title, startTime: booking.startTime, status: booking.status }, message: "Your request is with the gym. We will confirm it shortly." }, { status: 201 });
  } catch (error) {
    return failed(error, "[GYM_SESSION_REQUEST]");
  }
}

/** The member's own booking: move, cancel or pay for it. */
export async function PATCH(request: Request, { params }: Params) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const parsed = changeSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse(parsed.error.errors[0]?.message || "Check the form and try again");
    const gym = await findGym((await params).slug);
    if (!gym) return refuse("Gym not found", 404);
    const me = await signedIn(gym.id);
    const { bookingId, action, startTime, reason, method, phone } = parsed.data;
    const scope = { ...FITNESS_BOOKING, consumerId: me.consumerId };
    const found = await prisma.booking.findFirst({ where: { id: bookingId, companyId: gym.id, ...scope }, select: { startTime: true, endTime: true } });
    if (!found) return refuse("Booking not found", 404);
    if (action === "CANCEL") {
      await cancelBookingAndPromoteWaitlist(gym.id, bookingId, { actor: me.actor, reason, byCustomer: true, scope });
      return NextResponse.json({ success: true, message: "Your booking is cancelled." });
    }
    if (action === "PAY") {
      if (!method) return refuse("Choose how to pay");
      const payment = await startFitnessPayment({ companyId: gym.id, kind: "booking", id: bookingId, method, phone, returnUrl: returnUrl(request, gym, "/fitness/profile?paid=1") });
      return NextResponse.json({ success: true, data: { payment }, message: payment.message || "Continue to the payment page." });
    }
    const start = new Date(startTime || "");
    if (Number.isNaN(start.getTime())) return refuse("Choose a new day and time");
    const length = found.startTime && found.endTime ? found.endTime.getTime() - found.startTime.getTime() : 3_600_000;
    await changeSession(gym.id, bookingId, { startTime: start, endTime: new Date(start.getTime() + length) }, { actor: me.actor, byCustomer: true, scope });
    return NextResponse.json({ success: true, message: "Your request to move is with the gym. We will confirm it shortly." });
  } catch (error) {
    return failed(error, "[GYM_BOOKING_CHANGE]");
  }
}

/** Kept for apps that cancel this way. */
export async function DELETE(request: Request, context: Params) {
  const bookingId = new URL(request.url).searchParams.get("bookingId");
  return PATCH(new Request(request.url, { method: "PATCH", headers: request.headers, body: JSON.stringify({ bookingId, action: "CANCEL" }) }), context);
}
