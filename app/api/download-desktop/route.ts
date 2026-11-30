import { NextResponse } from "next/server";
import { getMediaS3Client } from "@/lib/media-optimizer";

export const dynamic = "force-dynamic";

const DESKTOP_BUNDLE_VERSION = "2.7.3";
const DESKTOP_BUNDLE_FILENAME = `SalesmanProDesktop-${DESKTOP_BUNDLE_VERSION}-win-x64-OfflineUSB.zip`;
const DESKTOP_BUNDLE_S3_KEY = `downloads/desktop/${DESKTOP_BUNDLE_FILENAME}`;

/**
 * GET /api/download-desktop
 * Redirects to the CloudFront CDN URL for the SalesmanPro Desktop Windows x64 bundle.
 */
export async function GET() {
  const { cdnDomain } = getMediaS3Client();
  const normalizedDomain = cdnDomain.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const downloadUrl = `https://${normalizedDomain}/${DESKTOP_BUNDLE_S3_KEY}`;

  return NextResponse.redirect(downloadUrl, { status: 302 });
}
