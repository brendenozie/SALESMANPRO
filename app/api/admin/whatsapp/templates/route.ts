import { z } from "zod";
import { cacheGet, cacheSet, cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { WhatsAppTemplateCategory } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody } from "@/lib/api/parseBody";

const createTemplateSchema = z.object({
  name: z.string().trim().min(1, "Missing required template payload fields"),
  category: z.string().trim().optional(),
  language: z.string().trim().optional(),
  headerText: z.string().trim().optional(),
  bodyText: z.string().trim().min(1, "Missing required template payload fields"),
  footerText: z.string().trim().optional(),
  variables: z.array(z.string()).optional(),
});

export const GET = withApiHandler(
  async (_req, context) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Company ID is required", 400);
    }

    const cacheKey = `admin:whatsapp:templates:${companyId}`;

    try {
      const cached = await cacheGet(cacheKey);
      if (cached) {
        const response = formatResponse(true, cached, "Fetched templates (Cached)", 200);
        response.headers.set("Cache-Control", "private, s-maxage=60, stale-while-revalidate=120");
        return response;
      }
    } catch {}

    try {
      const rawTemplates = await prisma.whatsAppTemplate.findMany({
        where: { companyId },
        orderBy: { createdAt: "desc" },
        take: 200,
      });

      const formattedTemplates = rawTemplates.map((t) => ({
        id: t.id,
        name: t.name,
        category: t.category,
        language: t.language,
        status: t.status,
        headerText:
          typeof t.header === "object" && t.header !== null ? (t.header as any).text : "",
        bodyText: t.body || "",
        footerText: t.footer || "",
        variables: Array.isArray(t.variables) ? (t.variables as string[]) : [],
        createdAt: t.createdAt.toISOString(),
      }));

      try {
        await cacheSet(cacheKey, formattedTemplates, 120);
      } catch {}

      const response = formatResponse(
        true,
        formattedTemplates,
        "Templates fetched successfully",
        200
      );
      response.headers.set("Cache-Control", "private, s-maxage=60, stale-while-revalidate=120");
      return response;
    } catch (error) {
      console.error("[WHATSAPP_TEMPLATES_GET_ERROR]", error);
      return formatResponse(false, null, "Failed to fetch WhatsApp templates", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.view", "marketing.manage", "customers.edit"] }
);

export const POST = withApiHandler(
  async (req, context) => {
    try {
      const companyId = context.companyId;
      if (!companyId) {
        return formatResponse(false, null, "Company ID is required", 400);
      }

      const parsed = await parseJsonBody(req, createTemplateSchema);
      if (!parsed.success) {
      return parsed.response;
    }

      const { name, category, language, headerText, bodyText, footerText, variables } = parsed.data;

      const createdTemplate = await prisma.whatsAppTemplate.create({
        data: {
          companyId,
          name: name.toLowerCase().replace(/\s+/g, "_"),
          category: (category || "UTILITY") as WhatsAppTemplateCategory,
          language: language || "en_US",
          status: "PENDING",
          header: headerText ? { type: "TEXT", text: headerText } : undefined,
          body: bodyText,
          footer: footerText || undefined,
          variables: variables || [],
        },
      });

      const formatted = {
        id: createdTemplate.id,
        name: createdTemplate.name,
        category: createdTemplate.category,
        language: createdTemplate.language,
        status: createdTemplate.status,
        headerText: headerText || "",
        bodyText: createdTemplate.body || "",
        footerText: createdTemplate.footer || "",
        variables: Array.isArray(createdTemplate.variables)
          ? (createdTemplate.variables as string[])
          : [],
        createdAt: createdTemplate.createdAt.toISOString(),
      };

      try {
        await cacheDel(`admin:whatsapp:templates:${companyId}`);
      } catch {}

      return formatResponse(true, formatted, "Template submitted for Meta approval", 201);
    } catch (error) {
      console.error("[WHATSAPP_TEMPLATES_POST_ERROR]", error);
      return formatResponse(false, null, "Failed to create template", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["marketing.manage"] }
);
