import { NextRequest } from "next/server";
import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { parseJsonBody } from "@/lib/api/parseBody";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { cacheDel } from "@/lib/cache";
import { findLeadCompany, visibleLeads } from "@/lib/properties/leads";
import { isVehicleBusiness } from "@/lib/automotive/business";
import { DealError, dealMoney, PAYMENT_KINDS, PAYMENT_METHODS, recordDealPayment } from "@/lib/automotive/deals";

const schema = z.object({
  kind: z.enum(PAYMENT_KINDS),
  amount: z.coerce.number().positive("Enter an amount greater than zero").max(1e12),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().max(120).optional().nullable(),
  /** Sent by the screen so that a double click is recorded once. */
  requestId: z.string().trim().max(80).optional().nullable(),
});

/** POST /api/admin/automotive/deals/[offerId]/payments: money staff received for a vehicle, or gave back. */
export const POST = withApiHandler(
  async (req: NextRequest, context) => {
    const offerId = (await context.params)?.offerId;
    const parsed = await parseJsonBody(req, schema);
    if (!parsed.success) return parsed.response;
    const company = await findLeadCompany(context.companyId);
    const mine = company && isValidObjectId(offerId) && (await prisma.offerContract.findFirst({ where: { id: offerId, companyId: company.id, ...visibleLeads(context, "offerContract") }, select: { id: true } }));
    if (!company || !mine || !isVehicleBusiness(company)) return formatResponse(false, null, "Deal not found", 404);
    try {
      const deal = await recordDealPayment(company, mine.id, { ...parsed.data, by: context.user?.name || context.user?.email });
      await cacheDel(`tenant:${company.id}:offers:*`).catch(() => {});
      return formatResponse(true, { id: deal.id, status: deal.status, payments: deal.payments, ...dealMoney(deal) }, "Payment recorded", 201);
    } catch (error) {
      if (error instanceof DealError) return formatResponse(false, null, error.message, error.status);
      throw error;
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["orders.process", "finance.transactions"], companyRecords: { offerId: "offerContract" } },
);
