import { NextResponse } from "next/server";
import { getCorsHeaders } from "@/lib/cors";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, cache-control, x-api-key, X-Requested-With, Idempotency-Key",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: "Deprecated endpoint. Use /api/events/checkout with verified payment settlement.",
    },
    { status: 410, headers: CORS_HEADERS },
  );
}
