import { NextResponse } from "next/server";
import { processMpesaCallback } from "@/lib/whatsapp/payments/mpesaCallbackHandler";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, cache-control, x-api-key, X-Requested-With",
};

export function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = await processMpesaCallback(body);

    return new NextResponse(JSON.stringify({ ...result, ResultCode: 0, ResultDesc: "Accepted" }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        ...CORS_HEADERS,
      },
    });
  } catch (error) {
    console.error("[MPESA_DARAJA_CALLBACK_ERROR]", error);
    // Safaricom Daraja callback contract: Always acknowledge with HTTP 200 { ResultCode: 0, ResultDesc: "Accepted" }
    // to acknowledge callback receipt and prevent Safaricom retry storms even if processing encounters an error.
    return new NextResponse(JSON.stringify({ ResultCode: 0, ResultDesc: "Accepted" }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        ...CORS_HEADERS,
      },
    });
  }
}
