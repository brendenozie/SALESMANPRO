import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { runBalanceTransaction } from "@/lib/payments/ledgerService";
import { holdDeposit } from "@/lib/properties/tenancies";
import { PropertyError } from "@/lib/properties/units";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getDeposits(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");

  const deposits = await prisma.propertyDeposit.findMany({
    where: {
      companyId,
      ...(status ? { status: status as any } : {}),
    },
    include: {
      lease: { select: { id: true, leaseNumber: true, roomId: true, status: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return formatResponse(true, deposits, "Deposits fetched successfully", 200);
}

async function settleDeposit(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { id, amountDeducted = 0, amountRefunded = 0, deductionReason, refundReference } = body;

  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Valid deposit ID is required", 400);
  }

  const existing = await prisma.propertyDeposit.findFirst({
    where: { id, companyId },
  });
  if (!existing) return formatResponse(false, null, "Deposit not found", 404);

  const deducted = Number(amountDeducted) || 0;
  const refunded = Number(amountRefunded) || 0;

  if (deducted < 0 || refunded < 0 || deducted + refunded > existing.amountHeld) {
    return formatResponse(
      false,
      null,
      `Deduction + refund (${deducted + refunded}) cannot exceed held deposit (${existing.amountHeld}).`,
      400
    );
  }

  let status: "HELD" | "PARTIALLY_REFUNDED" | "REFUNDED" | "FORFEITED" = "HELD";
  if (deducted === existing.amountHeld && refunded === 0) {
    status = "FORFEITED";
  } else if (deducted + refunded === existing.amountHeld) {
    status = "REFUNDED";
  } else if (deducted > 0 || refunded > 0) {
    status = "PARTIALLY_REFUNDED";
  }

  const updated = await prisma.propertyDeposit.update({
    where: { id },
    data: {
      amountDeducted: deducted,
      amountRefunded: refunded,
      deductionReason: deductionReason ?? existing.deductionReason,
      refundReference: refundReference ?? existing.refundReference,
      status,
      settledAt: status === "REFUNDED" || status === "FORFEITED" ? new Date() : null,
    },
  });

  return formatResponse(true, updated, "Deposit settlement updated successfully", 200);
}

/** The tenant has paid the deposit agreed in the lease. */
async function receiveDeposit(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const { leaseId, amount } = parsed_body.data as any;
  const received = Number(amount);
  if (!isValidObjectId(leaseId) || !(received > 0)) return formatResponse(false, null, "Choose the lease and enter the amount received", 400);
  try {
    const deposit = await runBalanceTransaction(async (tx) => {
      const lease = await tx.propertyLease.findFirst({ where: { id: leaseId, companyId }, include: { deposits: true } });
      if (!lease) throw new PropertyError("Lease not found", 404);
      const held = lease.deposits.reduce((sum, d) => sum + d.amountHeld, 0);
      if (lease.depositAmount > 0 && held + received > lease.depositAmount + 0.01) throw new PropertyError(`The deposit agreed is ${lease.depositAmount.toLocaleString("en-US")}, and ${held.toLocaleString("en-US")} is already held`, 409);
      // Two people recording it at once both write to the lease, so it is counted once.
      await tx.propertyLease.update({ where: { id: lease.id }, data: { updatedAt: new Date() } });
      return holdDeposit(tx, lease, received);
    });
    return formatResponse(true, deposit, "Deposit recorded", 201);
  } catch (error) {
    if (error instanceof PropertyError) return formatResponse(false, null, error.message, error.status);
    throw error;
  }
}

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
export const GET = withApiHandler(getDeposits, { ...handlerOptions, requiredPermissions: ["property.manage", "finance.view"] });
export const PATCH = withApiHandler(settleDeposit, { ...handlerOptions, requiredPermissions: ["property.manage"] });
export const POST = withApiHandler(receiveDeposit, { ...handlerOptions, requiredPermissions: ["property.manage", "finance.transactions"] });
