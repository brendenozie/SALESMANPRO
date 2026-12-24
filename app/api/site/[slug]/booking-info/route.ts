/**
 * app/api/site/[slug]/booking-info/route.ts
 *
 * Public: opening hours, team, reviews and booking terms for a business's own website.
 */
import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { findCompanyCached } from "@/lib/company-fetcher";
import { getBookingSiteInfo } from "@/lib/services/bookingSite";

export const GET = withApiHandler(
  async (_req: NextRequest, context, routeContext) => {
    const params = await ((routeContext?.params ?? context.params) as Promise<{ slug: string }>);
    const company = await findCompanyCached(params.slug, "lean");
    const data = company ? await getBookingSiteInfo(company.id) : null;
    if (!data) return NextResponse.json({ success: false, error: "Business not found" }, { status: 404 });
    return NextResponse.json({ success: true, data });
  },
  { requireAuth: false, requireTenant: false, requireRateLimit: true }
);
