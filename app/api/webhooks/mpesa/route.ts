import { NextRequest, NextResponse } from "next/server";
import {
  processMpesaCallback,
  processMpesaC2bCallback,
} from "@/lib/whatsapp/payments/mpesaCallbackHandler";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    // 1. Optional Webhook Shared Secret / Passkey validation if configured
    const expectedSecret = process.env.MPESA_WEBHOOK_SECRET;
    if (expectedSecret) {
      const incomingSecret =
        req.headers.get("x-mpesa-secret") ||
        req.nextUrl.searchParams.get("secret");

      if (incomingSecret !== expectedSecret) {
        console.warn("❌ [MPESA_WEBHOOK_REJECTED] Invalid webhook secret");
        return NextResponse.json(
          { success: false, error: "Unauthorized: Invalid webhook secret" },
          { status: 401 },
        );
      }
    }

    const body = await req.json().catch(() => null);
    if (!body) {
      return NextResponse.json(
        { success: false, error: "Empty M-Pesa webhook payload" },
        { status: 400 },
      );
    }

    // 2. Handle C2B Paybill Confirmation (TransID + BillRefNumber)
    if (body.TransID && (body.BillRefNumber || body.BillRefNumber === "")) {
      const c2bResult = await processMpesaC2bCallback(body);
      return NextResponse.json(
        { ResultCode: 0, ResultDesc: "Accepted", ...c2bResult },
        { status: 200 },
      );
    }

    // 3. Handle STK Push (LNM Online) Callback
    if (body.Body?.stkCallback) {
      const stk = body.Body.stkCallback;
      if (!stk.CheckoutRequestID && !stk.MerchantRequestID) {
        return NextResponse.json(
          { success: false, error: "Missing CheckoutRequestID/MerchantRequestID" },
          { status: 400 },
        );
      }

      const result = await processMpesaCallback(body);
      return NextResponse.json(
        { ...result, ResultCode: 0, ResultDesc: "Accepted" },
        { status: 200 },
      );
    }

    return NextResponse.json(
      { success: false, error: "Unrecognized M-Pesa payload format" },
      { status: 400 },
    );
  } catch (error: any) {
    console.error("[MPESA_WEBHOOK_ERROR]:", error);
    return NextResponse.json(
      { success: false, error: "Server error processing M-Pesa callback" },
      { status: 500 },
    );
  }
}
