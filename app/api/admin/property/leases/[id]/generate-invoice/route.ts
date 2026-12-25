import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { cacheDel } from "@/lib/cache";
import { getBillingPeriodKey } from "@/lib/properties/rentAutomationWorker";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function generateLeaseInvoice(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const id = context.params?.id;
  if (!isValidObjectId(id)) return formatResponse(false, null, "Invalid lease ID", 400);

  const lease = await prisma.propertyLease.findFirst({
    where: { id, companyId },
  });
  if (!lease) return formatResponse(false, null, "Lease not found", 404);
  if (lease.status !== "ACTIVE" && lease.status !== "EXPIRING_SOON") {
    return formatResponse(false, null, "Can only generate rent invoices for ACTIVE or EXPIRING_SOON leases", 400);
  }

  const raw_body = await req.json().catch(() => ({}));
  const parsed_body = portalPayloadSchema.safeParse(raw_body);
  if (!parsed_body.success) return formatResponse(false, null, "Invalid request payload", 400);
  const body = parsed_body.data as any;
  const now = new Date();
  if (body.billingPeriod && !/^\d{4}(-(0[1-9]|1[0-2]|Q[1-4]))?$/.test(String(body.billingPeriod))) return formatResponse(false, null, "Choose a valid billing period", 400);
  // The same number the automatic billing uses, so a period is billed once whichever comes first.
  const billingMonth = body.billingPeriod || getBillingPeriodKey(now, lease.paymentFrequency);
  const serviceCharge = Number(body.serviceCharge || 0);
  if (!(serviceCharge >= 0)) return formatResponse(false, null, "Enter a valid service charge", 400);
  const invoiceNumber = `RENT-${lease.leaseNumber}-${billingMonth}`;

  const existingInvoice = await prisma.hostelFee.findUnique({
    where: { invoiceNumber },
  });
  if (existingInvoice) {
    return formatResponse(false, existingInvoice, `Rent invoice already generated for ${billingMonth}`, 409);
  }

  const dueDate = new Date(now.getFullYear(), now.getMonth(), Math.min(Math.max(lease.dueDay || 5, 1), 28));

  const fee = await prisma.hostelFee.create({
    data: {
      companyId,
      invoiceNumber,
      hostelMemberId: lease.hostelMemberId,
      roomId: lease.roomId,
      rentAmount: lease.rentAmount,
      messAmount: serviceCharge,
      totalAmount: lease.rentAmount + serviceCharge,
      dueDate,
      status: "PENDING",
    },
  });

  try {
    await cacheDel(`tenant:${companyId}:fees:*`);
  } catch (e) {}

  return formatResponse(true, fee, "Rent invoice generated from lease terms", 201);
}

export const POST = withApiHandler(generateLeaseInvoice, {
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, requiredPermissions: ["property.manage", "finance.transactions"],
});
