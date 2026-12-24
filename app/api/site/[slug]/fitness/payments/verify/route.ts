import { NextResponse } from "next/server";
import { z } from "zod";
import { entriesOf } from "@/lib/fitness/rules";
import { findGym } from "@/lib/fitness/publicFitness";
import { checkCardPayment, findByReference } from "@/lib/fitness/payments";
import { failed, limited, refuse, signedIn } from "@/lib/fitness/siteRequest";

const schema = z.object({ reference: z.string().min(4).max(200) });

/** The member asks what became of a payment. A card payment is checked with the gateway; the browser's word is not used. */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse("The payment link is incomplete");
    const gym = await findGym((await params).slug);
    if (!gym) return refuse("Gym not found", 404);
    const me = await signedIn(gym.id);
    const before = await findByReference(parsed.data.reference, gym.id);
    if (!before || before.record.consumerId !== me.consumerId) return refuse("Payment not found", 404);
    await checkCardPayment(gym.id, parsed.data.reference);
    const after = await findByReference(parsed.data.reference, gym.id);
    const entry = after && entriesOf(after.record).find((p) => p.ref === parsed.data.reference);
    const status = entry?.status || "PENDING";
    const message = status === "PAID" ? "We have received your payment." : status === "FAILED" ? `The payment did not go through${entry?.reason ? `: ${entry.reason}` : "."}` : "We are still waiting for the payment to be confirmed.";
    return NextResponse.json({ success: true, data: { status, kind: after?.kind }, message });
  } catch (error) {
    return failed(error, "[GYM_PAYMENT_VERIFY]");
  }
}
