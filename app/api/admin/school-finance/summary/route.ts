/**
 * GET /api/admin/school-finance/summary?companyId=xxx&termId=xxx
 *
 * Provides a financial summary for the school:
 * totalBilled, totalCollected, outstanding, totalExpenses, netRevenue.
 */

import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { getFinancialSummary } from "@/lib/school/schoolService";
import { findCompanyCached } from "@/lib/company-fetcher";

export const GET = withApiHandler(
  async (request: NextRequest, context: any) => {
    const { searchParams } = new URL(request.url);
    // The company the caller was authorized for, also when the page sends a slug.
    const companyId = context.companyId as string;
    const termId = searchParams.get("termId") || undefined;
    const summary = await getFinancialSummary(companyId, termId);
    return formatResponse(true, summary, "School financial summary retrieved", 200);
  },
  { requireAuth: true, requireTenant: true, companyFromSlug: true, requiredPermissions: ["finance.view", "finance.transactions"] }
);
