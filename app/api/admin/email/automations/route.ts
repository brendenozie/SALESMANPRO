import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { EMAIL_AUTOMATION_TRIGGERS } from "@/lib/email/automationEngine";

const validTriggerIds = EMAIL_AUTOMATION_TRIGGERS.map((t) => t.id) as [string, ...string[]];

const createRuleSchema = z.object({
  name: z.string().trim().min(2).max(120),
  triggerEvent: z.enum(validTriggerIds),
  templateId: z.string().optional().nullable(),
  identityId: z.string().optional().nullable(),
  recipientRule: z.enum(["CUSTOMER", "LEAD", "ASSIGNED_STAFF", "STORE_ADMIN", "CUSTOM"]).default("CUSTOMER"),
  customRecipient: z.string().trim().email().optional().nullable().or(z.literal("")),
  conditionsJson: z.record(z.any()).optional().nullable(),
  delayMinutes: z.coerce.number().int().min(0).max(43200).default(0),
  isActive: z.boolean().default(true),
});

export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const [rules, recentRuns] = await Promise.all([
        prisma.emailAutomationRule.findMany({
          where: { companyId },
          orderBy: { createdAt: "desc" },
          include: {
            template: { select: { id: true, name: true, slug: true } },
          },
        }),
        prisma.emailAutomationRun.findMany({
          where: { companyId },
          orderBy: { createdAt: "desc" },
          take: 30,
          include: {
            rule: { select: { id: true, name: true } },
          },
        }),
      ]);

      return formatResponse(
        true,
        {
          rules,
          recentRuns,
          availableTriggers: EMAIL_AUTOMATION_TRIGGERS,
        },
        "Email automations fetched",
        200
      );
    } catch (err: any) {
      console.error("[EmailAutomations API] GET error:", err);
      return formatResponse(false, null, "Failed to fetch email automations", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"], companyRecords: { identityId: "emailIdentity", templateId: "emailTemplate" } }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const parsed = await parseJsonBody(req, createRuleSchema);
      if (!parsed.success) return parsed.response;

      const d = parsed.data;
      const created = await prisma.emailAutomationRule.create({
        data: {
          companyId,
          name: d.name,
          triggerEvent: d.triggerEvent,
          templateId: d.templateId || null,
          identityId: d.identityId || null,
          recipientRule: d.recipientRule,
          customRecipient: d.customRecipient || null,
          conditionsJson: d.conditionsJson || undefined,
          delayMinutes: d.delayMinutes,
          isActive: d.isActive,
        },
      });

      return formatResponse(true, created, "Email automation rule created", 201);
    } catch (err: any) {
      console.error("[EmailAutomations API] POST error:", err);
      return formatResponse(false, null, "Failed to create automation rule", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"], companyRecords: { identityId: "emailIdentity", templateId: "emailTemplate" } }
);
