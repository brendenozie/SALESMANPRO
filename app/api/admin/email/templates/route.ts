import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";
import {
  STARTER_EMAIL_TEMPLATES,
  SUPPORTED_TEMPLATE_VARIABLES,
  validateTemplateSyntax,
} from "@/lib/email/templateEngine";
import { sanitizeEmailHtml } from "@/lib/email/mailbox/threadingEngine";

const createTemplateSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/i, "Slug must be alphanumeric with hyphens"),
  name: z.string().trim().min(2).max(120),
  category: z.enum(["TRANSACTIONAL", "CRM", "SUPPORT", "SALES", "BOOKING", "INVOICE", "MARKETING"]).default("TRANSACTIONAL"),
  subjectTemplate: z.string().trim().min(1).max(300),
  htmlTemplate: z.string().trim().min(1).max(100_000),
  textTemplate: z.string().max(100_000).optional().nullable(),
});

export const GET = withApiHandler(
  async (_req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const templates = await prisma.emailTemplate.findMany({
        where: { companyId },
        orderBy: { updatedAt: "desc" },
      });
      return formatResponse(
        true,
        {
          templates,
          starters: STARTER_EMAIL_TEMPLATES,
          supportedVariables: SUPPORTED_TEMPLATE_VARIABLES,
        },
        "Email templates fetched",
        200
      );
    } catch (err: any) {
      console.error("[EmailTemplates API] GET error:", err);
      return formatResponse(false, null, "Failed to fetch email templates", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "marketing.view", "marketing.manage", "settings.company"] }
);

export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    try {
      const companyId = context.companyId!;
      const parsed = await parseJsonBody(req, createTemplateSchema);
      if (!parsed.success) return parsed.response;

      const { slug, name, category, subjectTemplate, htmlTemplate, textTemplate } = parsed.data;
      const validation = validateTemplateSyntax(subjectTemplate, htmlTemplate);
      if (!validation.valid) {
        return formatResponse(false, { errors: validation.errors }, validation.errors.join("; "), 400);
      }

      const created = await prisma.emailTemplate.create({
        data: {
          companyId,
          slug: slug.toLowerCase(),
          name,
          category,
          subjectTemplate,
          htmlTemplate: sanitizeEmailHtml(htmlTemplate),
          textTemplate: textTemplate || null,
          variables: validation.variables,
          isActive: true,
          createdByUserId: context.user?.id || null,
        },
      });

      return formatResponse(true, created, "Email template created", 201);
    } catch (err: any) {
      if (err?.code === "P2002") {
        return formatResponse(false, null, "A template with this slug already exists", 409);
      }
      console.error("[EmailTemplates API] POST error:", err);
      return formatResponse(false, null, "Failed to create email template", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["settings.company"] }
);
