import { NextResponse } from "next/server";

/** Retired: it took the price from the request and created orders outside the shared order service. */
export async function POST() {
  return NextResponse.json(
    { success: false, error: "This endpoint has been retired. Use /api/events/checkout." },
    { status: 410 },
  );
}
