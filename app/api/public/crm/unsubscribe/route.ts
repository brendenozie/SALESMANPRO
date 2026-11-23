/**
 * app/api/public/crm/unsubscribe/route.ts
 *
 * One-Click & RFC 8058 Unsubscribe endpoint for SalesmanPro CRM & Store outreach emails.
 * Immediately adds recipient to EmailSuppression, updates Lead consentStatus + doNotContact,
 * exits all active CampaignEnrollments, and logs a durable audit event.
 */

import { NextRequest, NextResponse } from "next/server";
import { CrmAutomationService } from "@/lib/crm/automationService";
import { isValidObjectId } from "@/lib/auth/tenantScope";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const leadId = searchParams.get("leadId");
  const email = searchParams.get("email");
  const companyId = searchParams.get("companyId");

  const validLeadId = leadId && isValidObjectId(leadId) ? leadId : null;
  const validCompanyId = companyId && isValidObjectId(companyId) ? companyId : null;

  if (!validLeadId && !email) {
    return new NextResponse(
      renderHtml("Invalid Unsubscribe Link", "We could not identify your email address from this link."),
      { status: 400, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }

  try {
    await CrmAutomationService.handleUnsubscribe({
      leadId: validLeadId,
      email,
      companyId: validCompanyId,
      source: "ONE_CLICK_LINK",
    });

    return new NextResponse(
      renderHtml(
        "You have been unsubscribed",
        "You have been removed from future outreach emails. We will not automatically re-enroll your address."
      ),
      { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  } catch (err) {
    console.error("[CRM_UNSUBSCRIBE] Error:", err);
    return new NextResponse(
      renderHtml("Unable to Process Request", "Please reply STOP or UNSUBSCRIBE to the email and we will remove you immediately."),
      { status: 500, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }
}

// RFC 8058 One-Click List-Unsubscribe-Post support
export async function POST(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const leadId = searchParams.get("leadId");
  const email = searchParams.get("email");
  const companyId = searchParams.get("companyId");

  try {
    const result = await CrmAutomationService.handleUnsubscribe({
      leadId: leadId && isValidObjectId(leadId) ? leadId : null,
      email,
      companyId: companyId && isValidObjectId(companyId) ? companyId : null,
      source: "RFC8058_ONE_CLICK_POST",
    });
    return NextResponse.json({ success: true, ...result }, { status: 200 });
  } catch (err) {
    console.error("[CRM_UNSUBSCRIBE_POST] Error:", err);
    return NextResponse.json({ success: false, error: "Unsubscribe failed" }, { status: 500 });
  }
}

function renderHtml(title: string, message: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — SalesmanPro</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 24px; }
    .card { max-width: 460px; width: 100%; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 36px; text-align: center; box-shadow: 0 4px 16px rgba(15,23,42,0.06); }
    h1 { font-size: 20px; margin: 0 0 12px; }
    p { font-size: 14px; line-height: 1.6; color: #475569; margin: 0; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${title}</h1>
    <p>${message}</p>
  </div>
</body>
</html>`;
}
