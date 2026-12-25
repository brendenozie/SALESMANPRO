import { CONSUMER_CONTACT, flattenConsumer, withTenantNames } from "@/lib/properties/tenants";
import { checkOut, occupy, residentFor, tenantCandidates, withoutUnit } from "@/lib/properties/tenancies";
import { PropertyError, syncUnit } from "@/lib/properties/units";
import { runBalanceTransaction } from "@/lib/payments/ledgerService";
import { findForeignLink } from "@/lib/auth/tenantRecords";
import { buildTenantCacheKey, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getAllocateCandidates(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

    const { searchParams } = new URL(req.url);
    const query = searchParams.get("q") || "";

    const cacheKey = buildTenantCacheKey(companyId, "allocate", { query });
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

  const consumers = await prisma.consumer.findMany({
          where: {
            AND: [await withoutUnit(companyId)],
            OR: [
              { user: { is: { name: { contains: query, mode: "insensitive" } } } },
              { user: { is: { email: { contains: query, mode: "insensitive" } } } },
              { user: { is: { phone: { contains: query, mode: "insensitive" } } } },
            ],
      },
      ...CONSUMER_CONTACT,
      take: 10,
    });

  const students = await prisma.student.findMany({
          where: {
            companyId,
            OR: [
              { firstName: { contains: query, mode: "insensitive" } },
              { lastName: { contains: query, mode: "insensitive" } },
              { admissionNumber: { contains: query, mode: "insensitive" } },
            ],
            AND: [{ OR: [{ hostelMember: { is: null } }, { hostelMember: { is: { hostelAllocations: { none: { status: "ACTIVE" } } } } }] }],
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        admissionNumber: true,
        user: { select: { name: true } },
      },
      take: 10,
    });

    const candidates = [
      ...consumers.map(flattenConsumer).filter((c): c is NonNullable<typeof c> => Boolean(c)).map((c) => ({
        id: c.id,
        consumerId: c.id,
        name: c.name || "Customer",
        email: c.email,
        phone: c.phone,
        type: "CONSUMER" as const,
      })),
      ...students.map((s) => ({
        id: s.id,
        studentId: s.id,
        name: `${s.firstName} ${s.lastName}`,
        admissionNumber: s.admissionNumber,
        type: "STUDENT" as const,
      })),
    ];

    try {
      if (candidates.length > 0) {
        await cacheSet(cacheKey, candidates, 60);
      }
    } catch (e) { }

  return formatResponse(true, candidates, "Candidates fetched successfully", 200);
}

async function createAllocation(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const { roomId, consumerId, studentId, educatorId, endDate } = parsed_body.data as any;

  const people = { consumerId, studentId, educatorId };
  if (Object.values(people).filter(Boolean).length !== 1) return formatResponse(false, null, "Choose one person to move in", 400);
  if (!isValidObjectId(roomId)) return formatResponse(false, null, "Valid roomId is required", 400);
  const foreign = await findForeignLink(companyId, { student: studentId, educator: educatorId });
  const customer = !consumerId || (isValidObjectId(consumerId) && (await prisma.consumer.count({ where: { AND: [{ id: consumerId }, await tenantCandidates(companyId)] } })) > 0);
  if (foreign || !customer) return formatResponse(false, null, "A selected record was not found for this company", 404);

  try {
    const created = await runBalanceTransaction(async (tx) => {
      const member = consumerId
        ? await residentFor(tx, companyId, consumerId)
        : await tx.hostelMember.upsert({
            where: studentId ? { studentId } : { educatorId },
            update: { status: "ACTIVE" },
            create: { companyId, ...(studentId ? { studentId, memberId: studentId } : { educatorId, memberId: educatorId }) },
          });
      const already = await tx.hostelAllocation.count({ where: { hostelMemberId: member.id, status: "ACTIVE" } });
      if (already) throw new PropertyError("This resident already has a unit", 409);
      return occupy(tx, companyId, roomId, member.id, { endDate: endDate ? new Date(endDate) : null });
    });
    await syncUnit(companyId, roomId);
    const result = await prisma.hostelAllocation.findUnique({
      where: { id: created.id },
      include: { room: { include: { block: true } }, hostelMember: { include: { consumer: CONSUMER_CONTACT, student: true, educator: true } } },
    });
    return formatResponse(true, result && withTenantNames(result), "Allocation created successfully", 201);
  } catch (error) {
    if (error instanceof PropertyError) return formatResponse(false, null, error.message, error.status);
    throw error;
  }
}

async function checkoutAllocation(req: Request, context: HandlerContext) {
  if (!context.companyId) return formatResponse(false, null, "Tenant context is required", 403);
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const { allocationId } = parsed_body.data as any;
  if (!isValidObjectId(allocationId)) return formatResponse(false, null, "Valid Allocation ID is required", 400);
  try {
    return formatResponse(true, await checkOut(context.companyId, { allocationId }), "Resident checked out successfully", 200);
  } catch (error) {
    if (error instanceof PropertyError) return formatResponse(false, null, error.message, error.status);
    throw error;
  }
}

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
export const GET = withApiHandler(getAllocateCandidates, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
export const POST = withApiHandler(createAllocation, { ...handlerOptions, requiredPermissions: ["property.manage"] });
export const PATCH = withApiHandler(checkoutAllocation, { ...handlerOptions, requiredPermissions: ["property.manage"] });
