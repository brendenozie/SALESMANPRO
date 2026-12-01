import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

async function handleGetPayroll(_req: Request, context: any) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Authorized company context required", 403);
  }
  const month = new Date().getMonth() + 1;
  const year = new Date().getFullYear();

  try {
    const cacheKey = buildTenantCacheKey(companyId, "payroll", { month, year });

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return NextResponse.json(cached);
    } catch {}

    const staffMembers = await prisma.staffProfile.findMany({
      take: 500,
      where: { companyId },
      include: { user: { select: { name: true } } },
    });

    const payrollRows = staffMembers.map((staff) => {
      const tax = staff.salary * 0.15;
      const net = staff.salary - tax;

      return {
        id: `PAY-${staff.id.substring(18)}-${month}`,
        staff: staff.user?.name || "Staff Member",
        base: staff.salary,
        tax,
        net,
        status: "CALCULATED",
        bankAccount: staff.bankAccount,
        bankCode: staff.bankCode,
      };
    });

    const summary = {
      totalLiability: payrollRows.reduce((acc, curr) => acc + curr.net, 0),
      totalTax: payrollRows.reduce((acc, curr) => acc + curr.tax, 0),
    };

    const payload = { data: payrollRows, summary };
    try {
      await cacheSet(cacheKey, payload, 60);
    } catch {}

    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json({ error: "Calculation failed" }, { status: 500 });
  }
}

export const GET = withApiHandler(handleGetPayroll, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true,
  requiredPermissions: ["payroll.view", "payroll.manage"],
});
