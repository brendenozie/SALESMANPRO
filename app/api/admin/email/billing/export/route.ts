import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (req: NextRequest, context) => {
    const companyId = context.companyId!;
    const rows = await prisma.emailUsageTransaction.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 2000,
    });

    const header = [
      "Date (UTC)",
      "Recipient",
      "Category",
      "Billing Treatment",
      "Status",
      "Credits Consumed",
      "Provider",
      "Provider Message ID",
      "Template",
      "Error",
    ];

    const escapeCsv = (val: any) => {
      const str = val == null ? "" : String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };

    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          r.createdAt.toISOString(),
          r.recipient,
          r.category,
          r.billingTreatment,
          r.status,
          r.creditsConsumed,
          r.provider || "",
          r.providerMessageId || "",
          r.template || "",
          r.error || "",
        ]
          .map(escapeCsv)
          .join(",")
      ),
    ];

    return new NextResponse(lines.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="email-usage-report-${companyId}.csv"`,
      },
    });
  },
  {
    requireAuth: true,
    requireTenant: true,
    requireRateLimit: true,
    requiredPermissions: ["settings.company", "finance.view"],
  }
);
