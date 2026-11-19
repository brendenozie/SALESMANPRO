import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/credits/transactions/route.ts
 *
 * GET /api/ai/credits/transactions
 * Returns paginated immutable credit ledger transactions for the tenant.
 */

import { NextResponse } from "next/server";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { creditLedger } from "@/lib/ai/creditLedger";

import { clampLimit } from "@/lib/api/pagination";
export async function GET(req: Request) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const { searchParams } = new URL(req.url);

    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = clampLimit(searchParams.get("limit"), 20, 100);
    const type = searchParams.get("type") as any;

    const data = await creditLedger.getTransactions({
      companyId: auth.companyId,
      page,
      limit,
      type,
    });

    return NextResponse.json({
      success: true,
      ...data,
    });
  } catch (error: any) {
    console.error("[GET_CREDIT_TRANSACTIONS_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch transactions" },
      { status: error.statusCode || 500 },
    );
  }
}
