import { findForeignLink } from "@/lib/auth/tenantRecords";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getLeases(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const roomId = searchParams.get("roomId");

  const leases = await prisma.propertyLease.findMany({
    where: {
      companyId,
      ...(status ? { status: status as any } : {}),
      ...(roomId && isValidObjectId(roomId) ? { roomId } : {}),
    },
    include: {
      owner: { select: { id: true, name: true, email: true, phone: true } },
      deposits: true,
      inspections: { select: { id: true, type: true, status: true, scheduledDate: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return formatResponse(true, leases, "Leases fetched successfully", 200);
}

async function createLease(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    roomId,
    hostelMemberId,
    ownerId,
    startDate,
    endDate,
    rentAmount,
    depositAmount = 0,
    currency = "KES",
    paymentFrequency = "MONTHLY",
    dueDay = 5,
    gracePeriodDays = 5,
    escalationRate = 0,
    noticePeriodDays = 30,
    terms,
    documentUrl,
    status = "ACTIVE",
  } = body;

  if (!isValidObjectId(roomId) || !isValidObjectId(hostelMemberId) || !startDate || !endDate || rentAmount === undefined) {
    return formatResponse(
      false,
      null,
      "Missing required fields: roomId, hostelMemberId, startDate, endDate, rentAmount",
      400
    );
  }

  const start = new Date(startDate);
  const end = new Date(endDate);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
    return formatResponse(false, null, "endDate must be after startDate", 400);
  }

  const foreign = await findForeignLink(companyId, { propertyOwner: ownerId });
  if (foreign) return formatResponse(false, null, "A selected record was not found for this company", 404);
  const [room, member] = await Promise.all([
    prisma.hostelRoom.findFirst({
      where: { id: roomId, block: { companyId } },
      select: { id: true, blockId: true },
    }),
    prisma.hostelMember.findFirst({
      where: { id: hostelMemberId, companyId },
      select: { id: true },
    }),
  ]);

  if (!room || !member) {
    return formatResponse(false, null, "Unit or tenant member not found for this tenant", 404);
  }

  const leaseNumber = `LSE-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

  const created = await prisma.$transaction(async (tx) => {
    const lease = await tx.propertyLease.create({
      data: {
        companyId,
        leaseNumber,
        blockId: room.blockId,
        roomId,
        hostelMemberId,
        ...(ownerId && isValidObjectId(ownerId) ? { ownerId } : {}),
        status,
        startDate: start,
        endDate: end,
        rentAmount: Number(rentAmount),
        depositAmount: Number(depositAmount) || 0,
        currency,
        paymentFrequency,
        dueDay: Number(dueDay) || 5,
        gracePeriodDays: Number(gracePeriodDays) || 5,
        escalationRate: Number(escalationRate) || 0,
        noticePeriodDays: Number(noticePeriodDays) || 30,
        terms: terms || null,
        documentUrl: documentUrl || null,
      },
    });

    if (status === "ACTIVE" || status === "EXPIRING_SOON") {
      await tx.hostelRoom.update({
        where: { id: roomId },
        data: { isAvailable: false },
      });
    }

    if (Number(depositAmount) > 0) {
      await tx.propertyDeposit.create({
        data: {
          companyId,
          leaseId: lease.id,
          hostelMemberId,
          amountHeld: Number(depositAmount),
          currency,
          status: "HELD",
        },
      });
    }

    return lease;
  });

  return formatResponse(true, created, "Lease created successfully", 201);
}

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
export const GET = withApiHandler(getLeases, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
export const POST = withApiHandler(createLease, { ...handlerOptions, requiredPermissions: ["property.manage"] });
