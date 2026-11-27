import { NextResponse } from "next/server";
import { getOfflineGrantPublicKeyInfo } from "@/lib/sync/offlineGrantService";
import { getCorsHeaders } from "@/lib/cors";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * GET /api/sync/public-key
 * Returns the Ed25519 public key used by SalesmanPro Desktop to cryptographically
 * verify offline authorization grants locally without storing any server secret.
 */
export async function GET() {
  try {
    const keyInfo = getOfflineGrantPublicKeyInfo();
    return NextResponse.json(
      {
        success: true,
        protocolVersion: 2,
        algorithm: "Ed25519",
        ...keyInfo,
        serverTime: new Date().toISOString(),
      },
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err: any) {
    console.error("[SYNC_PUBLIC_KEY_ERROR]", err);
    return NextResponse.json(
      { success: false, error: "Failed to retrieve offline grant public key" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
