/**
 * app/api/admin/[slug]/search-analytics/route.ts
 *
 * Tenant Administrator Analytics Endpoint for Store Search Intelligence.
 * Strictly scopes search query demand and zero-result queries to the merchant's store.
 */

import { hasAnyPermission, resolveAuthorizationContext } from "@/lib/rbac";
import { NextResponse } from "next/server";
import { SearchAnalyticsService } from "@/lib/search/searchAnalyticsService";
import { findCompanyCached } from "@/lib/company-fetcher";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

export const GET = withApiHandler(
  async (req, context) => {
    try {
      const resolvedParams = await context.params;
      const slug = resolvedParams?.slug;

      const company = await findCompanyCached(slug, "lean");
      if (!company) {
        return NextResponse.json({ error: "Store not found" }, { status: 404 });
      }

      const tenantScope = await resolveAuthorizedCompany(context.user!, company.id);
      if (!tenantScope.authorized) {
        return NextResponse.json({ error: "Forbidden: Access denied to this store" }, { status: 403 });
      }

      const access = await resolveAuthorizationContext(context.user as any, company.id);

      if (!hasAnyPermission(access, ["reports.sales", "marketing.view", "marketing.manage"])) {

        return NextResponse.json({ error: "Forbidden: Missing required permission" }, { status: 403 });

      }

      const { searchParams } = new URL(req.url);
      const days = Math.min(365, Math.max(1, parseInt(searchParams.get("days") || "30", 10) || 30));

      const analytics = await SearchAnalyticsService.getSearchAnalytics({
        days,
        companyId: company.id,
      });

      return NextResponse.json(analytics, { status: 200 });
    } catch (error) {
      console.error("[API/admin/[slug]/search-analytics] Error:", error);
      return NextResponse.json(
        { error: "Failed to fetch store search analytics" },
        { status: 500 }
      );
    }
  },
  { requireAuth: true, requireTenant: false, requireRateLimit: true }
);
