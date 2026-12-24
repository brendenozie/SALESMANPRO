import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { updateMembershipStatus } from "@/server/services/fitnessService";
import { findGym } from "@/lib/fitness/publicFitness";
import { failed, limited, refuse, signedIn } from "@/lib/fitness/siteRequest";

const schema = z.object({ membershipId: z.string().regex(/^[0-9a-f]{24}$/i), autoRenew: z.boolean() });

/** The one thing a member changes alone: whether to be asked to renew. Pausing and cancelling go through the gym. */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse("Choose a membership");
    const gym = await findGym((await params).slug);
    if (!gym) return refuse("Gym not found", 404);
    const me = await signedIn(gym.id);
    const { membershipId, autoRenew } = parsed.data;
    const mine = await prisma.fitnessMembership.findFirst({ where: { id: membershipId, companyId: gym.id, consumerId: me.consumerId, status: { in: ["ACTIVE", "SUSPENDED"] } }, select: { id: true } });
    if (!mine) return refuse("Membership not found", 404);
    await updateMembershipStatus(gym.id, membershipId, { autoRenew, actor: me.actor });
    return NextResponse.json({ success: true, message: autoRenew ? "We will send an M-Pesa request to your phone when it ends." : "We will not send renewal requests." });
  } catch (error) {
    return failed(error, "[GYM_AUTO_RENEW]");
  }
}
