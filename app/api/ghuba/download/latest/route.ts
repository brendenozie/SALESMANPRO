import { NextRequest, NextResponse } from "next/server";
import { getCorsHeaders } from "@/lib/cors";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  ...getCorsHeaders(),
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const DEFAULT_MANIFEST = {
  appName: "Ghuba",
  packageId: "ke.co.tulivuapps.ghuba",
  version: process.env.GHUBA_APP_VERSION || "2.0.2",
  versionCode: Number(process.env.GHUBA_APP_VERSION_CODE || 102),
  minSupportedVersionCode: Number(process.env.GHUBA_APP_MIN_VERSION_CODE || 100),
  releaseDate: process.env.GHUBA_APP_RELEASE_DATE || "2026-11-24",
  minAndroidVersion: "Android 7.0+ (API 24)",
  arm64Url:
    process.env.GHUBA_APK_ARM64_URL ||
    "https://dozi4r4ug9739.cloudfront.net/releases/ghuba/v2.0.2/ghuba-v2.0.2-arm64.apk",
  universalUrl:
    process.env.GHUBA_APK_UNIVERSAL_URL ||
    "https://dozi4r4ug9739.cloudfront.net/releases/ghuba/v2.0.2/ghuba-v2.0.2-universal.apk",
  arm64SizeLabel: process.env.GHUBA_APK_ARM64_SIZE || "72.1 MB",
  universalSizeLabel: process.env.GHUBA_APK_UNIVERSAL_SIZE || "72.1 MB",
  arm64Sha256:
    process.env.GHUBA_APK_ARM64_SHA256 ||
    "fe19fa7010cd1e33708e2643f1af213bf4862000a2243754c64dee5e0bdd54d2",
  releaseNotes: [
    "Full Ghuba Kenya marketplace: Electronics, Fashion, Vehicles, Property & Services",
    "Resource-efficient Vertical Commerce Reels with automatic 480p Data Saver",
    "M-Pesa Escrow STK Push checkout, Paystack, Cash on Delivery & live order tracking",
    "Built-in Seller Hub (10 free listing slots + direct-to-S3 media upload) & Rider Mode",
    "Native Light & Dark themes with standardized KES pricing",
  ],
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * GET /api/ghuba/download/latest
 * - Default: returns JSON release manifest for the download page & in-app update checks
 * - ?redirect=1&arch=arm64|universal: 302 redirects to the current signed APK URL
 */
export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ghuba-download:${ip}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests" }, { status: 429, headers: CORS_HEADERS });
  }

  let manifest = DEFAULT_MANIFEST;
  const remoteManifestUrl =
    process.env.GHUBA_APK_MANIFEST_URL ||
    "https://dozi4r4ug9739.cloudfront.net/releases/ghuba/latest.json";
  if (remoteManifestUrl) {
    try {
      const res = await fetch(remoteManifestUrl, { next: { revalidate: 300 } });
      if (res.ok) {
        const remote = await res.json();
        manifest = { ...DEFAULT_MANIFEST, ...remote };
      }
    } catch {
      // Fall back to default manifest cleanly
    }
  }

  const { searchParams } = new URL(req.url);
  if (searchParams.get("redirect") === "1") {
    const arch = searchParams.get("arch");
    const targetUrl = arch === "universal" ? manifest.universalUrl : manifest.arm64Url;
    return NextResponse.redirect(targetUrl, { status: 302 });
  }

  return NextResponse.json(
    { success: true, release: manifest },
    {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    }
  );
}
