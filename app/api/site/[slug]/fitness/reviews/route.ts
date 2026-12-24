import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { findGym } from "@/lib/fitness/publicFitness";
import { notifyFitnessTeam } from "@/lib/fitness/notifications";
import { FITNESS_BOOKING } from "@/lib/fitness/rules";
import { failed, limited, refuse, signedIn } from "@/lib/fitness/siteRequest";

const schema = z.object({ rating: z.number().int().min(1).max(5), body: z.string().trim().min(5, "Write a few words").max(1500), about: z.string().trim().max(120).optional().nullable() });

/** Feedback from someone who has been. The gym approves it before it is shown, on its Testimonials page. */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse(parsed.error.errors[0]?.message || "Check the form and try again");
    const gym = await findGym((await params).slug);
    if (!gym) return refuse("Gym not found", 404);
    const me = await signedIn(gym.id, "Please sign in to leave feedback");
    const mine = { companyId: gym.id, consumerId: me.consumerId };
    const [visits, sessions, before] = await Promise.all([
      prisma.gymCheckIn.count({ where: { ...mine, status: "SUCCESS" } }),
      prisma.booking.count({ where: { ...mine, ...FITNESS_BOOKING, status: { in: ["ATTENDED", "COMPLETED"] } } }),
      prisma.testimonial.count({ where: { companyId: gym.id, authorId: me.userId, status: "PENDING" } }),
    ]);
    if (visits + sessions === 0) return refuse("Feedback opens after your first visit.", 403);
    if (before > 0) return refuse("Your last feedback is still waiting to be read. Thank you.", 409);
    const saved = await prisma.testimonial.create({ data: { companyId: gym.id, authorId: me.userId, authorName: me.actor.name, authorTitle: parsed.data.about || "Member", quote: parsed.data.body, rating: parsed.data.rating, status: "PENDING" } });
    void notifyFitnessTeam({ companyId: gym.id, page: "fitness-testimonials", id: saved.id, eventType: "CUSTOMER_MESSAGE", severity: saved.rating && saved.rating <= 2 ? "WARNING" : "INFO", title: `${saved.rating} out of 5 from ${me.actor.name}`, message: saved.quote, key: `fitness-review-${saved.id}` });
    return NextResponse.json({ success: true, message: "Thank you. The gym has your feedback." }, { status: 201 });
  } catch (error) {
    return failed(error, "[GYM_REVIEW]");
  }
}
