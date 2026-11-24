import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { authorizeAndGenerateSignedDownloadUrl } from "@/lib/digital-products/entitlement-service";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string; entitlementId: string }> }
) {
  const { slug, entitlementId } = await context.params;
  const session = await getAuthSession();
  const user = session?.user as any;

  if (!user?.id && !user?.email) {
    return NextResponse.json(
      { success: false, code: "UNAUTHENTICATED", error: "Authentication required" },
      { status: 401 }
    );
  }

  const company = await findCompanyCached(slug, "lean");
  if (!company) {
    return NextResponse.json(
      { success: false, code: "NOT_FOUND", error: "Store not found" },
      { status: 404 }
    );
  }

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    null;
  const userAgent = req.headers.get("user-agent") || null;

  const result = await authorizeAndGenerateSignedDownloadUrl({
    companyId: company.id,
    entitlementId,
    requesterUserId: user.id,
    requesterEmail: user.email,
    ip,
    userAgent,
  });

  if (!result.ok) {
    return NextResponse.json(
      { success: false, code: result.code, error: result.message },
      { status: result.status, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      success: true,
      data: {
        downloadUrl: result.downloadUrl,
        expiresInSeconds: result.expiresInSeconds,
        fileName: result.fileName,
        mimeType: result.mimeType,
        version: result.version,
        remainingDownloads: result.remainingDownloads,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
