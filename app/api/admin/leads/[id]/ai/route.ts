/**
 * app/api/admin/leads/[id]/ai/route.ts
 *
 * AI Lead Intelligence, Personalized Email Drafting, and Interactive Lead Assistant.
 * Uses authoritative SalesmanPro `aiService` + `creditLedger` + `VERIFIED_CAPABILITY_CATALOG`.
 */

import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { resolveAuthorizedCrmScope } from "@/lib/crm/constants";
import { LeadAiService } from "@/lib/crm/leadAiService";

const aiActionSchema = z.object({
  action: z.enum(["analyze", "draft_email", "ask"]),
  scope: z.enum(["PLATFORM", "STORE"]).optional(),
  purpose: z.string().trim().optional(),
  question: z.string().trim().optional(),
});

export const POST = withApiHandler(
  async (req, context) => {
    const { id } = await context.params;
    if (!id || !isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid Lead ID", 400);
    }

    const parsed = await parseJsonBody(req, aiActionSchema);
    if (!parsed.success) return parsed.response;
    const { action, scope, purpose, question } = parsed.data;

    const scopeRes = resolveAuthorizedCrmScope({
      requestedScope: scope,
      userRole: context.user?.role,
      companyId: context.companyId!,
    });
    if (scopeRes.forbidden) {
      return formatResponse(false, null, "Forbidden", 403);
    }

    try {
      if (action === "analyze") {
        const analysis = await LeadAiService.analyzeLead({
          leadId: id,
          companyId: scopeRes.effectiveCompanyId,
          crmScope: scopeRes.scope,
          userId: context.user!.id,
        });
        return formatResponse(true, analysis, "Lead intelligence generated", 200);
      }

      if (action === "draft_email") {
        const draft = await LeadAiService.draftLeadEmail({
          leadId: id,
          companyId: scopeRes.effectiveCompanyId,
          crmScope: scopeRes.scope,
          userId: context.user!.id,
          purpose,
        });
        const compliance = LeadAiService.reviewCampaignCompliance({
          subject: draft.subject || "",
          body: draft.body || "",
        });
        return formatResponse(true, { draft, compliance }, "Personalized email drafted", 200);
      }

      if (action === "ask") {
        if (!question) {
          return formatResponse(false, null, "Question is required", 400);
        }
        const reply = await LeadAiService.askLeadAssistant({
          leadId: id,
          companyId: scopeRes.effectiveCompanyId,
          crmScope: scopeRes.scope,
          userId: context.user!.id,
          question,
        });
        return formatResponse(true, reply, "Assistant response ready", 200);
      }

      return formatResponse(false, null, "Unsupported action", 400);
    } catch (err: any) {
      return formatResponse(false, null, err.message || "AI operation failed", 400);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit"], companyRecords: { id: "lead", leadId: "lead" } }
);
