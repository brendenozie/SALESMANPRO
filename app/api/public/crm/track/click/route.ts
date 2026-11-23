/**
 * app/api/public/crm/track/click/route.ts
 *
 * Safe, allowlisted campaign link click tracker.
 * Logs verified click engagement, updates lead score, and redirects to the target URL.
 */

import { NextRequest, NextResponse } from "next/server";
import { CrmAutomationService } from "@/lib/crm/automationService";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { DEFAULT_LANDING_PAGE_URL } from "@/lib/crm/acquisitionTemplates";

const ALLOWED_REDIRECT_HOSTS = [
  "salesmanpro.store",
  "www.salesmanpro.store",
  "ghuba.shop",
  "www.ghuba.shop",
  "localhost",
];

function isSafeRedirectUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (!["http:", "https:"].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_REDIRECT_HOSTS.some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`)
    );
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawTarget = searchParams.get("url") || DEFAULT_LANDING_PAGE_URL;
  const leadId = searchParams.get("leadId");
  const campaignId = searchParams.get("campaignId");
  const stepId = searchParams.get("stepId");

  const safeTarget = isSafeRedirectUrl(rawTarget) ? rawTarget : DEFAULT_LANDING_PAGE_URL;

  try {
    await CrmAutomationService.handleCampaignClick({
      leadId: leadId && isValidObjectId(leadId) ? leadId : null,
      campaignId: campaignId && isValidObjectId(campaignId) ? campaignId : null,
      stepId: stepId && isValidObjectId(stepId) ? stepId : null,
      targetUrl: safeTarget,
    });
  } catch (err) {
    console.warn("[CRM_TRACK_CLICK] Non-fatal tracking error:", err);
  }

  return NextResponse.redirect(safeTarget, { status: 302 });
}
