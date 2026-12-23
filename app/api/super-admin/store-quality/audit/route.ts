import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { requireStoreQualityAdmin } from "@/lib/store-quality/auth";
import { runStoreQualityAudit } from "@/lib/store-quality/audit-engine";
import { PRIORITY_AUDIT_SLUGS } from "@/lib/store-quality/types";
import { isUnset } from "@/lib/isUnset";

export async function POST(request: NextRequest) {
  const auth = await requireStoreQualityAdmin();
  if (!auth.authorized) return auth.response;

  try {
    const body = await request.json().catch(() => ({}));
    const { companyId, companyIds, priorityOnly, scope } = body as {
      companyId?: string;
      companyIds?: string[];
      priorityOnly?: boolean;
      scope?: string;
    };

    let targets: string[] = [];
    if (companyId) {
      targets = [companyId];
    } else if (Array.isArray(companyIds) && companyIds.length > 0) {
      targets = companyIds.slice(0, 30);
    } else if (priorityOnly) {
      const companies = await prisma.company.findMany({
        where: { slug: { in: [...PRIORITY_AUDIT_SLUGS] }, AND: isUnset("deletedAt") },
        select: { id: true },
      });
      targets = companies.map((c) => c.id);
    } else {
      return NextResponse.json(
        { success: false, message: "Provide companyId, companyIds, or priorityOnly: true" },
        { status: 400 }
      );
    }

    const results: Array<{ companyId: string; slug?: string; overallScore?: number; error?: string }> = [];
    for (const target of targets) {
      try {
        const res = await runStoreQualityAudit(target, {
          auditedByUserId: auth.admin.id,
          auditedByName: auth.admin.name,
          scope: scope || "FULL",
          persist: true,
        });
        results.push({ companyId: res.companyId, slug: res.slug, overallScore: res.overallScore });
      } catch (e: any) {
        results.push({ companyId: target, error: e?.message || "Audit failed" });
      }
    }

    return NextResponse.json({
      success: true,
      auditedCount: results.filter((r) => !r.error).length,
      failedCount: results.filter((r) => Boolean(r.error)).length,
      results,
    });
  } catch (err: any) {
    console.error("[POST /api/super-admin/store-quality/audit]", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Audit execution failed" },
      { status: 500 }
    );
  }
}
