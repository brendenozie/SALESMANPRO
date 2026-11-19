import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  HEALTHCARE_BILLING_ROLES,
  resolveAuthorizedHealthcareCompany,
} from "@/lib/healthcare/auth";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
async function handlePostTransaction(
  request: Request,
  context: { params?: { adminSlug?: string }; companyId?: string; user?: any },
) {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const { patientId, items, paymentMethod, amountPaid, notes, companyId: bodyCompanyId } = body;

  if (!items || !Array.isArray(items) || items.length === 0 || paymentMethod === undefined || amountPaid === undefined) {
    return formatResponse(
      false,
      null,
      "Missing required fields: items, paymentMethod, amountPaid",
      400,
    );
  }

  const resolved = await resolveAuthorizedHealthcareCompany(
    context.companyId,
    context.params?.adminSlug || bodyCompanyId,
    context.user?.role,
  );
  if (resolved.error) return resolved.error;
  const companyId = resolved.company.id;

  const productIds = items.map((i: any) => i.productId).filter(Boolean);
  if (productIds.length > 0) {
    const ownedListings = await prisma.marketplaceListings.findMany({
      take: 500,
      where: { id: { in: productIds }, companyId },
      select: { id: true },
    });
    const ownedSet = new Set(ownedListings.map((l) => l.id));
    for (const pid of productIds) {
      if (!ownedSet.has(pid)) {
        return formatResponse(
          false,
          null,
          "Forbidden: One or more items do not belong to this clinic",
          403,
        );
      }
    }
  }

  let consumer = null;
  if (patientId) {
    consumer = await prisma.consumer.findUnique({
      where: { userId: patientId },
      select: { id: true },
    });
  }

  const processorUserId = context.user?.id;
  if (!processorUserId) {
    return formatResponse(false, null, "Unauthorized: Missing operator identity", 401);
  }

  const newOrder = await prisma.$transaction(async (tx) => {
    const orderData: any = {
      companyId,
      totalPrice: Number(amountPaid),
      orderSource: "IN_PERSON",
      status: "COMPLETED",
      paymentOption: paymentMethod,
      name: patientId ? undefined : body.patientName || "Walk-in Customer",
      email: patientId ? undefined : body.patientEmail || "N/A",
      phone: patientId ? undefined : body.patientPhone || "N/A",
      notes,
      items: {
        create: items.map((item: any) => ({
          marketplaceListingId: item.productId,
          quantity: Number(item.quantity),
          price: Number(item.unitPrice),
          status: "COMPLETED",
        })),
      },
    };
    if (consumer) {
      orderData.consumerId = consumer.id;
    }

    const createdOrder = await tx.customerOrder.create({ data: orderData });

    await tx.payment.create({
      data: {
        userId: processorUserId,
        orderId: createdOrder.id,
        amount: Number(amountPaid),
        status: "COMPLETED",
        transactionId: `POS-${createdOrder.id}-${Date.now()}`,
      },
    });

    for (const item of items) {
      if (item.productId && item.quantity > 0) {
        await tx.marketplaceListings.update({
          where: { id: item.productId },
          data: {
            quantity: {
              decrement: Number(item.quantity),
            },
          },
        });
      }
    }

    return createdOrder;
  });

  const responseData = {
    message: "POS transaction processed successfully",
    orderId: newOrder.id,
    totalAmount: newOrder.totalPrice,
    status: newOrder.status,
    timestamp: newOrder.createdAt,
  };

  try {
    await cacheDel(`tenant:${companyId}:health-transactions:*`);
    await cacheDel(`admin:health-transactions:*`);
  } catch (e) {}

  return formatResponse(true, responseData, "Transaction successful", 201);
}

export const POST = withApiHandler(handlePostTransaction, {
  allowedRoles: HEALTHCARE_BILLING_ROLES,
});
