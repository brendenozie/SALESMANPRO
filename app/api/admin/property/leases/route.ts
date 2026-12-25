import { findForeignLink } from "@/lib/auth/tenantRecords";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { createLease } from "@/lib/properties/tenancies";
import { PropertyError } from "@/lib/properties/units";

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

async function addLease(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);
  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  if (!isValidObjectId(body.roomId) || !isValidObjectId(body.hostelMemberId) || !body.startDate || !body.endDate || body.rentAmount === undefined) {
    return formatResponse(false, null, "Choose the unit, the tenant, the dates and the rent", 400);
  }
  if (await findForeignLink(companyId, { propertyOwner: body.ownerId })) return formatResponse(false, null, "A selected record was not found for this company", 404);
  try {
    return formatResponse(true, await createLease(companyId, body), "Lease created successfully", 201);
  } catch (error) {
    if (error instanceof PropertyError) return formatResponse(false, null, error.message, error.status);
    throw error;
  }
}

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
export const GET = withApiHandler(getLeases, { ...handlerOptions, requiredPermissions: ["property.manage", "finance.view"] });
export const POST = withApiHandler(addLease, { ...handlerOptions, requiredPermissions: ["property.manage"] });
