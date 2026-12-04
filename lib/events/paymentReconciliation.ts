import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";

export interface ReconcileEventPaymentParams {
  references: Array<string | null | undefined>;
  transactionId?: string | null;
  paymentMethod?: string | null;
  status: "PAID" | "FAILED" | "CANCELLED";
  paidAmount?: number | null;
}

export interface ReconcileEventPaymentResult {
  matched: boolean;
  updatedCount: number;
  status?: string;
  underpaid?: boolean;
  purchaseIds?: string[];
}

/**
 * Reconciles EventTicketPurchase records from payment gateway webhooks/callbacks.
 * Idempotent: already-PAID, REFUNDED, or CANCELLED purchases are not double-processed.
 * When transitioning from PENDING -> FAILED/CANCELLED, safely releases reserved ticket inventory
 * and cancels issued EventTicketAttendee passes.
 */
export async function reconcileEventTicketPayment(
  params: ReconcileEventPaymentParams,
): Promise<ReconcileEventPaymentResult> {
  const refs = Array.from(
    new Set(
      (params.references || [])
        .map((r) => (typeof r === "string" ? r.trim() : ""))
        .filter(Boolean),
    ),
  );

  if (refs.length === 0) {
    return { matched: false, updatedCount: 0 };
  }

  const orConditions: any[] = [
    { checkoutReference: { in: refs } },
    { transactionId: { in: refs } },
  ];
  const objectIds = refs.filter((r) => isValidObjectId(r));
  if (objectIds.length > 0) {
    orConditions.push({ id: { in: objectIds } });
  }

  const purchases = await prisma.eventTicketPurchase.findMany({
    where: { OR: orConditions },
    include: {
      ticket: { select: { id: true, quantitySold: true } },
    },
  });

  if (purchases.length === 0) {
    return { matched: false, updatedCount: 0 };
  }

  const pendingPurchases = purchases.filter((p) => p.paymentStatus === "PENDING");
  if (pendingPurchases.length === 0) {
    return {
      matched: true,
      updatedCount: 0,
      status: purchases[0].paymentStatus,
      purchaseIds: purchases.map((p) => p.id),
    };
  }

  if (params.status === "PAID") {
    const expectedTotal = pendingPurchases.reduce(
      (sum, p) => sum + Number(p.totalAmount || 0),
      0,
    );
    if (
      typeof params.paidAmount === "number" &&
      params.paidAmount > 0 &&
      expectedTotal > 0 &&
      params.paidAmount < expectedTotal - 1
    ) {
      return {
        matched: true,
        updatedCount: 0,
        underpaid: true,
        status: "PENDING",
        purchaseIds: pendingPurchases.map((p) => p.id),
      };
    }

    const updated = await prisma.eventTicketPurchase.updateMany({
      where: {
        id: { in: pendingPurchases.map((p) => p.id) },
        paymentStatus: "PENDING",
      },
      data: {
        paymentStatus: "PAID",
        ...(params.transactionId ? { transactionId: params.transactionId } : {}),
        ...(params.paymentMethod ? { paymentMethod: params.paymentMethod } : {}),
      },
    });

    return {
      matched: true,
      updatedCount: updated.count,
      status: "PAID",
      purchaseIds: pendingPurchases.map((p) => p.id),
    };
  }

  // FAILED or CANCELLED: release ticket inventory & cancel attendee passes atomically
  let updatedCount = 0;
  await prisma.$transaction(async (tx) => {
    for (const p of pendingPurchases) {
      const claim = await tx.eventTicketPurchase.updateMany({
        where: { id: p.id, paymentStatus: "PENDING" },
        data: {
          paymentStatus: params.status,
          ...(params.transactionId ? { transactionId: params.transactionId } : {}),
        },
      });

      if (claim.count > 0) {
        updatedCount++;
        if (p.ticketId) {
          const dec = Math.min(p.quantity, p.ticket?.quantitySold ?? p.quantity);
          if (dec > 0) {
            await tx.eventTicket.update({
              where: { id: p.ticketId },
              data: { quantitySold: { decrement: dec } },
            });
          }
        }
        await tx.eventTicketAttendee.updateMany({
          where: { purchaseId: p.id },
          data: { checkInStatus: "CANCELLED" },
        });
      }
    }
  });

  return {
    matched: true,
    updatedCount,
    status: params.status,
    purchaseIds: pendingPurchases.map((p) => p.id),
  };
}

/**
 * Releases expired PENDING online event ticket purchases (default > 30 minutes old)
 * so abandoned checkouts do not lock ticket inventory indefinitely.
 * Offline methods (cod, pickupatshop) are excluded from auto-expiration.
 */
export async function releaseExpiredPendingEventPurchases(params?: {
  maxAgeMinutes?: number;
  companyId?: string;
}): Promise<{ expiredCount: number; releasedTickets: number }> {
  const maxAgeMinutes = Math.max(5, params?.maxAgeMinutes ?? 30);
  const cutoff = new Date(Date.now() - maxAgeMinutes * 60_000);

  const expired = await prisma.eventTicketPurchase.findMany({
    where: {
      paymentStatus: "PENDING",
      createdAt: { lt: cutoff },
      paymentMethod: { notIn: ["cod", "pickupatshop"] },
      ...(params?.companyId
        ? { OR: [{ companyId: params.companyId }, { event: { companyId: params.companyId } }] }
        : {}),
    },
    include: {
      ticket: { select: { id: true, quantitySold: true } },
    },
    take: 50,
  });

  if (expired.length === 0) {
    return { expiredCount: 0, releasedTickets: 0 };
  }

  let expiredCount = 0;
  let releasedTickets = 0;

  for (const p of expired) {
    try {
      await prisma.$transaction(async (tx) => {
        const claim = await tx.eventTicketPurchase.updateMany({
          where: { id: p.id, paymentStatus: "PENDING" },
          data: { paymentStatus: "CANCELLED" },
        });

        if (claim.count > 0) {
          expiredCount++;
          if (p.ticketId) {
            const dec = Math.min(p.quantity, p.ticket?.quantitySold ?? p.quantity);
            if (dec > 0) {
              await tx.eventTicket.update({
                where: { id: p.ticketId },
                data: { quantitySold: { decrement: dec } },
              });
              releasedTickets += dec;
            }
          }
          await tx.eventTicketAttendee.updateMany({
            where: { purchaseId: p.id },
            data: { checkInStatus: "CANCELLED" },
          });
        }
      });
    } catch (err: any) {
      console.warn(`[EventPaymentReconciliation] Failed to expire purchase ${p.id}:`, err?.message || err);
    }
  }

  return { expiredCount, releasedTickets };
}
