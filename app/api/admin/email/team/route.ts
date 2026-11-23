import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const members = await prisma.user.findMany({
        where: {
          companyId,
          isActive: true,
          role: { in: ["ADMIN", "STAFF", "AGENT", "STAFF_MEMBER", "MODERATOR"] },
        },
        select: { id: true, name: true, email: true, role: true },
        take: 100,
      });
      return formatResponse(true, { members }, "Team members fetched", 200);
    } catch (err: any) {
      console.error("[EmailTeam API] GET error:", err);
      return formatResponse(false, null, "Failed to fetch team members", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, allowedRoles: ["ADMIN", "SUPER_ADMIN", "STAFF", "AGENT"] }
);
