import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

export const GET = withApiHandler(
  async (_req, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Authorized companyId required", 403);
    }

    try {
      const tasks = await prisma.task.findMany({
        where: { companyId },
        take: 100,
        orderBy: { dueTime: "asc" },
      });

      return formatResponse(true, tasks);
    } catch (error: any) {
      console.error("Error fetching tasks:", error);
      return formatResponse(false, null, "Failed to fetch tasks", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view", "orders.view", "services.view", "staff.view"] }
);
