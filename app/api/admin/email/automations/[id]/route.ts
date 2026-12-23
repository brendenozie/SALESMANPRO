import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const updateRuleSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  templateId: z.string().optional().nullable(),
  identityId: z.string().optional().nullable(),
  delayMinutes: z.coerce.number().int().min(0).max(43200).optional(),
  isActive: z.boolean().optional(),
});

export const PATCH = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const params = await context.params;
      const id = params?.id;

      const existing = await prisma.emailAutomationRule.findFirst({ where: { id, companyId } });
      if (!existing) return formatResponse(false, null, "Automation rule not found", 404);

      const parsed = await parseJsonBody(req, updateRuleSchema);
      if (!parsed.success) return parsed.response;

      const updated = await prisma.emailAutomationRule.update({
        where: { id },
        data: parsed.data,
      });

      return formatResponse(true, updated, "Automation rule updated", 200);
    } catch (err: any) {
      console.error("[EmailAutomations API] PATCH error:", err);
      return formatResponse(false, null, "Failed to update automation rule", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"], companyRecords: { id: "emailAutomationRule", identityId: "emailIdentity", templateId: "emailTemplate" } }
);

export const DELETE = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const params = await context.params;
      const id = params?.id;

      const existing = await prisma.emailAutomationRule.findFirst({ where: { id, companyId } });
      if (!existing) return formatResponse(false, null, "Automation rule not found", 404);

      await prisma.emailAutomationRule.delete({ where: { id } });
      return formatResponse(true, { deleted: true }, "Automation rule deleted", 200);
    } catch (err: any) {
      console.error("[EmailAutomations API] DELETE error:", err);
      return formatResponse(false, null, "Failed to delete automation rule", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"], companyRecords: { id: "emailAutomationRule", identityId: "emailIdentity", templateId: "emailTemplate" } }
);
