import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/verifyAuth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import prisma from "@/server/db/prismadb";
import { getOrCreateStoreSettlementBalance } from "@/lib/payments/ledgerService";
import { getStorePaymentMetrics } from "@/lib/payments/reportingService";
import { OrderChannel, PaymentStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const company = await prisma.company.findFirst({
      where: {
        OR: [
          { userId: auth.user.id },
          ...(auth.user.companyId ? [{ id: auth.user.companyId }] : []),
        ],
      },
      select: { id: true, name: true, slug: true, contactPhone: true, contactEmail: true },
      orderBy: { createdAt: "desc" },
    });

    if (!company) {
      return NextResponse.json({ success: false, error: "Seller store not found" }, { status: 404 });
    }

    const { searchParams } = new URL(req.url);
    const periodParam = searchParams.get("period") || "all";
    const period = (["today", "7days", "30days", "90days", "all"].includes(periodParam)
      ? periodParam
      : "all") as "today" | "7days" | "30days" | "90days" | "all";
    const channelFilter = (searchParams.get("channel") || "ALL").toUpperCase();
    const statusFilter = (searchParams.get("status") || "ALL").toUpperCase();

    const whereClause: any = { companyId: company.id };
    if (channelFilter === "GHUBA") {
      whereClause.channel = OrderChannel.GHUBA;
    } else if (channelFilter === "DIRECT") {
      whereClause.channel = { not: OrderChannel.GHUBA };
    }
    if (statusFilter !== "ALL" && Object.values(PaymentStatus).includes(statusFilter as PaymentStatus)) {
      whereClause.status = statusFilter as PaymentStatus;
    }

    const [balance, metrics, rawPayments, withdrawals, ledgerEntries] = await Promise.all([
      getOrCreateStoreSettlementBalance(company.id),
      getStorePaymentMetrics(company.id, { period }),
      prisma.payment.findMany({
        where: whereClause,
        orderBy: { createdAt: "desc" },
        take: 60,
        include: {
          order: {
            select: {
              id: true,
              trackingNumber: true,
              customerName: true,
              customerPhone: true,
              channel: true,
              orderSource: true,
            },
          },
        },
      }),
      prisma.withdrawalRequest.findMany({
        where: { companyId: company.id },
        orderBy: { createdAt: "desc" },
        take: 30,
        include: {
          requestedBy: { select: { id: true, name: true, email: true } },
          reviewedBy: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.transactionLedger.findMany({
        where: { companyId: company.id },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);

    const payments = rawPayments.map((p) => {
      const meta = p.metadata && typeof p.metadata === "object" ? (p.metadata as Record<string, any>) : {};
      const isGhubaDefault =
        p.channel === OrderChannel.GHUBA ||
        meta.ownership === "GHUBA_MANAGED" ||
        meta.credentialSource === "PLATFORM_DEFAULT";

      return {
        id: p.id,
        orderId: p.orderId,
        trackingNumber: p.order?.trackingNumber || p.internalReference || p.orderId.slice(-6),
        customerName: p.order?.customerName || "Customer",
        channel: p.channel,
        provider: p.provider,
        currency: p.currency,
        grossAmount: p.grossAmount || p.amount,
        feeAmount: p.feeAmount ?? 0,
        netAmount: p.netAmount ?? p.amount,
        status: p.status,
        settlementStatus: p.settlementStatus || "UNSETTLED",
        isGhubaDefault,
        transactionId: p.transactionId,
        providerTransactionId: p.providerTransactionId,
        paidAt: p.paidAt,
        createdAt: p.createdAt,
      };
    });

    return NextResponse.json({
      success: true,
      company,
      balance,
      metrics,
      payments,
      withdrawals,
      ledgerEntries,
    });
  } catch (error: any) {
    console.error("[GHUBA_SELLER_PAYMENTS_GET_ERROR]", error);
    return NextResponse.json({ success: false, error: "Failed to load store payments" }, { status: 500 });
  }
}
