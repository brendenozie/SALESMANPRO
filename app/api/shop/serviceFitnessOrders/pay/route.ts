import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { processOrderPayment } from "@/lib/orders/processOrderPayment";
import { createConsumerMembership } from "@/server/services/fitnessService";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { canAccessDashboard } from "@/lib/auth/authorization";
import { resolveStaffCompany } from "@/lib/rbac/requireStaffOf";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const storefrontPayloadSchema = z.object({}).passthrough();
export const POST = withApiHandler(
  async (req, { user }) => {
    if (!user) {
      return formatResponse(false, null, "Unauthorized", 401);
    }

    const parsedBody = await parseJsonBody(req, storefrontPayloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const { orderId, paymentOption, email, phone, mpesaPhone, paymentData, planId } = body;

    if (!orderId) {
      return formatResponse(false, null, "orderId is required", 400);
    }

    const order = await prisma.customerOrder.findUnique({
      where: { id: orderId },
      include: { consumer: { select: { id: true, userId: true } } },
    });

      if (!order) {
        return formatResponse(false, null, "Order not found", 404);
      }

      const isStaff = canAccessDashboard(user) && (await resolveStaffCompany(user, order.companyId)).authorized;
      if (isStaff && order.companyId) {
        const tenant = await resolveAuthorizedCompany(user, order.companyId);
        if (!tenant.authorized) {
          return formatResponse(false, null, tenant.error || "Forbidden", tenant.status || 403);
        }
      } else if (order.consumer?.userId !== user.id) {
        return formatResponse(false, null, "Forbidden: You do not own this order", 403);
      }

      const paymentResult = await processOrderPayment({
        order,
        companyId: order.companyId,
        paymentOption: paymentOption || "mpesa",
        email: email || user.email || "",
        phone: phone || user.phone || "",
        mpesaPhone,
        paymentData,
      });

    // Re-fetch authoritative order status after payment processing
    const refreshedOrder = await prisma.customerOrder.findUnique({
      where: { id: order.id },
      select: { id: true, paymentStatus: true, status: true, companyId: true, consumerId: true },
    });

    const isVerifiedPaid =
      refreshedOrder?.paymentStatus === "COMPLETED" || refreshedOrder?.status === "PAID";

    let activatedMembership = null;
    if (isVerifiedPaid && planId && refreshedOrder?.companyId && refreshedOrder?.consumerId) {
      const existingForOrder = await prisma.fitnessMembership.findFirst({
        where: { orderId: refreshedOrder.id },
      });
      if (!existingForOrder) {
        activatedMembership = await createConsumerMembership(refreshedOrder.companyId, {
          consumerId: refreshedOrder.consumerId,
          planId,
          orderId: refreshedOrder.id,
          notes: `Activated via verified order ${refreshedOrder.id}`,
        });
      } else {
        activatedMembership = existingForOrder;
      }
    }

    return formatResponse(
      true,
      {
        orderId: order.id,
        paymentStatus: refreshedOrder?.paymentStatus || "PENDING",
        verified: isVerifiedPaid,
        payment: paymentResult,
        membership: activatedMembership,
      },
      isVerifiedPaid ? "Payment verified and fulfilled" : "Payment initiated; awaiting verification",
      200
    );
  },
  { requireAuth: true, requireIdempotency: true }
);
