import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { eachDayOfInterval, format } from "date-fns";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (_request: Request, context) => {
    const companyId = context.companyId;
    if (!companyId) return formatResponse(false, null, "Authorized company ID is required", 400);

    try {
      const cacheKey = buildTenantCacheKey(companyId, "conflicts", {});

      try {
        const cached = await cacheGet(cacheKey);
        if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
      } catch (e) { }

      const [departments, leave] = await Promise.all([
        prisma.staffProfile.groupBy({
          by: ["department"],
          where: { companyId },
          _count: { id: true },
        }),
        prisma.leaveRequest.findMany({
          where: { companyId, status: { in: ["APPROVED", "PENDING"] } },
          include: { user: { include: { staffProfile: { select: { department: true } } } } },
          take: 300,
        }),
      ]);

      const conflicts: Record<string, string[]> = {};

      leave.forEach((req) => {
        const days = eachDayOfInterval({ start: req.startDate, end: req.endDate });
        const dept = req.user?.staffProfile?.department || "Unknown";
        const deptTotal = departments.find((d) => d.department === dept)?._count.id || 1;

        days.forEach((day) => {
          const dateKey = format(day, "yyyy-MM-dd");
          const dailyDeptAbsence = leave.filter(
            (l) =>
              l.user?.staffProfile?.department === dept &&
              day >= l.startDate &&
              day <= l.endDate,
          ).length;

          if (dailyDeptAbsence / deptTotal > 0.15) {
            if (!conflicts[dateKey]) conflicts[dateKey] = [];
            if (!conflicts[dateKey].includes(dept)) conflicts[dateKey].push(dept);
          }
        });
      });

      try {
        await cacheSet(cacheKey, conflicts, 60);
      } catch (e) { }

      return formatResponse(true, conflicts, "Conflicts analyzed", 200);
    } catch (error) {
      return formatResponse(false, null, "Conflict analysis failed", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["staff.view", "staff.edit"] },
);
