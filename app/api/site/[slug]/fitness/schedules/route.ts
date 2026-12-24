import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { bookClassWithCapacity } from "@/server/services/fitnessService";
import { findGym, listClasses } from "@/lib/fitness/publicFitness";
import { startFitnessPayment } from "@/lib/fitness/payments";
import { FitnessError } from "@/lib/fitness/rules";
import { failed, limited, refuse, returnUrl, signedIn } from "@/lib/fitness/siteRequest";

const bookSchema = z.object({
  classScheduleId: z.string().regex(/^[0-9a-f]{24}$/i, "Choose a class"),
  notes: z.string().max(500).optional(),
  method: z.enum(["MPESA", "PAYSTACK"]).optional(),
  phone: z.string().max(30).optional().nullable(),
});

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const gym = await findGym((await params).slug);
    if (!gym) return refuse("Gym not found", 404);
    return NextResponse.json({ success: true, data: await listClasses(gym.id, gym.currency || "KES") });
  } catch (error) {
    return failed(error, "[GYM_CLASSES]");
  }
}

/** Books a place. When the class must be paid for, the place is held while the payment is made. */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const parsed = bookSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse(parsed.error.errors[0]?.message || "Check the form and try again");
    const gym = await findGym((await params).slug);
    if (!gym) return refuse("Gym not found", 404);
    const me = await signedIn(gym.id, "Please sign in to book");
    const { classScheduleId, notes, method, phone } = parsed.data;
    const result = await bookClassWithCapacity(gym.id, { classScheduleId, consumerId: me.consumerId, notes, actor: me.actor });
    const booking = await prisma.booking.findUniqueOrThrow({ where: { id: result.booking.id }, select: { id: true, title: true, startTime: true, status: true, balanceDue: true, currency: true, holdExpiresAt: true } });
    let payment: Awaited<ReturnType<typeof startFitnessPayment>> | null = null;
    let problem: string | null = null;
    if (result.needsPayment && method) {
      payment = await startFitnessPayment({ companyId: gym.id, kind: "booking", id: booking.id, method, phone, returnUrl: returnUrl(request, gym, "/fitness/profile?paid=1") }).catch((err) => {
        // The place is kept for a while, so they can try again or pay another way.
        if (!(err instanceof FitnessError)) throw err;
        problem = err.message;
        return null;
      });
    }
    const message = result.waitlisted ? "This class is full. You are on the waiting list, and we will tell you when a place comes free."
      : result.needsPayment ? problem || payment?.message || "Your place is held for 30 minutes. Pay to confirm it."
        : "You are booked.";
    return NextResponse.json({ success: true, data: { booking, waitlisted: result.waitlisted, needsPayment: result.needsPayment, payment, paymentProblem: problem }, message }, { status: 201 });
  } catch (error) {
    return failed(error, "[GYM_CLASS_BOOK]");
  }
}
