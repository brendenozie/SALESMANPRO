import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getLeaseById(_req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const id = context.params?.id;
  if (!isValidObjectId(id)) return formatResponse(false, null, "Invalid lease ID", 400);

  const lease = await prisma.propertyLease.findFirst({
    where: { id, companyId },
    include: { owner: true, deposits: true, inspections: true },
  });

  if (!lease) return formatResponse(false, null, "Lease not found", 404);
  return formatResponse(true, lease, "Lease fetched successfully", 200);
}

async function updateLease(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const id = context.params?.id;
  if (!isValidObjectId(id)) return formatResponse(false, null, "Invalid lease ID", 400);

  const existing = await prisma.propertyLease.findFirst({
    where: { id, companyId },
  });
  if (!existing) return formatResponse(false, null, "Lease not found", 404);

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    status,
    terms,
    documentUrl,
    noticeSubmittedAt,
    noticeMoveOutDate,
    terminationReason,
  } = body;

  const updateData: Record<string, any> = {};
  if (status !== undefined) {
    updateData.status = status;
    if (status === "TERMINATED") {
      updateData.terminatedAt = new Date();
    }
  }
  if (terms !== undefined) updateData.terms = terms;
  if (documentUrl !== undefined) updateData.documentUrl = documentUrl;
  if (noticeSubmittedAt !== undefined) updateData.noticeSubmittedAt = new Date(noticeSubmittedAt);
  if (noticeMoveOutDate !== undefined) updateData.noticeMoveOutDate = new Date(noticeMoveOutDate);
  if (terminationReason !== undefined) updateData.terminationReason = terminationReason;

  const updated = await prisma.$transaction(async (tx) => {
    const lease = await tx.propertyLease.update({
      where: { id },
      data: updateData,
    });

    if (status === "TERMINATED" || status === "EXPIRED") {
      const [otherActiveLeases, activeAllocations] = await Promise.all([
        tx.propertyLease.count({
          where: {
            roomId: existing.roomId,
            id: { not: id },
            status: { in: ["ACTIVE", "EXPIRING_SOON"] },
          },
        }),
        tx.hostelAllocation.count({
          where: { roomId: existing.roomId, status: "ACTIVE" },
        }),
      ]);
      if (otherActiveLeases === 0 && activeAllocations === 0) {
        await tx.hostelRoom.update({
          where: { id: existing.roomId },
          data: { isAvailable: true },
        });
      }
    } else if (status === "ACTIVE" || status === "EXPIRING_SOON") {
      await tx.hostelRoom.update({
        where: { id: existing.roomId },
        data: { isAvailable: false },
      });
    }

    return lease;
  });

  return formatResponse(true, updated, "Lease updated successfully", 200);
}

// POST /api/admin/property/leases/[id] -> Non-destructive Lease Renewal
async function renewLease(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const id = context.params?.id;
  if (!isValidObjectId(id)) return formatResponse(false, null, "Invalid lease ID", 400);

  const existing = await prisma.propertyLease.findFirst({
    where: { id, companyId },
  });
  if (!existing) return formatResponse(false, null, "Lease not found", 404);

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const newStart = body.startDate ? new Date(body.startDate) : new Date(existing.endDate);
  const newEnd = body.endDate
    ? new Date(body.endDate)
    : new Date(new Date(newStart).setFullYear(newStart.getFullYear() + 1));

  if (newEnd <= newStart) {
    return formatResponse(false, null, "Renewal endDate must be after startDate", 400);
  }

  const escalatedRent =
    body.rentAmount !== undefined
      ? Number(body.rentAmount)
      : existing.rentAmount * (1 + (existing.escalationRate || 0) / 100);

  const renewed = await prisma.$transaction(async (tx) => {
    await tx.propertyLease.update({
      where: { id },
      data: { status: "RENEWED" },
    });

    return tx.propertyLease.create({
      data: {
        companyId,
        leaseNumber: `LSE-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`,
        blockId: existing.blockId,
        roomId: existing.roomId,
        hostelMemberId: existing.hostelMemberId,
        ownerId: existing.ownerId,
        previousLeaseId: existing.id,
        status: "ACTIVE",
        startDate: newStart,
        endDate: newEnd,
        rentAmount: Math.round(escalatedRent * 100) / 100,
        depositAmount: existing.depositAmount,
        currency: existing.currency,
        paymentFrequency: body.paymentFrequency || existing.paymentFrequency,
        dueDay: existing.dueDay,
        gracePeriodDays: existing.gracePeriodDays,
        escalationRate: existing.escalationRate,
        noticePeriodDays: existing.noticePeriodDays,
        terms: body.terms ?? existing.terms,
      },
    });
  });

  return formatResponse(true, renewed, "Lease renewed successfully (history preserved)", 201);
}

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
export const GET = withApiHandler(getLeaseById, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
export const PATCH = withApiHandler(updateLease, { ...handlerOptions, requiredPermissions: ["property.manage"] });
export const POST = withApiHandler(renewLease, { ...handlerOptions, requiredPermissions: ["property.manage"] });
