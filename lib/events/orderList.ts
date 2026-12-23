/** Ticket orders as the store's staff see them. Used by the orders page and its API. */
import prisma from "@/server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";

export async function listEventOrders(
  companyId: string,
  { eventId, status, search }: { eventId?: string | null; status?: string | null; search?: string | null } = {},
) {
  const whereClause: any = {
    event: { companyId },
  };

  if (eventId) {
    whereClause.eventId = eventId;
  }

  if (status) {
    if (status === "COMPLETED") {
      whereClause.paymentStatus = "PAID";
    } else if (status === "REFUND_REQUESTED") {
      whereClause.paymentStatus = "PAID";
      whereClause.refundRequestedAt = { gt: new Date(0) };
    } else {
      whereClause.paymentStatus = status;
    }
  }

  if (search && search.trim()) {
    const term = search.trim();
    whereClause.AND = [
      {
        OR: [
          { checkoutReference: { contains: term, mode: "insensitive" } },
          { transactionId: { contains: term, mode: "insensitive" } },
          { buyerPhone: { contains: term } },
          ...(isValidObjectId(term) ? [{ id: term }] : []),
          { buyerName: { contains: term, mode: "insensitive" } },
          { buyerEmail: { contains: term, mode: "insensitive" } },
          { event: { title: { contains: term, mode: "insensitive" } } },
        ],
      },
    ];
  }

  const purchases = await prisma.eventTicketPurchase.findMany({
    where: whereClause,
    include: {
      event: {
        select: {
          id: true,
          title: true,
          startDateTime: true,
          location: true,
          companyId: true,
        },
      },
      ticket: {
        select: {
          id: true,
          name: true,
          ticketType: true,
          price: true,
        },
      },
      attendees: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          ticketCode: true,
          checkInStatus: true,
          checkedInAt: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
    take: 200,
  });

  const orders = purchases.map((p) => {
    // Map status for UI compatibility
    const uiStatus = p.paymentStatus === "PAID" ? "COMPLETED" : p.paymentStatus;
    const messages = (Array.isArray(p.customerUpdates) ? p.customerUpdates : []) as any[];

    return {
      id: p.id,
      eventId: p.eventId,
      eventTitle: p.event?.title || "Event",
      eventDate: p.event?.startDateTime?.toISOString() || null,
      eventLocation: p.event?.location || null,
      userId: p.buyerId || "",
      customerName: p.buyerName || "Guest Customer",
      customerEmail: p.buyerEmail || "",
      customerPhone: p.buyerPhone || "",
      totalPrice: p.totalAmount,
      status: uiStatus,
      rawStatus: p.paymentStatus,
      createdAt: p.createdAt.toISOString(),
      paymentMethod: p.paymentMethod || "Online",
      paymentTransactionId: p.transactionId || null,
      checkoutReference: p.checkoutReference,
      currency: p.currency,
      collectedBy: p.collectedBy,
      paidAt: p.paidAt?.toISOString() || null,
      statusReason: p.statusReason,
      needsAttention: p.needsAttention,
      refundRequestedAt: p.refundRequestedAt?.toISOString() || null,
      refundReason: p.refundReason,
      refundedAt: p.refundedAt?.toISOString() || null,
      refundedBy: p.refundedBy,
      cashierName: p.cashierName,
      messages: messages.map((m) => ({ event: m.event, status: m.status, channel: m.channel, at: m.sentAt || m.at, error: m.error })),
      ticketName: p.ticket?.name || "Standard Ticket",
      ticketType: p.ticket?.ticketType || "REGULAR",
      quantity: p.quantity,
      unitPrice: p.unitPrice,
      items: [
        {
          id: p.ticket?.id || p.id,
          name: p.ticket?.name || "Event Ticket",
          quantity: p.quantity,
          price: p.unitPrice,
          ticketType: p.ticket?.ticketType || "REGULAR",
        },
      ],
      attendees: p.attendees,
    };
  });
  return orders;
}
