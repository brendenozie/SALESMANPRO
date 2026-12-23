import { NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (_request, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return NextResponse.json({ error: "Company ID required" }, { status: 400 });
    }

    try {
      const staff = await prisma.staffProfile.findMany({
        where: { companyId },
        include: {
          user: { select: { name: true } },
        },
        take: 500,
      });

      let csvContent =
        "Beneficiary Name,Account Number,Bank Code,Amount,Currency,Payment Reference\n";

      staff.forEach((member) => {
        const name = member.user.name;
        const account = member.bankAccount || "0000000000";
        const bCode = member.bankCode || "N/A";
        const base = member.salary || 0;
        const netAmount = (base * 0.85).toFixed(2);
        const reference = `PAYROLL_JAN26_${member.id.substring(0, 5).toUpperCase()}`;

        csvContent += `"${name}","${account}","${bCode}",${netAmount},"USD","${reference}"\n`;
      });

      return new NextResponse(csvContent, {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": `attachment; filename=Payroll_Export_Jan_2026.csv`,
        },
      });
    } catch (error) {
      console.error("[PAYROLL_EXPORT_ERROR]", error);
      return NextResponse.json({ error: "Export failed" }, { status: 500 });
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["payroll.manage"] }
);
