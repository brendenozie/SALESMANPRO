import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { requireStoreQualityAdmin } from "@/lib/store-quality/auth";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";
import { PRIORITY_AUDIT_SLUGS } from "@/lib/store-quality/types";
import { isUnset } from "@/lib/isUnset";

export async function GET(request: NextRequest) {
  const auth = await requireStoreQualityAdmin();
  if (!auth.authorized) return auth.response;

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const pageSize = Math.min(100, Math.max(5, parseInt(searchParams.get("pageSize") || "25", 10)));
  const search = (searchParams.get("search") || "").trim();
  const vertical = (searchParams.get("vertical") || "all").trim();
  const auditFilter = (searchParams.get("auditStatus") || "all").trim(); // all | audited | unaudited
  const scoreFilter = (searchParams.get("scoreBand") || "all").trim(); // all | EXCELLENT | GOOD | NEEDS_IMPROVEMENT | WEAK | CRITICAL | NON_FUNCTIONAL
  const issueFilter = (searchParams.get("issueFilter") || "all").trim(); // all | with_critical | with_open
  const priorityOnly = searchParams.get("priorityOnly") === "true";
  const sortBy = searchParams.get("sortBy") || "updatedAt";
  const sortOrder = searchParams.get("sortOrder") === "asc" ? "asc" : "desc";

  try {
    const where: any = { AND: isUnset("deletedAt") };
    if (priorityOnly) {
      where.slug = { in: [...PRIORITY_AUDIT_SLUGS] };
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { slug: { contains: search, mode: "insensitive" } },
        { contactEmail: { contains: search, mode: "insensitive" } },
        { category: { contains: search, mode: "insensitive" } },
      ];
    }

    const [allCompanies, latestAudits, openIssueCounts] = await Promise.all([
      prisma.company.findMany({
        where,
        orderBy:
          sortBy === "name"
            ? { name: sortOrder }
            : sortBy === "createdAt"
            ? { createdAt: sortOrder }
            : { updatedAt: sortOrder },
        select: {
          id: true,
          name: true,
          slug: true,
          category: true,
          variant: true,
          logoUrl: true,
          domain: true,
          hasWebsite: true,
          showOnGhuba: true,
          currency: true,
          createdAt: true,
          updatedAt: true,
          user: { select: { id: true, name: true, email: true } },
          _count: {
            select: {
              Product: true,
              marketplaceListings: true,
              Payment: true,
              serviceBookings: true,
            },
          },
        },
      }),
      prisma.storeQualityAudit.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          companyId: true,
          verticalKey: true,
          overallScore: true,
          scoreBand: true,
          functionalCompletion: true,
          verificationCoverage: true,
          criticalCount: true,
          highCount: true,
          scoreDelta: true,
          createdAt: true,
        },
      }),
      prisma.storeQualityIssue.groupBy({
        by: ["companyId", "severity"],
        where: { status: { in: ["OPEN", "INVESTIGATING", "PLANNED", "IN_PROGRESS"] } },
        _count: { id: true },
      }),
    ]);

    const latestAuditByCompany = new Map<string, (typeof latestAudits)[number]>();
    for (const a of latestAudits) {
      if (!latestAuditByCompany.has(a.companyId)) {
        latestAuditByCompany.set(a.companyId, a);
      }
    }

    const issuesByCompany = new Map<string, { open: number; critical: number }>();
    for (const row of openIssueCounts) {
      const curr = issuesByCompany.get(row.companyId) || { open: 0, critical: 0 };
      curr.open += row._count.id;
      if (row.severity === "CRITICAL") curr.critical += row._count.id;
      issuesByCompany.set(row.companyId, curr);
    }

    const enriched = allCompanies.map((c) => {
      const taxonomy = resolveVerticalTaxonomy(c, c.slug);
      const latestAudit = latestAuditByCompany.get(c.id) || null;
      const issueStats = issuesByCompany.get(c.id) || { open: 0, critical: 0 };
      return {
        id: c.id,
        name: c.name,
        slug: c.slug,
        logoUrl: c.logoUrl,
        category: c.category,
        variant: c.variant,
        verticalKey: taxonomy.verticalKey,
        domain: c.domain || `${c.slug}.salesmanpro.site`,
        hasWebsite: Boolean(c.hasWebsite),
        showOnGhuba: Boolean(c.showOnGhuba),
        currency: c.currency,
        ownerName: c.user?.name || c.user?.email || "Unassigned",
        ownerEmail: c.user?.email || null,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        counts: c._count,
        isPriority: (PRIORITY_AUDIT_SLUGS as readonly string[]).includes(c.slug),
        audit: latestAudit
          ? {
              id: latestAudit.id,
              overallScore: latestAudit.overallScore,
              scoreBand: latestAudit.scoreBand,
              functionalCompletion: latestAudit.functionalCompletion,
              verificationCoverage: latestAudit.verificationCoverage,
              criticalCount: latestAudit.criticalCount,
              scoreDelta: latestAudit.scoreDelta,
              lastAuditDate: latestAudit.createdAt,
            }
          : null,
        openIssuesCount: issueStats.open,
        openCriticalIssuesCount: issueStats.critical,
      };
    });

    // Summary metrics over the matched base set (before client-like filters except priorityOnly/search)
    const auditedStores = enriched.filter((s) => s.audit !== null);
    const totalStores = enriched.length;
    const auditedCount = auditedStores.length;
    const unauditedCount = totalStores - auditedCount;
    const excellentCount = auditedStores.filter((s) => s.audit!.overallScore >= 95).length;
    const goodCount = auditedStores.filter((s) => s.audit!.overallScore >= 85 && s.audit!.overallScore < 95).length;
    const needsImprovementCount = auditedStores.filter((s) => s.audit!.overallScore >= 70 && s.audit!.overallScore < 85).length;
    const weakCount = auditedStores.filter((s) => s.audit!.overallScore >= 50 && s.audit!.overallScore < 70).length;
    const criticalCount = auditedStores.filter((s) => s.audit!.overallScore < 50).length;
    const brokenFunctionalityCount = auditedStores.filter((s) => s.audit!.scoreBand === "NON_FUNCTIONAL" || s.audit!.criticalCount > 0).length;
    const unresolvedCriticalStoresCount = enriched.filter((s) => s.openCriticalIssuesCount > 0).length;

    const avgQualityScore =
      auditedCount > 0
        ? Math.round((auditedStores.reduce((s, x) => s + x.audit!.overallScore, 0) / auditedCount) * 10) / 10
        : 0;
    const avgFunctionalCompletion =
      auditedCount > 0
        ? Math.round((auditedStores.reduce((s, x) => s + x.audit!.functionalCompletion, 0) / auditedCount) * 10) / 10
        : 0;
    const avgVerificationCoverage =
      auditedCount > 0
        ? Math.round((auditedStores.reduce((s, x) => s + x.audit!.verificationCoverage, 0) / auditedCount) * 10) / 10
        : 0;

    // Apply vertical, auditStatus, scoreBand, issueFilter
    let filtered = enriched;
    if (vertical !== "all") {
      filtered = filtered.filter((s) => s.verticalKey === vertical);
    }
    if (auditFilter === "audited") {
      filtered = filtered.filter((s) => s.audit !== null);
    } else if (auditFilter === "unaudited") {
      filtered = filtered.filter((s) => s.audit === null);
    }
    if (scoreFilter !== "all") {
      filtered = filtered.filter((s) => s.audit?.scoreBand === scoreFilter);
    }
    if (issueFilter === "with_critical") {
      filtered = filtered.filter((s) => s.openCriticalIssuesCount > 0);
    } else if (issueFilter === "with_open") {
      filtered = filtered.filter((s) => s.openIssuesCount > 0);
    }

    if (sortBy === "score") {
      filtered.sort((a, b) => {
        const sa = a.audit?.overallScore ?? -1;
        const sb = b.audit?.overallScore ?? -1;
        return sortOrder === "asc" ? sa - sb : sb - sa;
      });
    } else if (sortBy === "critical") {
      filtered.sort((a, b) =>
        sortOrder === "asc"
          ? a.openCriticalIssuesCount - b.openCriticalIssuesCount
          : b.openCriticalIssuesCount - a.openCriticalIssuesCount
      );
    }

    const totalFiltered = filtered.length;
    const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);
    const verticals = Array.from(new Set(enriched.map((s) => s.verticalKey))).sort();

    return NextResponse.json({
      success: true,
      summary: {
        totalStores,
        auditedCount,
        unauditedCount,
        excellentCount,
        goodCount,
        needsImprovementCount,
        weakCount,
        criticalCount,
        brokenFunctionalityCount,
        unresolvedCriticalStoresCount,
        avgQualityScore,
        avgFunctionalCompletion,
        avgVerificationCoverage,
        recentAuditsCount: latestAudits.length,
      },
      verticals,
      pagination: {
        page,
        pageSize,
        total: totalFiltered,
        totalPages: Math.max(1, Math.ceil(totalFiltered / pageSize)),
      },
      stores: paginated,
    });
  } catch (err: any) {
    console.error("[GET /api/super-admin/store-quality]", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to load store quality inventory" },
      { status: 500 }
    );
  }
}
