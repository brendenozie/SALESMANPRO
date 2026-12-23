import { findForeignLink } from "@/lib/auth/tenantRecords";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getInspections(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const { searchParams } = new URL(req.url);
  const roomId = searchParams.get("roomId");
  const status = searchParams.get("status");

  const inspections = await prisma.propertyInspection.findMany({
    where: {
      companyId,
      ...(roomId && isValidObjectId(roomId) ? { roomId } : {}),
      ...(status ? { status: status as any } : {}),
    },
    include: {
      lease: { select: { id: true, leaseNumber: true } },
    },
    orderBy: { scheduledDate: "desc" },
    take: 200,
  });

  return formatResponse(true, inspections, "Inspections fetched successfully", 200);
}

async function createInspection(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    roomId,
    leaseId,
    type = "ROUTINE",
    scheduledDate,
    inspectorName,
    checklist,
    defects,
    photos = [],
    notes,
  } = body;

  if (!isValidObjectId(roomId) || !scheduledDate) {
    return formatResponse(false, null, "Valid roomId and scheduledDate are required", 400);
  }

  const room = await prisma.hostelRoom.findFirst({
    where: { id: roomId, block: { companyId } },
    select: { id: true, blockId: true },
  });
  if (!room) return formatResponse(false, null, "Unit not found for this tenant", 404);

  const foreign = await findForeignLink(companyId, { propertyLease: leaseId });
  if (foreign) return formatResponse(false, null, "A selected record was not found for this company", 404);
  const inspection = await prisma.propertyInspection.create({
    data: {
      companyId,
      blockId: room.blockId,
      roomId,
      ...(leaseId && isValidObjectId(leaseId) ? { leaseId } : {}),
      type,
      status: "SCHEDULED",
      scheduledDate: new Date(scheduledDate),
      inspectorName: inspectorName || context.user?.name || null,
      checklist: checklist ?? null,
      defects: defects ?? null,
      photos: Array.isArray(photos) ? photos : [],
      notes: notes || null,
    },
  });

  return formatResponse(true, inspection, "Inspection scheduled successfully", 201);
}

async function updateInspection(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { id, status, checklist, defects, photos, notes } = body;
  if (!isValidObjectId(id)) return formatResponse(false, null, "Valid inspection ID is required", 400);

  const existing = await prisma.propertyInspection.findFirst({ where: { id, companyId } });
  if (!existing) return formatResponse(false, null, "Inspection not found", 404);

  const updated = await prisma.propertyInspection.update({
    where: { id },
    data: {
      ...(status ? { status } : {}),
      ...(status === "COMPLETED" && !existing.completedDate ? { completedDate: new Date() } : {}),
      ...(checklist !== undefined ? { checklist } : {}),
      ...(defects !== undefined ? { defects } : {}),
      ...(photos !== undefined ? { photos } : {}),
      ...(notes !== undefined ? { notes } : {}),
    },
  });

  return formatResponse(true, updated, "Inspection updated successfully", 200);
}

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
export const GET = withApiHandler(getInspections, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
export const POST = withApiHandler(createInspection, { ...handlerOptions, requiredPermissions: ["property.manage"] });
export const PATCH = withApiHandler(updateInspection, { ...handlerOptions, requiredPermissions: ["property.manage"] });
