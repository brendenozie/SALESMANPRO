import { findForeignLink, writableFields } from "@/lib/auth/tenantRecords";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getOwners(_req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const owners = await prisma.propertyOwner.findMany({
    where: { companyId },
    include: {
      leases: {
        where: { status: "ACTIVE" },
        select: { id: true, rentAmount: true, roomId: true },
      },
      expenses: {
        where: { status: { in: ["APPROVED", "PAID"] } },
        select: { id: true, amount: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  const enriched = owners.map((o) => {
    const monthlyExpectedRent = o.leases.reduce((sum, l) => sum + l.rentAmount, 0);
    const totalExpenses = o.expenses.reduce((sum, e) => sum + e.amount, 0);
    const managementFee = (monthlyExpectedRent * (o.managementFeePercent || 0)) / 100;
    return {
      ...o,
      activeLeasesCount: o.leases.length,
      monthlyExpectedRent,
      totalExpenses,
      estimatedManagementFee: managementFee,
      netProjectedIncome: monthlyExpectedRent - managementFee - totalExpenses,
    };
  });

  return formatResponse(true, enriched, "Property owners fetched successfully", 200);
}

async function createOwner(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    name,
    email,
    phone,
    userId,
    ownerType = "INDIVIDUAL",
    payoutMethod,
    payoutAccount,
    managementFeePercent = 10,
    taxPin,
    notes,
  } = body;

  if (!name || !String(name).trim()) {
    return formatResponse(false, null, "Owner name is required", 400);
  }

  const foreign = await findForeignLink(companyId, { user: userId });
  if (foreign) return formatResponse(false, null, "A selected record was not found for this company", 404);
  const owner = await prisma.propertyOwner.create({
    data: {
      companyId,
      ...(userId && isValidObjectId(userId) ? { userId } : {}),
      name: String(name).trim(),
      email: email || null,
      phone: phone || null,
      ownerType,
      payoutMethod: payoutMethod || null,
      payoutAccount: payoutAccount || null,
      managementFeePercent: Number(managementFeePercent) || 0,
      taxPin: taxPin || null,
      notes: notes || null,
    },
  });

  return formatResponse(true, owner, "Property owner created successfully", 201);
}

async function updateOwner(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { id, ...fields } = body;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Valid owner ID is required", 400);
  }

  const existing = await prisma.propertyOwner.findFirst({
    where: { id, companyId },
    select: { id: true },
  });
  if (!existing) {
    return formatResponse(false, null, "Property owner not found", 404);
  }

  const safeFields = writableFields("propertyOwner", fields);
  const updated = await prisma.propertyOwner.update({
    where: { id },
    data: safeFields,
  });

  return formatResponse(true, updated, "Property owner updated successfully", 200);
}

async function deleteOwner(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Valid owner ID is required", 400);
  }

  const existing = await prisma.propertyOwner.findFirst({
    where: { id: id!, companyId },
    include: { leases: { where: { status: "ACTIVE" }, select: { id: true } } },
  });
  if (!existing) {
    return formatResponse(false, null, "Property owner not found", 404);
  }
  if (existing.leases.length > 0) {
    return formatResponse(false, null, "Cannot delete owner with active leases", 400);
  }

  await prisma.propertyOwner.delete({ where: { id: id! } });
  return formatResponse(true, null, "Property owner deleted successfully", 200);
}

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
export const GET = withApiHandler(getOwners, { ...handlerOptions, requiredPermissions: ["property.view", "property.manage"] });
export const POST = withApiHandler(createOwner, { ...handlerOptions, requiredPermissions: ["property.manage"] });
export const PATCH = withApiHandler(updateOwner, { ...handlerOptions, requiredPermissions: ["property.manage"] });
export const DELETE = withApiHandler(deleteOwner, { ...handlerOptions, requiredPermissions: ["property.manage"] });
