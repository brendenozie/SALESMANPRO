/**
 * app/api/ads/wallet/route.ts
 *
 * Ad Wallet & Financial Ledger Endpoint.
 * Strictly separates KES Advertising Funds from AI Credits.
 */

import { NextRequest, NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { AdBudgetService } from "@/lib/ads/adBudgetService";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const { searchParams } = new URL(req.url);
    const queryCompanyId = searchParams.get("companyId");

    let targetCompanyId = auth.companyId;
    if (auth.role === "SUPER_ADMIN") {
      targetCompanyId = queryCompanyId || undefined;
    }

    const wallet = await AdBudgetService.getOrCreateWallet(targetCompanyId);

    return NextResponse.json({
      success: true,
      wallet: {
        id: wallet.id,
        companyId: wallet.companyId,
        balanceKES: wallet.balance,
        currency: wallet.currency,
        transactions: (wallet as any).transactions || [],
      },
    });
  } catch (error: any) {
    console.error("[ADS_WALLET_GET_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch ad wallet" },
      { status: error.statusCode || 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const parsed_body = await parseJsonBody(req, requestPayloadSchema);
    if (!parsed_body.success) return parsed_body.response;
    const body = parsed_body.data as any;
    const { amountKES, paymentReference, paymentGateway = "MPESA", description } = body;

    if (!amountKES || Number(amountKES) <= 0) {
      return NextResponse.json(
        { success: false, error: "Valid amount in KES is required." },
        { status: 400 },
      );
    }

    const ref = paymentReference || `MPE-AD-${Date.now().toString().slice(-8)}`;

    let targetCompanyId = auth.companyId;
    if (auth.role === "SUPER_ADMIN" && body.companyId) {
      targetCompanyId = body.companyId;
    }

    const result = await AdBudgetService.topUpWallet({
      companyId: targetCompanyId,
      amountKES: Number(amountKES),
      paymentReference: ref,
      paymentGateway,
      description,
    });

    return NextResponse.json({
      success: true,
      message: `Successfully funded Ad Wallet with KES ${Number(amountKES).toLocaleString()}.`,
      ...result,
    });
  } catch (error: any) {
    console.error("[ADS_WALLET_POST_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to top up ad wallet" },
      { status: error.statusCode || 500 },
    );
  }
}
