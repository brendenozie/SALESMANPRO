import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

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

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
export const GET = withApiHandler(getDeposits, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
export const PATCH = withApiHandler(settleDeposit, { ...handlerOptions, requiredPermissions: ["property.manage"] });
