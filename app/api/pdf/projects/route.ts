import { NextResponse } from "next/server";
import { NextRequest } from "next/server";
import { formatResponse } from "@/lib/formatResponse";
import { pdfProjectStorage } from "@/lib/pdf-editor/storage/project-storage";
import { getPDFSessionIdentity } from "@/lib/pdf-editor/storage/access";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * GET /api/pdf/projects
 * Lists all uploaded PDF document projects for the current authenticated store/company.
 */
export async function GET(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const requestedCompanyId =
      req.headers.get("x-company-id") ||
      req.nextUrl.searchParams.get("companyId") ||
      null;

    const identity = await getPDFSessionIdentity(requestedCompanyId);
    if (!identity) {
      return formatResponse(false, null, "Authentication required", 401);
    }

    const filterCompanyId = identity.isSuperAdmin ? undefined : identity.companyId;
    const projects = await pdfProjectStorage.listProjects(
      filterCompanyId,
      identity.isSuperAdmin,
      identity.companySlug
    );

    return formatResponse(
      true,
      { projects, count: projects.length },
      "Uploaded documents retrieved successfully",
      200
    );
  } catch (err: any) {
    console.error("List PDF projects error:", err);
    return formatResponse(false, null, "Failed to list documents", 500);
  }
}
