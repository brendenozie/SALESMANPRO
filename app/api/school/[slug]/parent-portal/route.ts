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
        address: true,
      },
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

    // 3. Fetch all children belonging to this parent at this school
    const children = await prisma.student.findMany({
      where: {
        parentId: parentRecord.id,
        companyId: company.id,
      },
      include: {
        feeRecords: {
          orderBy: { id: "desc" },
          take: 3,
        },
        AttendanceRecord: {
          orderBy: { date: "desc" },
          take: 20,
        },
        Grade: {
          orderBy: { createdAt: "desc" },
          take: 15,
          include: {
            course: { select: { title: true, code: true } },
          },
        },
        enrolledCourses: {
          include: {
            course: {
              select: {
                id: true,
                title: true,
                code: true,
              },
            },
          },
        },
      },
    });

    // 4. Enrich and structure each child's portal data
    const enrichedChildren = await Promise.all(
      children.map(async (child) => {
        // Attendance calculations
        const totalAttendance = child.AttendanceRecord.length;
        const presentCount = child.AttendanceRecord.filter(
          (r) => r.status === "PRESENT",
        ).length;
        const absentCount = child.AttendanceRecord.filter(
          (r) => r.status === "ABSENT",
        ).length;
        const lateCount = child.AttendanceRecord.filter(
          (r) => r.status === "TARDY" || (r.status as string) === "LATE",
        ).length;
        const attendanceRate =
          totalAttendance > 0
            ? Math.round((presentCount / totalAttendance) * 100)
            : 100;

        // Latest Fee Record & Active Payment Link
        const latestFee = child.feeRecords[0] || null;
        let feeSummary = null;

        if (latestFee) {
          const appliedItems = (latestFee.appliedFeeItems as any[]) || [];
          const totalDue = appliedItems.reduce(
            (sum, item) => sum + (Number(item.amount) || 0),
            0,
          );
          const amountPaid = latestFee.amountPaid || 0;
          const balance = Math.max(0, totalDue - amountPaid);

          // Find or auto-generate active payment link
          let payLink = await prisma.schoolFeePaymentLink.findFirst({
            where: {
              studentFeeRecordId: latestFee.id,
              status: { in: ["ACTIVE", "PARTIALLY_PAID"] },
            },
          });

          if (!payLink && balance > 0) {
            const linkCode = `fee_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
            payLink = await prisma.schoolFeePaymentLink.create({
              data: {
                code: linkCode,
                companyId: company.id,
                studentFeeRecordId: latestFee.id,
                studentId: child.id,
                academicYear: latestFee.academicYear,
                term: latestFee.term,
                title: `${latestFee.academicYear} ${latestFee.term} Tuition`,
                amountDue: balance,
                allowPartial: true,
                currency: company.currency || "KES",
                status: "ACTIVE",
              },
            });
          }

          feeSummary = {
            id: latestFee.id,
            academicYear: latestFee.academicYear,
            term: latestFee.term,
            totalDue,
            amountPaid,
            balance,
            paymentStatus: latestFee.paymentStatus || (balance <= 0 ? "Paid" : "Unpaid"),
            dueDate: latestFee.dueDate,
            invoiceNumber: latestFee.invoiceNumber,
            items: appliedItems,
            paymentHistory: (latestFee.payments as any[]) || [],
            payLinkCode: payLink?.code || null,
          };
        }

        // Grades & CBC Assessment
        const gradesList = child.Grade.map((g) => {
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
            numericScore: numeric,
            letterGrade: g.gradeValue || (numeric !== null ? `${numeric}%` : "Satisfactory"),
            cbcRating,
            comments: g.comments,
            recordedAt: g.createdAt,
          };
        });

        return {
          id: child.id,
          name: `${child.firstName} ${child.lastName}`.trim(),
          firstName: child.firstName,
          lastName: child.lastName,
          admissionNumber: child.admissionNumber,
          currentClass: child.currentClass || "Grade 1",
          academicLevel: child.academicLevel,
          profilePicture: child.profilePicture,
          attendance: {
            rate: attendanceRate,
            totalSessions: totalAttendance,
            present: presentCount,
            absent: absentCount,
            late: lateCount,
            recent: child.AttendanceRecord.slice(0, 10).map((r) => ({
              id: r.id,
              date: r.date.toISOString().split("T")[0],
              status: r.status,
            })),
          },
          feeSummary,
          grades: gradesList,
          enrolledSubjects: child.enrolledCourses.map((ec) => ec.course),
        };
      }),
    );

    return formatResponse(
      true,
      {
        school: company,
        parent: {
          id: parentRecord.id,
          phone: parentRecord.phone,
          loginCode: parentRecord.loginCode,
        },
        children: enrichedChildren,
      },
      "Parent portal data retrieved successfully",
      200,
    );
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
