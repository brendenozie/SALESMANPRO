import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

async function getRoster(request: Request, context: { companyId?: string }) {
  const { searchParams } = new URL(request.url);
  const companyId = context.companyId;
  const department = searchParams.get("department");

  if (!companyId || !department) {
    return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
  }

  try {

    const cacheKey = buildTenantCacheKey(companyId, "roster", { department });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

    const roster = await prisma.staffProfile.findMany({
      where: {
        companyId,
        department: department,
      },
      select: {
        id: true, userId: true, jobTitle: true, department: true, employmentStatus: true, startDate: true,
        user: {
          select: {
            name: true,
            email: true,
            image: true,
          }
        }
      },
      orderBy: { jobTitle: 'asc' },
      take: 200,
    });

    try {
      if (roster) {
        await cacheSet(cacheKey, { data: roster }, 60);
      }
    } catch (e) { }

    return NextResponse.json({ data: roster });
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch roster" }, { status: 500 });
  }
}
export const GET = withApiHandler(getRoster, { requireAuth: true, requireTenant: true, requiredPermissions: ["staff.view", "staff.edit"] });
