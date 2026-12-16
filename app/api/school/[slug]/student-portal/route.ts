import { NextResponse } from "next/server";
import { NextRequest } from "next/server";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: { slug: string } },
) {
  const _ip = (request.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { slug } = params;
    if (!slug) {
      return formatResponse(false, null, "School slug is required.", 400);
    }

    // 1. Resolve School
    const company = await prisma.company.findUnique({
      where: { slug },
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        contactPhone: true,
        contactEmail: true,
        currency: true,
      },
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

    // 3. Fetch comprehensive student data
    const [attendanceRecords, grades, enrolledCourses, feeRecords] = await Promise.all([
      prisma.attendanceRecord.findMany({
        where: { studentId: student.id },
        orderBy: { date: "desc" },
        take: 30,
      }),
      prisma.grade.findMany({
        where: { studentId: student.id },
        orderBy: { createdAt: "desc" },
        take: 20,
        include: {
          course: { select: { title: true, code: true } },
        },
      }),
      prisma.courseEnrollment.findMany({
        where: { studentId: student.id },
        include: {
          course: {
            select: {
              id: true,
              title: true,
              code: true,
              description: true,
              assignments: {
                where: { status: "Published" },
                take: 5,
                orderBy: { id: "desc" },
              },
            },
          },
        },
      }),
      prisma.studentFeeRecord.findMany({
        where: { studentId: student.id },
        orderBy: { id: "desc" },
        take: 1,
      }),
    ]);

    // Calculate Attendance Statistics
    const totalDays = attendanceRecords.length;
    const presentDays = attendanceRecords.filter((r) => r.status === "PRESENT").length;
    const attendanceRate = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 100;

    // Fee Clearance Status
    const currentFee = feeRecords[0] || null;
    let feeClearance = {
      isCleared: true,
      balance: 0,
      status: "Cleared",
    };

    if (currentFee) {
      const applied = (currentFee.appliedFeeItems as any[]) || [];
      const totalDue = applied.reduce(
        (sum, item) => sum + (Number(item.amount) || 0),
        0,
      );
      const paid = currentFee.amountPaid || 0;
      const balance = Math.max(0, totalDue - paid);

      feeClearance = {
        isCleared: balance <= 0,
        balance,
        status: balance <= 0 ? "Fully Cleared" : "Balance Outstanding",
      };
    }

    // Map Grades with CBC Competency Ratings
    const formattedGrades = grades.map((g) => {
      const numeric = typeof g.score === "number" ? g.score : null;
      let cbcRating = g.gradeValue || "ME";
      if (numeric !== null && !["EE", "ME", "AE", "BE"].includes(g.gradeValue || "")) {
        if (numeric >= 80) cbcRating = "EE";
        else if (numeric >= 65) cbcRating = "ME";
        else if (numeric >= 50) cbcRating = "AE";
        else cbcRating = "BE";
      }

      return {
        id: g.id,
        subject: g.course?.title || g.comments || "Learning Area",
        score: numeric,
        letterGrade: g.gradeValue || (numeric !== null ? `${numeric}%` : "Satisfactory"),
        cbcRating,
        date: g.createdAt,
      };
    });

    return formatResponse(
      true,
      {
        school: company,
        student: {
          id: student.id,
          name: `${student.firstName} ${student.lastName}`.trim(),
          firstName: student.firstName,
          lastName: student.lastName,
          admissionNumber: student.admissionNumber,
          currentClass: student.currentClass || "Grade 4",
          academicLevel: student.academicLevel,
          loginCode: student.loginCode,
        },
        attendance: {
          rate: attendanceRate,
          totalDays,
          presentDays,
          recent: attendanceRecords.slice(0, 10).map((r) => ({
            id: r.id,
            date: r.date.toISOString().split("T")[0],
            status: r.status,
          })),
        },
        feeClearance,
        grades: formattedGrades,
        courses: enrolledCourses.map((ec) => ({
          id: ec.course.id,
          title: ec.course.title,
          code: ec.course.code,
          assignments: ec.course.assignments || [],
        })),
      },
      "Student portal data retrieved successfully",
      200,
    );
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
