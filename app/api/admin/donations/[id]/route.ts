import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { hasNonprofitCapability } from "@/lib/nonprofit/permissions";
import { generateReferenceCode, recordNonprofitAudit } from "@/lib/nonprofit/audit";
import { z } from "zod";

import { isValidObjectId } from "@/lib/auth/tenantScope";
const updateDonationSchema = z.object({
  amount: z.number().positive().optional(),
  status: z.enum(["SUCCESS", "PENDING", "FAILED", "REFUNDED"]).optional(),
  paymentMethod: z.string().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  acknowledgmentSent: z.boolean().optional(),
  isAnonymous: z.boolean().optional(),
});

interface Context {
  params: { id: string };
  companyId?: string;
  user?: any;
}

async function updateDonation(request: Request, context: Context) {
  const { params, user } = context;
  const companyId = context.companyId || context.user?.companyId;
  if (!companyId || !user?.id) {
    return formatResponse(false, null, "Unauthorized or missing tenant context", 401);
  }
  if (!hasNonprofitCapability(user, "DONATION_FINANCE")) {
    return formatResponse(false, null, "Forbidden: Finance permissions required", 403);
  }

  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const existing = await prisma.donation.findFirst({
    where: {
      id,
      OR: [{ companyId }, { project: { companyId } }, { donor: { companyId } }],
    },
  });

  if (!existing) {
    return formatResponse(false, null, "Donation not found", 404);
  }

  const raw = await request.json();
  const parsed = updateDonationSchema.safeParse(raw);
  if (!parsed.success) {
    return formatResponse(false, null, parsed.error.errors[0]?.message || "Invalid update payload", 400);
  }

  const updates = parsed.data;
  const nextStatus = updates.status ?? existing.status;
  const nextAmount = updates.amount ?? existing.amount;
  const receiptNumber =
    nextStatus === "SUCCESS" && !existing.receiptNumber
      ? generateReferenceCode("RCP")
      : existing.receiptNumber;

  const updatedDonation = await prisma.$transaction(async (tx) => {
    const updated = await tx.donation.update({
      where: { id },
      data: {
        ...updates,
        companyId: existing.companyId || companyId,
        receiptNumber,
        verifiedAt: nextStatus === "SUCCESS" && !existing.verifiedAt ? new Date() : existing.verifiedAt,
        verifiedBy: nextStatus === "SUCCESS" && !existing.verifiedBy ? user.id : existing.verifiedBy,
      },
    });

    // Reconcile campaign currentAmount on status or amount change
    if (existing.campaignId) {
      const prevContribution = existing.status === "SUCCESS" ? existing.amount : 0;
      const nextContribution = nextStatus === "SUCCESS" ? nextAmount : 0;
      const delta = nextContribution - prevContribution;
      if (delta !== 0) {
        await tx.campaign.update({
          where: { id: existing.campaignId },
          data: { currentAmount: { increment: delta } },
        });
      }
    }

    return updated;
  });

  await recordNonprofitAudit({
    action: "DONATION_UPDATED",
    userId: user.id,
    companyId,
    entityType: "Donation",
    entityId: id,
    metadata: { prevStatus: existing.status, nextStatus, prevAmount: existing.amount, nextAmount },
  });

  try {
    await cacheDel(`tenant:${companyId}:donations:*`);
    await cacheDel(`tenant:${companyId}:campaigns:*`);
    await cacheDel(`tenant:${companyId}:nonprofit:*`);
  } catch {}

  return formatResponse(true, { data: updatedDonation }, "Donation updated", 200);
}

async function deleteDonation(_request: Request, context: Context) {
  const { params, user } = context;
  const companyId = context.companyId || context.user?.companyId;
  if (!companyId || !user?.id) {
    return formatResponse(false, null, "Unauthorized or missing tenant context", 401);
  }
  if (!hasNonprofitCapability(user, "DONATION_FINANCE")) {
    return formatResponse(false, null, "Forbidden: Finance permissions required", 403);
  }

  const { id } = params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const existing = await prisma.donation.findFirst({
    where: {
      id,
      OR: [{ companyId }, { project: { companyId } }, { donor: { companyId } }],
    },
  });

  if (!existing) {
    return formatResponse(false, null, "Donation not found", 404);
  }

  await prisma.$transaction(async (tx) => {
    await tx.donation.delete({ where: { id } });
    if (existing.campaignId && existing.status === "SUCCESS") {
      await tx.campaign.update({
        where: { id: existing.campaignId },
        data: { currentAmount: { decrement: existing.amount } },
      });
    }
  });

  await recordNonprofitAudit({
    action: "DONATION_DELETED",
    userId: user.id,
    companyId,
    entityType: "Donation",
    entityId: id,
    metadata: { amount: existing.amount, status: existing.status },
  });

  try {
    await cacheDel(`tenant:${companyId}:donations:*`);
    await cacheDel(`tenant:${companyId}:campaigns:*`);
    await cacheDel(`tenant:${companyId}:nonprofit:*`);
  } catch {}

  return formatResponse(true, { message: "Donation deleted successfully" }, null, 200);
}

export const PUT = withApiHandler(updateDonation, { requireAuth: true, requireTenant: true, requireRateLimit: true });
export const DELETE = withApiHandler(deleteDonation, { requireAuth: true, requireTenant: true, requireRateLimit: true });
