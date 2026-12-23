// app/api/admin/orders/[id]/route.ts
import { cacheDel } from "@/lib/cache";
import { retryOnConflict } from "@/lib/retryOnConflict";
import prisma from "@/server/db/prismadb";
import { OrderStatus } from "@prisma/client";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { applyRestaurantStatus } from "@/lib/restaurant/statusRequest";
import { OrderRefusedError } from "@/lib/restaurant/orderPolicies";
import { restoreOrderInventoryOnCancellation } from "@/lib/inventory/inventory-service";
import {
  deductRecipeInventoryForOrder,
  restoreRecipeInventoryForOrder,
} from "@/lib/pos/restaurantInventoryService";

import { isValidObjectId, resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
type RouteParams = { params: Promise<{ id: string }> };

async function handleUpdateWholeOrder(req: Request, context: any) {
  const { id: orderId } = await (context.params || context);
    if (!isValidObjectId(orderId)) {
      return formatResponse(false, null, "Invalid ID format", 400);
    }
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") as OrderStatus;
  const requestedCompanyId = context.companyId || context.user?.companyId || searchParams.get("companyId");
  const riderId = searchParams.get("riderId");

  const tenantScope = await resolveAuthorizedCompany(context.user, requestedCompanyId);
  if (!tenantScope.authorized || !tenantScope.companyId) {
    return formatResponse(false, null, tenantScope.error || "Forbidden", tenantScope.status || 403);
  }
  const companyId = tenantScope.companyId;

  if (!orderId || !status) {
    return formatResponse(
      false,
      null,
      "Missing orderId or status",
      400,
    );
  }

  try {
    const existingOrder = await prisma.customerOrder.findFirst({
      where: { id: orderId, companyId },
      select: { id: true, status: true, companyId: true },
    });

    if (!existingOrder) {
      return formatResponse(false, null, "Order not found for this tenant", 404);
    }

    if (await applyRestaurantStatus({ companyId, orderId, status, reason: searchParams.get("reason"), context })) {
      return formatResponse(true, await prisma.customerOrder.findUnique({ where: { id: orderId } }), "Order updated successfully", 200);
    }
    if (!(status in OrderStatus)) return formatResponse(false, null, "Unknown order status", 400);

    const result = await retryOnConflict(() => prisma.$transaction(async (tx) => {
      const updatedOrder = await tx.customerOrder.update({
        where: { id: orderId },
        data: { status: status },
      });

      await tx.orderItem.updateMany({
        where: {
          orderId: orderId,
          marketplaceListing: { companyId: companyId },
        },
        data: {
          status: status,
          ...(riderId && { riderId: riderId }),
        },
      });

      return updatedOrder;
    }));

    const nextStatusUpper = String(status).toUpperCase();
    if (["CONFIRMED", "PROCESSING", "PREPARING", "READY", "DELIVERED", "COMPLETED"].includes(nextStatusUpper)) {
      await deductRecipeInventoryForOrder(companyId, orderId, context.user?.name || "admin").catch((err) =>
        console.warn("[ADMIN_ORDER_DEDUCT_RECIPE_WARNING]", err)
      );
    }

    // If order transitioned to CANCELLED, restore deducted inventory & revoke package entitlements
    if (
      String(existingOrder?.status || "").toUpperCase() !== "CANCELLED" &&
      String(status).toUpperCase() === "CANCELLED"
    ) {
      await restoreOrderInventoryOnCancellation(orderId, companyId, "admin");
      await restoreRecipeInventoryForOrder(companyId, orderId, "admin").catch((err) =>
        console.warn("[ADMIN_ORDER_CANCEL_RECIPE_WARNING]", err)
      );
      try {
        const {
          restorePackageInventoryForOrder,
          revokeCustomerPackagesForOrder,
        } = await import("@/lib/packages/packageFulfilment");
        await restorePackageInventoryForOrder(orderId, companyId);
        await revokeCustomerPackagesForOrder(orderId, {
          reason: "Order cancelled by admin",
          isRefund: false,
        });
      } catch (pkgCancelErr) {
        console.warn("[ADMIN_ORDER_CANCEL_PACKAGE_WARNING]", pkgCancelErr);
      }
    }

    await cacheDel(`tenant:${companyId}:orders:*`);
    await cacheDel(`admin:orders:*`);

    return formatResponse(
      true,
      result,
      "Order and items updated successfully",
      200,
    );
  } catch (error) {
    if (error instanceof OrderRefusedError) return formatResponse(false, null, error.message, error.status);
    console.error("Update Error:", error);
    return formatResponse(false, null, "Failed to update order", 500);
  }
}

export const PUT = withApiHandler(handleUpdateWholeOrder, { requireAuth: true, requiredPermissions: ["orders.process", "orders.cancel"] });
