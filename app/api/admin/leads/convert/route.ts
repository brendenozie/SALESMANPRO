/**
 * app/api/admin/leads/convert/route.ts
 *
 * Destination-Aware, Transactional Lead Conversion API.
 * - GET: Returns valid conversion destinations for the current CRM scope / store vertical.
 * - POST: Executes safe transactional conversion for PLATFORM or STORE scope.
 */

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { z } from "zod";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import {
  getStoreConversionDestinations,
  PLATFORM_CONVERSION_DESTINATIONS,
  resolveAuthorizedCrmScope,
} from "@/lib/crm/constants";
import { LeadConversionService } from "@/lib/crm/leadConversionService";

const convertLeadSchema = z.object({
  leadId: objectIdSchema,
  scope: z.enum(["PLATFORM", "STORE"]).optional(),
  destination: z.string().trim().min(1).optional(),
  email: z.string().trim().optional(),
  name: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  businessName: z.string().trim().optional(),
  businessVertical: z.string().trim().optional(),
  storeSlug: z.string().trim().optional(),
  associateExistingUserId: objectIdSchema.optional(),
  notes: z.string().trim().optional(),
  bio: z.string().trim().optional(),
});

async function getConversionOptions(req: Request, context: any) {
  const { searchParams } = new URL(req.url);
  const scopeRes = resolveAuthorizedCrmScope({
    requestedScope: searchParams.get("scope"),
    userRole: context.user?.role,
    companyId: context.companyId!,
  });

  if (scopeRes.forbidden) {
    return formatResponse(false, null, "Forbidden", 403);
  }

  if (scopeRes.scope === "PLATFORM") {
    return formatResponse(
      true,
      {
        scope: "PLATFORM",
        destinations: PLATFORM_CONVERSION_DESTINATIONS,
      },
      "Platform conversion destinations loaded",
      200
    );
  }

  const company = await prisma.company.findUnique({
    where: { id: scopeRes.effectiveCompanyId },
    select: { id: true, name: true, category: true, site: true },
  });

  return formatResponse(
    true,
    {
      scope: "STORE",
      storeCategory: company?.category || company?.site || "E-commerce",
      destinations: getStoreConversionDestinations(company?.category, company?.site),
    },
    "Store conversion destinations loaded",
    200
  );
}

async function convertLead(req: Request, context: any) {
  const userId = context.user?.id;
  const companyId = context.companyId;
  if (!userId || !companyId) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  const parsed = await parseJsonBody(req, convertLeadSchema);
  if (!parsed.success) return parsed.response;
  const body = parsed.data;

  const scopeRes = resolveAuthorizedCrmScope({
    requestedScope: body.scope,
    userRole: context.user?.role,
    companyId,
  });

  if (scopeRes.forbidden) {
    return formatResponse(
      false,
      null,
      "Forbidden: Only Super Admin can execute Platform Lead Conversions.",
      403
    );
  }

  try {
    if (scopeRes.scope === "PLATFORM") {
      const result = await LeadConversionService.convertPlatformLead({
        leadId: body.leadId,
        companyId: scopeRes.effectiveCompanyId,
        actorUserId: userId,
        actorName: context.user?.name || "Super Admin",
        destination: (body.destination as any) || "PLATFORM_STORE_OWNER",
        email: body.email,
        name: body.name,
        phone: body.phone,
        businessName: body.businessName,
        businessVertical: body.businessVertical,
        storeSlug: body.storeSlug,
        associateExistingUserId: body.associateExistingUserId,
        notes: body.notes,
      });

      return formatResponse(
        true,
        result,
        "Platform lead converted and linked successfully",
        200
      );
    }

    const result = await LeadConversionService.convertStoreLead({
      leadId: body.leadId,
      companyId: scopeRes.effectiveCompanyId,
      actorUserId: userId,
      actorName: context.user?.name || "Store Admin",
      destination: body.destination || "STORE_CUSTOMER",
      email: body.email,
      name: body.name,
      phone: body.phone,
      notes: body.notes,
      bio: body.bio,
    });

    return formatResponse(
      true,
      result,
      "Store lead converted successfully",
      200
    );
  } catch (err: any) {
    const status = err.message?.includes("not found")
      ? 404
      : err.message?.includes("already been converted")
        ? 409
        : 400;
    return formatResponse(false, null, err.message || "Lead conversion failed", status);
  }
}

export const GET = withApiHandler(getConversionOptions, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["customers.view"], companyRecords: { leadId: "lead" },
});

export const POST = withApiHandler(convertLead, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["customers.edit"], companyRecords: { leadId: "lead" },
});
