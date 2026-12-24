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

  if (items.some((i: any) => !i?.productId || !Number.isInteger(Number(i.quantity)) || Number(i.quantity) < 1)) {
    return formatResponse(false, null, "Every item needs a product and a whole quantity", 400);
  }
  const listings = new Map(
    (await prisma.marketplaceListings.findMany({
      take: 500,
      where: { id: { in: items.map((i: any) => i.productId) }, companyId },
      select: { id: true, itemType: true, sellingPrice: true, finalPrice: true },
    })).map((l) => [l.id, l]),
  );
  if (items.some((i: any) => !listings.has(i.productId))) {
    return formatResponse(false, null, "Forbidden: One or more items do not belong to this clinic", 403);
  }
  // Prices are the clinic's own, whatever the caller sent.
  const priceOf = (i: any) => Number(listings.get(i.productId)!.finalPrice || listings.get(i.productId)!.sellingPrice || 0);
  const total = Math.round(items.reduce((sum: number, i: any) => sum + priceOf(i) * Number(i.quantity), 0) * 100) / 100;
  if (Number(amountPaid) + 0.01 < total) {
    return formatResponse(false, null, `The amount paid does not cover the total of ${total}`, 400);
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
      totalPrice: total,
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
          price: priceOf(item),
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
        amount: total,
        status: "COMPLETED",
        transactionId: `POS-${createdOrder.id}-${Date.now()}`,
      },
    });

    for (const item of items) {
      const listing = await tx.marketplaceListings.findUnique({ where: { id: item.productId }, select: { quantity: true } });
      if (String(listings.get(item.productId)!.itemType || "").toUpperCase() === "SERVICE") continue;
      if ((listing?.quantity ?? 0) < Number(item.quantity)) throw new Error("INSUFFICIENT_STOCK");
      await tx.marketplaceListings.update({ where: { id: item.productId }, data: { quantity: { decrement: Number(item.quantity) } } });
    }

    return createdOrder;
  }).catch((error) => {
    if (error?.message === "INSUFFICIENT_STOCK") return null;
    throw error;
  });
  if (!newOrder) return formatResponse(false, null, "There is not enough stock for this sale", 409);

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
