import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { OrderStatus, Prisma } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";

async function handlePutOrderItem(req: Request, context: any) {
  const { id: orderId, itemId: orderItemId } = await (context.params || context);
  if (!isValidObjectId(orderId) || !isValidObjectId(orderItemId)) {
    return formatResponse(false, null, "Invalid ID format", 400);
  }
  const { searchParams } = new URL(req.url);
  const riderId = searchParams.get("riderId");
  const status = searchParams.get("status") as OrderStatus;

  if (!orderItemId || !status) {
    return formatResponse(false, null, "Missing status or item ID.", 400);
  }

  try {
    const isSuperAdmin = String(context.user?.role || "").toUpperCase() === "SUPER_ADMIN";
    const existingItem = await prisma.orderItem.findUnique({
      where: { id: orderItemId },
      select: {
        id: true,
        orderId: true,
        order: { select: { companyId: true } },
      },
    });

    if (!existingItem || existingItem.orderId !== orderId) {
      return formatResponse(false, null, "Order item not found.", 404);
    }

    if (!isSuperAdmin && (!context.companyId || existingItem.order?.companyId !== context.companyId)) {
      return formatResponse(false, null, "Access denied: Order belongs to another company.", 403);
    }

    const updatedItem = await prisma.orderItem.update({
      where: { id: orderItemId },
      data: {
        ...(riderId && { riderId }),
        order: { update: { status } },
      },
    });

    const scopedCompanyId = existingItem.order?.companyId || context.companyId;
    if (scopedCompanyId) {
      await cacheDel(`tenant:${scopedCompanyId}:orders:*`);
      await cacheDel(`admin:orders:*`);
    }

    return formatResponse(true, updatedItem, "Update successful", 200);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return formatResponse(false, null, "Record not found.", 404);
    }
    throw error;
  }
}

export const PUT = withApiHandler(handlePutOrderItem, {
  requireAuth: true,
  requireTenant: true, requiredPermissions: ["orders.process"], companyRecords: { id: "customerOrder", orderId: "customerOrder", orderItemId: "orderItem" },
});
