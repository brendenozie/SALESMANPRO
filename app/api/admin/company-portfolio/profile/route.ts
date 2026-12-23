import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { cacheDel } from "@/lib/cache";
import { revalidateCompanyCache } from "@/lib/company-fetcher";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const profilePatchSchema = z.object({
  founderName: z.string().trim().max(120).optional().nullable(),
  founderQuote: z.string().trim().max(600).optional().nullable(),
  founderImage: z.string().trim().max(1000).optional().nullable(),
  coFounders: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        role: z.string().trim().max(120).optional().default(""),
        quote: z.string().trim().max(500).optional().default(""),
        image: z.string().trim().max(1000).optional().default(""),
      })
    )
    .max(30)
    .optional(),
  awards: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(160),
        issuer: z.string().trim().max(160).optional().default(""),
        year: z.string().trim().max(20).optional().default(""),
        iconUrl: z.string().trim().max(1000).optional().default(""),
      })
    )
    .max(30)
    .optional(),
  seo: z
    .object({
      title: z.string().trim().max(160).optional().nullable(),
      description: z.string().trim().max(320).optional().nullable(),
      keywords: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    })
    .optional(),
});

export const GET = withApiHandler(
  async (_request: Request, context: any) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Tenant companyId is required", 400);
    }

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        name: true,
        slug: true,
        founderName: true,
        founderQuote: true,
        founderImage: true,
        coFounders: true,
        awards: true,
        SEO: { select: { id: true, title: true, description: true, keywords: true } },
      },
    });

    if (!company) {
      return formatResponse(false, null, "Company not found", 404);
    }

    return formatResponse(true, company, "Portfolio profile fetched", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["cms.view", "cms.publish", "settings.store"] }
);

export const PATCH = withApiHandler(
  async (request: Request, context: any) => {
    const companyId = context.companyId;
    if (!companyId) {
      return formatResponse(false, null, "Tenant companyId is required", 400);
    }

    const parsed = await parseJsonBody(request, profilePatchSchema);
    if (!parsed.success) return parsed.response;
    const data = parsed.data;

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, sEOId: true },
    });
    if (!company) {
      return formatResponse(false, null, "Company not found", 404);
    }

    let nextSeoId = company.sEOId;
    if (data.seo) {
      if (company.sEOId) {
        await prisma.sEO.update({
          where: { id: company.sEOId },
          data: {
            ...(data.seo.title !== undefined ? { title: data.seo.title } : {}),
            ...(data.seo.description !== undefined ? { description: data.seo.description } : {}),
            ...(data.seo.keywords !== undefined ? { keywords: data.seo.keywords } : {}),
          },
        });
      } else {
        const createdSeo = await prisma.sEO.create({
          data: {
            title: data.seo.title || null,
            description: data.seo.description || null,
            keywords: data.seo.keywords || [],
          },
        });
        nextSeoId = createdSeo.id;
      }
    }

    const updated = await prisma.company.update({
      where: { id: companyId },
      data: {
        ...(data.founderName !== undefined ? { founderName: data.founderName } : {}),
        ...(data.founderQuote !== undefined ? { founderQuote: data.founderQuote } : {}),
        ...(data.founderImage !== undefined ? { founderImage: data.founderImage } : {}),
        ...(data.coFounders !== undefined ? { coFounders: data.coFounders as any } : {}),
        ...(data.awards !== undefined ? { awards: data.awards as any } : {}),
        ...(nextSeoId && nextSeoId !== company.sEOId ? { sEOId: nextSeoId } : {}),
      },
      select: {
        id: true,
        founderName: true,
        founderQuote: true,
        founderImage: true,
        coFounders: true,
        awards: true,
        SEO: { select: { id: true, title: true, description: true, keywords: true } },
      },
    });

    try {
      await cacheDel(`tenant:${companyId}:company:*`);
      await cacheDel(`tenant:${companyId}:storefront:*`);
      await revalidateCompanyCache(companyId);
    } catch {}

    return formatResponse(true, updated, "Portfolio profile updated", 200);
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["cms.publish", "settings.store"] }
);
