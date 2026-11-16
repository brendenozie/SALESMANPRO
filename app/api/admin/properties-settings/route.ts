import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";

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
    select: { currency: true, storeFormData: true },
  });

  const stored = ((company?.storeFormData as any)?.propertySettings || {}) as Record<string, any>;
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

  const body = await req.json();
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { storeFormData: true, currency: true },
  });

  const existingFormData = ((company?.storeFormData as any) || {}) as Record<string, any>;
  const mergedSettings = {
    ...DEFAULT_SETTINGS,
    ...(existingFormData.propertySettings || {}),
    ...body,
  };

  await prisma.company.update({
    where: { id: companyId },
    data: {
      ...(body.currency ? { currency: String(body.currency) } : {}),
      storeFormData: {
        ...existingFormData,
        propertySettings: mergedSettings,
      },
    },
  });

  return formatResponse(true, mergedSettings, "Property operations settings saved", 200);
}

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
export const GET = withApiHandler(getSettings, handlerOptions);
export const PUT = withApiHandler(updateSettings, handlerOptions);
