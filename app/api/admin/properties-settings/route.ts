import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const DEFAULT_SETTINGS = {
  checkInTime: "15:00",
  checkOutTime: "11:00",
  cleaningFeePercent: 15,
  holdTimeoutMinutes: 30,
  currency: "KES",
  defaultDepositMonths: 1,
  rentDueDay: 5,
  gracePeriodDays: 5,
  noticePeriodDays: 30,
  autoGenerateInvoices: true,
};

async function getSettings(_req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { currency: true, serviceBookingPolicies: true },
  });

  const stored = ((company?.serviceBookingPolicies as any)?.propertySettings || {}) as Record<string, any>;
  return formatResponse(
    true,
    {
      ...DEFAULT_SETTINGS,
      currency: company?.currency || DEFAULT_SETTINGS.currency,
      ...stored,
    },
    "Settings fetched successfully",
    200
  );
}

async function updateSettings(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { serviceBookingPolicies: true, currency: true },
  });

  const existingPolicies = ((company?.serviceBookingPolicies as any) || {}) as Record<string, any>;
  const mergedSettings = {
    ...DEFAULT_SETTINGS,
    ...(existingPolicies.propertySettings || {}),
    ...body,
  };

  await prisma.company.update({
    where: { id: companyId },
    data: {
      ...(body.currency ? { currency: String(body.currency) } : {}),
      serviceBookingPolicies: {
        ...existingPolicies,
        propertySettings: mergedSettings,
      },
    },
  });

  return formatResponse(true, mergedSettings, "Property operations settings saved", 200);
}

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
export const GET = withApiHandler(getSettings, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
export const PUT = withApiHandler(updateSettings, { ...handlerOptions, requiredPermissions: ["property.manage", "settings.company"] });
