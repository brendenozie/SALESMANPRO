import { findForeignLink } from "@/lib/auth/tenantRecords";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function getExpenses(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const ownerId = searchParams.get("ownerId");

  const expenses = await prisma.propertyExpense.findMany({
    where: {
      companyId,
      ...(status ? { status: status as any } : {}),
      ...(ownerId && isValidObjectId(ownerId) ? { ownerId } : {}),
    },
    include: {
      owner: { select: { id: true, name: true } },
    },
    orderBy: { incurredAt: "desc" },
    take: 200,
  });

  return formatResponse(true, expenses, "Expenses fetched successfully", 200);
}

async function createExpense(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const {
    category,
    description,
    amount,
    currency = "KES",
    blockId,
    roomId,
    maintenanceId,
    ownerId,
    vendorName,
    receiptUrl,
    incurredAt,
  } = body;

  if (!category || !description || amount === undefined || Number(amount) <= 0) {
    return formatResponse(false, null, "category, description, and positive amount are required", 400);
  }

  const foreign = await findForeignLink(companyId, {
    hostelBlock: blockId,
    hostelRoom: roomId,
    hostelMaintenanceRequest: maintenanceId,
    propertyOwner: ownerId,
  });
  if (foreign) return formatResponse(false, null, "A selected record was not found for this company", 404);

  const expense = await prisma.propertyExpense.create({
    data: {
      companyId,
      category,
      description,
      amount: Number(amount),
      currency,
      ...(blockId && isValidObjectId(blockId) ? { blockId } : {}),
      ...(roomId && isValidObjectId(roomId) ? { roomId } : {}),
      ...(maintenanceId && isValidObjectId(maintenanceId) ? { maintenanceId } : {}),
      ...(ownerId && isValidObjectId(ownerId) ? { ownerId } : {}),
      vendorName: vendorName || null,
      receiptUrl: receiptUrl || null,
      incurredAt: incurredAt ? new Date(incurredAt) : new Date(),
      status: "PENDING",
    },
  });

  return formatResponse(true, expense, "Expense recorded successfully", 201);
}

async function updateExpense(req: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) return formatResponse(false, null, "Tenant context is required", 403);

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { id, status } = body;
  if (!isValidObjectId(id)) return formatResponse(false, null, "Valid expense ID is required", 400);

  const existing = await prisma.propertyExpense.findFirst({ where: { id, companyId } });
  if (!existing) return formatResponse(false, null, "Expense not found", 404);

  const updated = await prisma.propertyExpense.update({
    where: { id },
    data: {
      ...(status ? { status } : {}),
      ...(status === "APPROVED" && context.user?.id ? { approvedById: context.user.id } : {}),
    },
  });

  return formatResponse(true, updated, "Expense updated successfully", 200);
}

const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
export const GET = withApiHandler(getExpenses, { ...handlerOptions, requiredPermissions: ["property.manage", "finance.view"] });
export const POST = withApiHandler(createExpense, { ...handlerOptions, requiredPermissions: ["property.manage", "finance.transactions"] });
export const PATCH = withApiHandler(updateExpense, { ...handlerOptions, requiredPermissions: ["property.manage", "finance.transactions"] });
