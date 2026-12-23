import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

export const GET = withApiHandler(
  async (_req, context) => {
    const companyId = context.companyId;
    const consumerId = context.params?.consumerId as string;

    if (!companyId) {
      return formatResponse(false, null, "Authorized companyId required", 403);
    }
    if (!consumerId || !/^[0-9a-fA-F]{24}$/.test(consumerId)) {
      return formatResponse(false, null, "Valid consumerId required", 400);
    }

    const consumer = await prisma.consumer.findFirst({
      where: { id: consumerId, companyId },
      select: {
        id: true,
        userId: true,
        notes: true,
        user: { select: { name: true, email: true, phone: true } },
      },
    });

    if (!consumer) {
      return formatResponse(false, null, "Client not found", 404);
    }

    const [bookings, customerPackages, invoices, quotations] = await Promise.all([
      prisma.serviceBooking
        .findMany({
          where: {
            companyId,
            OR: [
              { consumerId },
              ...(consumer.user?.phone ? [{ customerPhone: consumer.user.phone }] : []),
            ],
          },
          orderBy: { bookingDate: "desc" },
          take: 50,
          select: {
            id: true,
            bookingDate: true,
            startTime: true,
            endTime: true,
            status: true,
            paymentStatus: true,
            notes: true,
            marketplaceListing: { select: { name: true } },
            assignedStaff: { select: { user: { select: { name: true } } } },
          },
        })
        .catch(() => []),
      prisma.customerPackage
        .findMany({
          where: {
            companyId,
            OR: [
              { consumerId },
              ...(consumer.userId ? [{ userId: consumer.userId }] : []),
              ...(consumer.user?.email ? [{ customerEmail: consumer.user.email }] : []),
            ],
          },
          orderBy: { createdAt: "desc" },
          take: 25,
          select: {
            id: true,
            packageName: true,
            status: true,
            currency: true,
            totalPaid: true,
            expiresAt: true,
            entitlements: {
              select: {
                id: true,
                title: true,
                totalUnits: true,
                usedUnits: true,
                remainingUnits: true,
                status: true,
              },
            },
          },
        })
        .catch(() => []),
      prisma.invoice
        .findMany({
          where: { companyId, consumerId },
          orderBy: { issueDate: "desc" },
          take: 25,
          select: {
            id: true,
            invoiceNumber: true,
            amount: true,
            amountDue: true,
            currency: true,
            status: true,
            dueDate: true,
          },
        })
        .catch(() => []),
      prisma.quotation
        .findMany({
          where: { companyId, consumerId },
          orderBy: { issueDate: "desc" },
          take: 25,
          select: {
            id: true,
            quotationNumber: true,
            totalAmount: true,
            currency: true,
            status: true,
            issueDate: true,
          },
        })
        .catch(() => []),
    ]);

    return formatResponse(true, {
      consumerNotes: consumer.notes || "",
      bookings,
      packages: customerPackages,
      invoices,
      quotations,
    });
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.view"], companyRecords: { consumerId: "consumer" } }
);
