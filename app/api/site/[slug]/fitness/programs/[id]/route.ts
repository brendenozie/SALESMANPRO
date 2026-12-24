import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { verifyEntitlement } from "@/server/services/fitnessService";
import { findGym, getProgramLessons } from "@/lib/fitness/publicFitness";
import { failed, limited, refuse } from "@/lib/fitness/siteRequest";

/** The lessons of a programme, for members and buyers. Everyone else gets the free previews. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const { slug, id } = await params;
    const gym = await findGym(slug);
    if (!gym || !/^[0-9a-f]{24}$/i.test(id)) return refuse("Programme not found", 404);
    const user = (await getServerSession(authOptions).catch(() => null))?.user as { id?: string } | undefined;
    const consumer = user?.id ? await prisma.consumer.findUnique({ where: { userId: user.id }, select: { id: true } }) : null;
    let { hasAccess } = await verifyEntitlement(gym.id, consumer?.id || "", { targetType: "COURSE", targetId: id });
    // Bought before this gym had a customer record for them.
    if (!hasAccess && user?.id) hasAccess = (await prisma.courseEnrollment.count({ where: { companyId: gym.id, courseId: id, userId: user.id, status: { in: ["ENROLLED", "COMPLETED"] } } })) > 0;
    const lessons = await getProgramLessons(gym.id, id, hasAccess);
    if (!lessons) return refuse("Programme not found", 404);
    return NextResponse.json({ success: true, data: { hasAccess, lessons } });
  } catch (error) {
    return failed(error, "[GYM_PROGRAMME]");
  }
}
