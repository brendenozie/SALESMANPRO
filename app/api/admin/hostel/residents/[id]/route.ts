import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
interface RouteParams {
  params: Promise<{ id: string }>;
}

// PUT /api/admin/hostel/residents/[id]
const updateResidentLogic = async (request: Request, context: any) => {
  const { id } = await (context.params || context);
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  const companyId = context.companyId;
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  if (!companyId) return formatResponse(false, null, "Company ID required.", 400);

  const existing = await prisma.hostelMember.findFirst({
    where: { id, companyId },
  });

  if (!existing) {
    return formatResponse(false, null, "Resident not found for this company", 404);
  }

  const updatedResident = await prisma.hostelMember.update({
    where: { id },
    data: {
      status: body.status || existing.status,
      accountBalance: body.accountBalance !== undefined ? parseFloat(body.accountBalance) : existing.accountBalance,
    },
    include: {
      student: { select: { firstName: true, lastName: true, admissionNumber: true } },
      educator: { include: { user: { select: { name: true } } } },
    }
  });

  try {
    await cacheDel(`tenant:${companyId}:residents:*`);
    await cacheDel(`admin:residents:*`);
  } catch (e) {
    console.error("Error deleting resident from cache:", e);
  }

  return formatResponse(true, updatedResident, "Resident record updated", 200);
};

export const PUT = withApiHandler(updateResidentLogic, { requireAuth: true, requiredPermissions: ["property.manage"] });

// DELETE /api/admin/hostel/residents/[id]
const deleteResidentLogic = async (request: Request, { params, companyId }: RouteParams & { companyId?: string }) => {
  const { id } = await params;
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(request.url);
  

  if (!companyId) return formatResponse(false, null, "Company ID required.", 400);

  const existing = await prisma.hostelMember.findFirst({
    where: { id, companyId },
  });

  if (!existing) {
    return formatResponse(false, null, "Resident not found for this company", 404);
  }

  // Also clean up allocations
  await prisma.hostelAllocation.deleteMany({
    where: { hostelMemberId: id },
  });

  await prisma.hostelMember.delete({
    where: { id },
  });

  try {
    await cacheDel(`tenant:${companyId}:residents:*`);
    await cacheDel(`admin:residents:*`);
  } catch (e) {
    console.error("Error deleting resident from cache:", e);
  }

  return formatResponse(true, null, "Resident removed from hostel", 200);
};

export const DELETE = withApiHandler(deleteResidentLogic, { requireAuth: true, requiredPermissions: ["property.manage"] });