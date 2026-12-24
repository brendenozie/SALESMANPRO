import { NextResponse } from "next/server";
import { z } from "zod";
import { findGym, listPlans } from "@/lib/fitness/publicFitness";
import { onlineMethods, openMembership, startFitnessPayment } from "@/lib/fitness/payments";
import { failed, limited, refuse, returnUrl, signedIn } from "@/lib/fitness/siteRequest";

const schema = z.object({
  planId: z.string().regex(/^[0-9a-f]{24}$/i, "Choose a membership plan"),
  method: z.enum(["MPESA", "PAYSTACK"]).optional(),
  phone: z.string().max(30).optional().nullable(),
  autoRenew: z.boolean().optional(),
  acceptTerms: z.boolean().optional(),
});

/** Plans on sale, and the ways this gym takes money online. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const gym = await findGym((await params).slug);
    if (!gym) return refuse("Gym not found", 404);
    const [plans, methods] = await Promise.all([listPlans(gym.id, gym.currency || "KES"), onlineMethods(gym.id)]);
    return NextResponse.json({ success: true, data: plans, methods });
  } catch (error) {
    return failed(error, "[GYM_PLANS]");
  }
}

/**
 * Join, or renew when already a member. The price comes from the plan. The membership starts when the gateway
 * confirms, never because this request says so.
 */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse(parsed.error.errors[0]?.message || "Check the form and try again");
    const gym = await findGym((await params).slug);
    if (!gym) return refuse("Gym not found", 404);
    const me = await signedIn(gym.id, "Please sign in to join");
    const { planId, method, phone, autoRenew, acceptTerms } = parsed.data;
    if (acceptTerms === false) return refuse("Please accept the membership terms");
    const opened = await openMembership({ companyId: gym.id, consumerId: me.consumerId, planId, autoRenew, actor: me.actor });
    if (opened.activated) return NextResponse.json({ success: true, data: { membershipId: opened.id, activated: true }, message: "Your membership is active." }, { status: 201 });
    if (!method) return refuse("Choose how to pay");
    const payment = await startFitnessPayment({ companyId: gym.id, kind: "membership", id: opened.id, purpose: opened.purpose, method, phone, returnUrl: returnUrl(request, gym, "/fitness/profile?paid=1") });
    return NextResponse.json({ success: true, data: { membershipId: opened.id, activated: false, renewal: opened.purpose === "RENEWAL", payment }, message: payment.message || "Continue to the payment page." }, { status: 201 });
  } catch (error) {
    return failed(error, "[GYM_JOIN]");
  }
}
