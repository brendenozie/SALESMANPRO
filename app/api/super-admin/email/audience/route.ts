import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { ROLES } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isUnset } from "@/lib/isUnset";

    export const GET = withApiHandler(
      async (req) => {
        try {
          const { searchParams } = new URL(req.url);
          const targetAudience = searchParams.get("targetAudience") || "ALL";
          const targetRole = searchParams.get("targetRole") as ROLES | null;
          const verifiedOnly = searchParams.get("verifiedOnly") === "true";

          const baseWhere: any = {
            email: { not: "" },
            AND: isUnset("deletedAt"),
            status: { not: "SUSPENDED" },
          };

          if (verifiedOnly) {
            baseWhere.emailVerified = true;
          }

          const audienceWhere: any = { ...baseWhere };

          if (targetAudience === "STORE_ADMINS") {
            audienceWhere.OR = [{ role: "ADMIN" }, { companyId: { not: null } }];
          } else if (targetAudience === "ROLE" && targetRole) {
            audienceWhere.role = targetRole;
          }

          const [matchingCount, sampleUsers, roleGroups] = await Promise.all([
            prisma.user.count({ where: audienceWhere }),
            prisma.user.findMany({
              where: audienceWhere,
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
                emailVerified: true,
              },
              take: 6,
              orderBy: { createdAt: "desc" },
            }),
            prisma.user.groupBy({
              by: ["role"],
              where: {
                email: { not: "" },
                AND: isUnset("deletedAt"),
                status: { not: "SUSPENDED" },
              },
              _count: { id: true },
            }),
          ]);

                const roleBreakdown: Record<string, number> = {};
          for (const group of roleGroups) {
            if (group.role) {
              roleBreakdown[group.role] = group._count.id;
            }
          }

          return formatResponse(
            true,
            {
              matchingCount,
              sampleUsers,
              roleBreakdown,
              availableRoles: Object.keys(roleBreakdown).sort(),
            },
      "Audience count resolved successfully",
        200
      );
    } catch (err) {
      console.error("[SuperAdmin Email Audience] GET error:", err);
      return formatResponse(false, null, "Failed to calculate audience count", 500);
    }
  },
{ requireAuth: true, requireTenant: false, requireRateLimit: true, allowedRoles: ["SUPER_ADMIN"] }
);
