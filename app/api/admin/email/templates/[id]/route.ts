import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import { validateTemplateSyntax } from "@/lib/email/templateEngine";
import { sanitizeEmailHtml } from "@/lib/email/mailbox/threadingEngine";

const updateTemplateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  category: z.enum(["TRANSACTIONAL", "CRM", "SUPPORT", "SALES", "BOOKING", "INVOICE", "MARKETING"]).optional(),
  subjectTemplate: z.string().trim().min(1).max(300).optional(),
  htmlTemplate: z.string().trim().min(1).max(100_000).optional(),
  isActive: z.boolean().optional(),
});

export const PATCH = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const params = await context.params;
      const id = params?.id;

      const existing = await prisma.emailTemplate.findFirst({ where: { id, companyId } });
      if (!existing) return formatResponse(false, null, "Template not found", 404);

      const parsed = await parseJsonBody(req, updateTemplateSchema);
      if (!parsed.success) return parsed.response;

      const nextSubject = parsed.data.subjectTemplate ?? existing.subjectTemplate;
      const nextHtml = parsed.data.htmlTemplate ?? existing.htmlTemplate;
      const validation = validateTemplateSyntax(nextSubject, nextHtml);
      if (!validation.valid) {
        return formatResponse(false, { errors: validation.errors }, validation.errors.join("; "), 400);
      }

      const updated = await prisma.emailTemplate.update({
        where: { id },
        data: {
          ...parsed.data,
          ...(parsed.data.htmlTemplate ? { htmlTemplate: sanitizeEmailHtml(parsed.data.htmlTemplate) } : {}),
          variables: validation.variables,
          version: { increment: 1 },
        },
      });

      return formatResponse(true, updated, "Template updated", 200);
    } catch (err: any) {
      console.error("[EmailTemplates API] PATCH error:", err);
      return formatResponse(false, null, "Failed to update template", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"], companyRecords: { id: "emailTemplate" } }
);

export const DELETE = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const params = await context.params;
      const id = params?.id;

      const existing = await prisma.emailTemplate.findFirst({ where: { id, companyId } });
      if (!existing) return formatResponse(false, null, "Template not found", 404);

      await prisma.emailTemplate.delete({ where: { id } });
      return formatResponse(true, { deleted: true }, "Template deleted", 200);
    } catch (err: any) {
      console.error("[EmailTemplates API] DELETE error:", err);
      return formatResponse(false, null, "Failed to delete template", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"], companyRecords: { id: "emailTemplate" } }
);
