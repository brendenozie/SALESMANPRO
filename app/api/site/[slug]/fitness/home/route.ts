import { NextResponse } from "next/server";
import { findGym, getGymHome } from "@/lib/fitness/publicFitness";
import { onlineMethods } from "@/lib/fitness/payments";
import { failed, limited, refuse } from "@/lib/fitness/siteRequest";

/** Plans, classes, trainers, branches and programmes for the gym's website. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const gym = await findGym((await params).slug);
    if (!gym) return refuse("Gym not found", 404);
    const [home, methods] = await Promise.all([getGymHome(gym), onlineMethods(gym.id)]);
    return NextResponse.json({ success: true, data: { ...home, methods } });
  } catch (error) {
    return failed(error, "[GYM_HOME]");
  }
}
