import { NextResponse } from "next/server";
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getParentPortalData, PORTAL_SCHOOL_SELECT } from "@/lib/school/portalData";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = await params;
    if (!slug) {
      return formatResponse(false, null, "School slug is required.", 400);
    }

    // 1. Resolve School
    const company = await prisma.company.findUnique({
      where: { slug },
      select: PORTAL_SCHOOL_SELECT,
    });

    if (!company) {
      return formatResponse(false, null, "School not found.", 404);
    }

    // 2. Resolve Parent Identity (via Session or Parent Login Code / Phone)
    const session = await getServerSession(authOptions);
    const { searchParams } = new URL(request.url);
    const queryLoginCode = searchParams.get("loginCode");
    const queryParentPhone = searchParams.get("phone");

    let parentRecord = null;

    if (session?.user?.id) {
      // Find parent by userId
      parentRecord = await prisma.parent.findFirst({
        where: {
          userId: session.user.id,
          companyId: company.id,
        },
      });
    }

    if (!parentRecord && queryLoginCode) {
      // Find parent by unique login code
      parentRecord = await prisma.parent.findFirst({
        where: {
          loginCode: queryLoginCode.trim(),
          companyId: company.id,
        },
      });
    }

    if (!parentRecord && queryParentPhone && queryLoginCode) {
      // Phone lookup is only permitted alongside a matching loginCode
      const cleanPhone = queryParentPhone.replace(/[\s\-\+]/g, "");
      parentRecord = await prisma.parent.findFirst({
        where: {
          phone: { contains: cleanPhone.slice(-9) },
          loginCode: queryLoginCode.trim(),
          companyId: company.id,
        },
      });
    }

    if (!parentRecord) {
      return formatResponse(
        false,
        { requiresAuth: true },
        "Parent credentials or active session required to access the school portal.",
        401,
      );
    }

    const data = await getParentPortalData(company, parentRecord);
    return formatResponse(true, data, "Parent portal data retrieved successfully", 200);
  } catch (error: any) {
    console.error("[PARENT_PORTAL_API_ERROR]", error);
    return formatResponse(
      false,
      null,
      "Failed to load parent portal. Please try again.",
      500,
    );
  }
}
