import { NextResponse } from "next/server";
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { getStudentPortalData, PORTAL_SCHOOL_SELECT } from "@/lib/school/portalData";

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

    // 2. Resolve Student Identity
    const session = await getServerSession(authOptions);
    const { searchParams } = new URL(request.url);
    const queryAdmissionNo = searchParams.get("admissionNumber");
    const queryLoginCode = searchParams.get("loginCode");

    let student = null;

    if (session?.user?.id) {
      student = await prisma.student.findFirst({
        where: {
          userId: session.user.id,
          companyId: company.id,
        },
      });
    }

    if (!student && queryAdmissionNo && queryLoginCode) {
      student = await prisma.student.findFirst({
        where: {
          admissionNumber: queryAdmissionNo.trim(),
          loginCode: queryLoginCode.trim(),
          companyId: company.id,
        },
      });
    }

    if (!student) {
      return formatResponse(
        false,
        { requiresAuth: true },
        "Student credentials (Admission Number + Login Code) or active session required.",
        401,
      );
    }

    const data = await getStudentPortalData(company, student);
    return formatResponse(true, data, "Student portal data retrieved successfully", 200);
  } catch (error: any) {
    console.error("[STUDENT_PORTAL_API_ERROR]", error);
    return formatResponse(
      false,
      null,
      "Failed to load student portal.",
      500,
    );
  }
}
