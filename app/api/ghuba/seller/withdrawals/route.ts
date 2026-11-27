import { NextRequest, NextResponse } from "next/server";
import { verifyAuth } from "@/lib/verifyAuth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import prisma from "@/server/db/prismadb";
import {
  getOrCreateStoreSettlementBalance,
  requestStoreWithdrawal,
} from "@/lib/payments/ledgerService";
import { NotificationService } from "@/lib/notifications/notificationService";
import { PayoutMethod } from "@prisma/client";

export const dynamic = "force-dynamic";

async function resolveSellerCompany(userId: string, companyId?: string | null) {
  return prisma.company.findFirst({
    where: {
      OR: [
        { userId },
        ...(companyId ? [{ id: companyId }] : []),
      ],
    },
    select: { id: true, name: true, slug: true },
    orderBy: { createdAt: "desc" },
  });
}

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

    const company = await resolveSellerCompany(auth.user.id, auth.user.companyId);
    if (!company) {
      return NextResponse.json({ success: false, error: "Seller store not found" }, { status: 404 });
    }

    const [balance, withdrawals, ledgerEntries] = await Promise.all([
      getOrCreateStoreSettlementBalance(company.id),
      prisma.withdrawalRequest.findMany({
        where: { companyId: company.id },
        orderBy: { createdAt: "desc" },
        take: 50,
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

    return NextResponse.json({
      success: true,
      company,
      balance,
      withdrawals,
      ledgerEntries,
    });
  } catch (error: any) {
    console.error("[GHUBA_SELLER_WITHDRAWALS_GET_ERROR]", error);
    return NextResponse.json({ success: false, error: "Failed to fetch withdrawal details" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await verifyAuth(req);
    if (!auth.success || !auth.user) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const company = await resolveSellerCompany(auth.user.id, auth.user.companyId);
    if (!company) {
      return NextResponse.json({ success: false, error: "Seller store not found" }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const { amount, payoutMethod, destinationDetails, notes } = body as Record<string, any>;

    const parsedAmount = Number(amount);
    if (!amount || isNaN(parsedAmount) || parsedAmount <= 0) {
      return NextResponse.json({ success: false, error: "A valid positive withdrawal amount is required" }, { status: 400 });
    }

    let resolvedMethod: PayoutMethod = PayoutMethod.MPESA_B2C;
    if (payoutMethod) {
      const upper = String(payoutMethod).toUpperCase();
      if (upper.includes("BANK")) resolvedMethod = PayoutMethod.BANK_TRANSFER;
      else if (upper.includes("PAYSTACK")) resolvedMethod = PayoutMethod.PAYSTACK_TRANSFER;
      else if (upper.includes("MANUAL")) resolvedMethod = PayoutMethod.MANUAL_EFT;
    }

    if (!destinationDetails || typeof destinationDetails !== "object") {
      return NextResponse.json(
        { success: false, error: "Payout destination details (phone or bank account) are required" },
        { status: 400 }
      );
    }

    if (resolvedMethod === PayoutMethod.MPESA_B2C && !String(destinationDetails.phone || "").trim()) {
      return NextResponse.json(
        { success: false, error: "A valid M-Pesa phone number is required for mobile payout" },
        { status: 400 }
      );
    }

    if (
      resolvedMethod === PayoutMethod.BANK_TRANSFER &&
      (!String(destinationDetails.accountNumber || "").trim() || !String(destinationDetails.bankName || "").trim())
    ) {
      return NextResponse.json(
        { success: false, error: "Bank name and account number are required for bank transfer payout" },
        { status: 400 }
      );
    }

    const result = await requestStoreWithdrawal({
      companyId: company.id,
      requestedById: auth.user.id,
      amount: parsedAmount,
      payoutMethod: resolvedMethod,
      destinationDetails,
      notes,
    });

    try {
      await NotificationService.publishEvent({
        title: "New Ghuba Settlement Disbursement Request",
        message: `${company.name} requested KES ${parsedAmount.toLocaleString("en-KE", {
          minimumFractionDigits: 2,
        })} via ${resolvedMethod}. Ref: ${result.withdrawal.reference}`,
        eventType: "WITHDRAWAL_REQUESTED",
        severity: "INFO",
        companyId: company.id,
        actionUrl: "/super-admin/payments?tab=withdrawals",
        resourceType: "WithdrawalRequest",
        resourceId: result.withdrawal.id,
        recipientPolicy: { type: "SUPER_ADMINS" },
      });
    } catch (notifErr) {
      console.warn("[GHUBA_WITHDRAWAL_NOTIFY_WARNING]", notifErr);
    }

    return NextResponse.json(
      {
        success: true,
        message: "Disbursement request submitted successfully",
        data: result,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("[GHUBA_SELLER_WITHDRAWAL_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to submit disbursement request" },
      { status: 400 }
    );
  }
}
