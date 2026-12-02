import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { EmailUsageEngine } from "@/lib/email/usage/emailUsageEngine";

const adjustSchema = z.object({
  companyId: z.string().min(1),
  action: z.enum([
    "GRANT_CREDITS",
    "DEDUCT_CREDITS",
    "SET_FREE_ALLOWANCE",
    "SUSPEND",
    "RESTORE",
  ]),
  amount: z.number().int().min(0).max(10000000).optional(),
  reason: z.string().min(3, "An audit reason (min 3 chars) is required").max(500),
  expiryMode: z.enum(["END_OF_MONTH", "FIXED_DAYS", "NEVER"]).optional(),
  expiryDays: z.number().int().min(1).max(3650).nullable().optional(),
});

export const GET = withApiHandler(
  async (req: NextRequest) => {
    const companyId = req.nextUrl.searchParams.get("companyId");
    if (!companyId) {
      return formatResponse(false, null, "companyId query param is required", 400);
    }

    const [summary, creditTransactions, usageTransactions] = await Promise.all([
      EmailUsageEngine.getStoreUsageSummary(companyId),
      prisma.emailCreditTransaction.findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.emailUsageTransaction.findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    ]);

    return formatResponse(
      true,
      { summary, creditTransactions, usageTransactions },
      "Store email account inspection retrieved"
    );
  },
  {
    requireAuth: true,
    requireTenant: false,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN"],
  }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const parsed = await parseJsonBody(req, adjustSchema);
    if (!parsed.success) return parsed.response;

    try {
      const result = await EmailUsageEngine.adminAdjustAccount({
        ...parsed.data,
        adminUserId: context.user!.id,
      });

      return formatResponse(
        true,
        result,
        `Administrative action ${parsed.data.action} applied and audited`
      );
    } catch (err: any) {
      return formatResponse(false, null, err.message || "Adjustment failed", 400);
    }
  },
  {
    requireAuth: true,
    requireTenant: false,
    requireRateLimit: true,
    allowedRoles: ["SUPER_ADMIN"],
  }
);
