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

async function planOnOrder(companyId: string, orderId: string, planId: string) {
  if (!/^[0-9a-f]{24}$/i.test(planId)) return false;
  const [plan, order] = await Promise.all([
    prisma.membershipPlan.findFirst({ where: { id: planId, companyId }, select: { price: true } }),
    prisma.customerOrder.findUnique({ where: { id: orderId }, select: { totalFinalPrice: true, channelMetadata: true, items: { select: { marketplaceListingId: true, productId: true } } } }),
  ]);
  if (!plan || !order || Number(order.totalFinalPrice || 0) < plan.price - 1) return false;
  return JSON.stringify([order.items, order.channelMetadata]).includes(planId);
}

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
    });
    // An order keeps the customer record's id, or on older ones the account's own.
    const buyer = order?.consumerId ? await prisma.consumer.findFirst({ where: { id: order.consumerId }, select: { userId: true } }) : null;

      if (!order) {
        return formatResponse(false, null, "Order not found", 404);
      }

      const isStaff = canAccessDashboard(user) && (await resolveStaffCompany(user, order.companyId)).authorized;
      // Cash is only cash when someone at the gym took it.
      if (!isStaff && ["cash", "split"].includes(String(paymentOption || "").toLowerCase())) return formatResponse(false, null, "Pay cash at the desk.", 403);
      if (isStaff && order.companyId) {
        const tenant = await resolveAuthorizedCompany(user, order.companyId);
        if (!tenant.authorized) {
          return formatResponse(false, null, tenant.error || "Forbidden", tenant.status || 403);
        }
      } else if (buyer?.userId !== user.id && order.consumerId !== user.id) {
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
    // The plan must be what this order bought. Naming a dearer one here used to be enough to get it.
    const boughtPlan = isVerifiedPaid && planId && refreshedOrder?.companyId ? await planOnOrder(refreshedOrder.companyId, order.id, String(planId)) : false;
    if (boughtPlan && refreshedOrder?.companyId && refreshedOrder?.consumerId) {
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
