import prisma from "@/server/db/prismadb";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { clampLimit } from "@/lib/api/pagination";
async function getTargets(req: Request, context: { companyId?: string }) {
  const { searchParams } = new URL(req.url);

  // 1. Parsing & Validation
  const limit = clampLimit(searchParams.get("limit"), 10, 100);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const companyId = context.companyId;
  const search = searchParams.get("search") || "";
  const status = searchParams.get("status") || "PENDING";
  const skip = (page - 1) * limit;

  if (!companyId) return formatResponse(false, null, "companyId required", 400);

  try {
    const targets = await prisma.target.findMany({
      where: {
        companyId: companyId,
      },
      take: limit,
      skip,
      include: {
        salesAgent: {
          include: { user: { select: { name: true } } },
        },
        product: { select: { name: true } },
      },
      orderBy: { endDate: "asc" },
    });

    const now = new Date();

    const formattedTargets = targets.map((t) => {
      // Logic to determine display status for UI
      let displayStatus: "Achieved" | "Pending" | "Failed" = "Pending";

      if (t.achievedValue >= t.targetValue) {
        displayStatus = "Achieved";
      } else if (new Date(t.endDate) < now) {
        displayStatus = "Failed";
      }

      return {
        id: t.id,
        salesAgent: {
          name:
            t.salesAgent.user?.name ||
            t.salesAgent.phoneNumber ||
            "Unknown Agent",
        },
        product: { name: t.product.name },
        targetValue: t.targetValue,
        achievedValue: t.achievedValue,
        status: displayStatus,
        startDate: t.startDate.toISOString(),
        endDate: t.endDate.toISOString(),
        targetType: t.targetType, // COST or QUANTITY
      };
    });

    return formatResponse(true, formattedTargets, "Targets fetched");
  } catch (error) {
    console.error("Target Fetch Error:", error);
    return formatResponse(false, null, "Failed to fetch targets", 500);
  }
}

export const GET = withApiHandler(getTargets, { requireAuth: true, requireTenant: true, requiredPermissions: ["staff.view", "reports.sales"] });
