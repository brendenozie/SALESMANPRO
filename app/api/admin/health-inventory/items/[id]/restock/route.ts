import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_STAFF_ROLES,
  resolveAuthorizedHealthcareCompany,
} from "@/lib/healthcare/auth";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();

async function restockInventory(
  request: Request,
  context: { params: { adminSlug?: string; id: string }; companyId?: string; user?: any },
) {
  const { adminSlug, id } = context.params;
  if (!isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;

  const { quantityAdded, companyId: bodyCompanyId } = body;
  const resolved = await resolveAuthorizedHealthcareCompany(
    context.companyId,
    adminSlug || bodyCompanyId,
    context.user?.role,
  );
  if (resolved.error) return resolved.error;
  const companyId = resolved.company.id;

  const parsedQuantity = parseInt(quantityAdded, 10);
  if (isNaN(parsedQuantity) || parsedQuantity <= 0) {
    return formatResponse(false, null, "Quantity to add must be a positive number.", 400);
  }

  const inventoryItem = await prisma.inventoryItem.findUnique({
    where: { id, companyId },
    select: { id: true, quantity: true },
  });

  if (!inventoryItem) {
    return formatResponse(
      false,
      null,
      "Inventory item not found or not associated with this company.",
      404,
    );
  }

  const [updatedItem, logEntry] = await prisma.$transaction([
    prisma.inventoryItem.update({
      where: { id },
      data: {
        quantity: { increment: parsedQuantity },
        updatedAt: new Date(),
      },
    }),
    prisma.inventoryLog.create({
      data: {
        inventoryId: id,
        action: "RESTOCK",
        quantity: parsedQuantity,
        userId: context.user?.id,
      },
    }),
  ]);

  try {
    await cacheDel(`tenant:${companyId}:restock:*`);
    await cacheDel(`tenant:${companyId}:items:*`);
    await cacheDel(`tenant:${companyId}:health-inventory:*`);
    await cacheDel(`admin:restock:*`);
  } catch (e) {}

  return formatResponse(
    true,
    {
      message: `Successfully restocked ${parsedQuantity} units.`,
      newStock: updatedItem.quantity,
      logId: logEntry.id,
    },
    `Inventory item restocked successfully. New quantity: ${updatedItem.quantity}`,
    200,
  );
}

export const POST = withApiHandler(restockInventory, {
  requireAuth: true,
  allowedRoles: HEALTHCARE_STAFF_ROLES,
});
