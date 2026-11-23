import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { requireStoreQualityAdmin } from "@/lib/store-quality/auth";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ companyId: string }> }
) {
  const auth = await requireStoreQualityAdmin();
  if (!auth.authorized) return auth.response;

  const { companyId } = await context.params;
  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") || "json";

  const [company, latestAudit, issues] = await Promise.all([
    prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, name: true, slug: true, category: true, variant: true, domain: true, currency: true },
    }),
    prisma.storeQualityAudit.findFirst({
      where: { companyId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.storeQualityIssue.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  if (!company) {
    return NextResponse.json({ success: false, message: "Store not found" }, { status: 404 });
  }

  if (format === "csv") {
    const features = (latestAudit?.featureResults as any[]) || [];
    const header = "Feature,Category,Status,Score,Severity,Route,Evidence\n";
    const rows = features
      .map((f) =>
        [f.featureName, f.category, f.status, f.score ?? "N/A", f.severity ?? "", f.route ?? "", f.evidence ?? ""]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\n");

    return new NextResponse(header + rows, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="store-quality-${company.slug}.csv"`,
      },
    });
  }

  return new NextResponse(
    JSON.stringify({ exportedAt: new Date().toISOString(), store: company, latestAudit, issues }, null, 2),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="store-quality-${company.slug}.json"`,
      },
    }
  );
}
