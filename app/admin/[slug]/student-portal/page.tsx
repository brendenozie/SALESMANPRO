import React from "react";
import { Metadata } from "next";
import prisma from "@/server/db/prismadb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { StudentPortalClient, StudentPortalData } from "@/components/school/StudentPortalClient";
import { HiAcademicCap, HiBuildingOffice2, HiIdentification } from "react-icons/hi2";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
  searchParams: Promise<{ admissionNumber?: string; loginCode?: string }> | { admissionNumber?: string; loginCode?: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const resolvedParams = await Promise.resolve(params);
  const slug = resolvedParams.slug;

  const company = await prisma.company.findUnique({
    where: { slug },
    select: { name: true, logoUrl: true },
  });

  const schoolName = company?.name || "School";
  return {
    title: `Student Portal | ${schoolName}`,
    description: `Official Student Learning Portal for ${schoolName}. Check assignments, attendance, and term results.`,
  };
}

export default async function SchoolStudentPortalPage({ params, searchParams }: PageProps) {
  const resolvedParams = await Promise.resolve(params);
  const resolvedSearchParams = await Promise.resolve(searchParams);
  const slug = resolvedParams.slug;

  if (!slug) {
    return <div className="p-8 text-center text-white">School not specified.</div>;
  }

  // 1. Resolve School
  const company = await prisma.company.findUnique({
    where: { slug },
    select: {
      userId: true, id: true,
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
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-4">
          <HiBuildingOffice2 className="w-12 h-12 text-slate-500 mx-auto" />
          <h1 className="text-xl font-bold text-white">School Not Found</h1>
          <p className="text-xs text-slate-400">
            The school specified at this address could not be located.
          </p>
        </div>
      </div>
    );
  }
  await requireAdminPage(company, "student-portal");

  // 2. Resolve Student Identity
  const session = await getServerSession(authOptions);
  const queryAdmissionNo = resolvedSearchParams?.admissionNumber;
  const queryLoginCode = resolvedSearchParams?.loginCode;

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

  // If not authenticated, render Student Login Card
  if (!student) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6 text-center">
          <div className="w-16 h-16 bg-indigo-500/10 text-indigo-400 rounded-2xl flex items-center justify-center mx-auto border border-indigo-500/20">
            <HiAcademicCap className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">{company.name}</h1>
            <p className="text-xs text-slate-400 mt-1">Student Learning Portal Access</p>
          </div>

          <form method="GET" action={`/admin/${slug}/student-portal`} className="space-y-4 text-left">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Admission Number
              </label>
              <input
                type="text"
                name="admissionNumber"
                placeholder="e.g. ADM1042"
                className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition font-mono uppercase"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Student Login PIN / Code
              </label>
              <input
                type="password"
                name="loginCode"
                placeholder="6-digit student code"
                className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition font-mono"
                required
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Your admission number and login code are provided on your school admission letter or ID card.
              </p>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition shadow-lg shadow-indigo-900/30 flex items-center justify-center gap-2"
            >
              <HiIdentification className="w-4 h-4" />
              Sign In to Student Portal
            </button>
          </form>

          <div className="pt-4 border-t border-slate-800/80 text-[11px] text-slate-500">
            Secured by SalesmanPro School Operating System
          </div>
        </div>
      </div>
    );
  }

  // 3. Fetch comprehensive student data
  const [attendanceRecords, grades, enrolledCourses, feeRecords, publishedExams] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: { studentId: student.id },
      orderBy: { date: "desc" },
      take: 30,
    }),
    prisma.grade.findMany({
      where: { studentId: student.id },
      orderBy: { createdAt: "desc" },
      take: 25,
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
            modules: {
              orderBy: { order: "asc" },
              include: {
                lessons: {
                  where: { isPublished: true },
                  orderBy: { order: "asc" },
                },
              },
            },
            assignments: {
              where: { status: "Published" },
              take: 10,
              orderBy: { id: "desc" },
              include: {
                courseAssignmentQuestions: {
                  orderBy: { order: "asc" },
                },
              },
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
    prisma.exam
      .findMany({
        where: {
          companyId: company.id,
          isPublished: true,
        },
        include: {
          course: { select: { id: true, title: true, code: true } },
          academicLevel: { select: { id: true, name: true } },
          questions: { orderBy: { order: "asc" } },
        },
        orderBy: { id: "desc" },
        take: 20,
      })
      .catch(() => []),
  ]);

  // Attendance metrics
  const totalDays = attendanceRecords.length;
  const presentDays = attendanceRecords.filter((r) => r.status === "PRESENT").length;
  const attendanceRate = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 100;

  // Fee clearance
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

  // Format grades with CBC ratings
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

  const portalData: StudentPortalData = {
    school: {
      id: company.id,
      name: company.name,
      slug: company.slug,
      logoUrl: company.logoUrl,
      contactPhone: company.contactPhone,
      contactEmail: company.contactEmail,
      currency: company.currency,
      address: company.address,
      logo: company.logoUrl,
      phone: company.contactPhone,
      email: company.contactEmail,
    },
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
      description: ec.course.description,
      lessons: (ec.course.modules || []).flatMap((m: any) =>
        (m.lessons || []).map((l: any) => ({
          id: l.id,
          title: l.title,
          description: l.description,
          duration: l.duration,
          objectives: l.objectives || [],
          content: l.content,
          moduleTitle: m.title,
        })),
      ),
      assignments: (ec.course.assignments || []).map((a: any) => ({
        id: a.id,
        title: a.title,
        description: a.description,
        dueDate: a.dueDate,
        totalPoints: a.totalPoints,
        questions: (a.courseAssignmentQuestions || []).map((q: any) => ({
          id: q.id,
          questionText: q.questionText,
          questionType: q.questionType,
          options: q.options || [],
          correctAnswer: q.correctAnswer,
          points: q.points || 1,
        })),
      })),
    })),
    exams: (publishedExams || []).map((ex: any) => ({
      id: ex.id,
      title: ex.title,
      description: ex.description,
      durationMinutes: ex.durationMinutes,
      totalMarks: ex.totalMarks,
      courseId: ex.courseId,
      courseTitle: ex.course?.title || "General Assessment",
      courseCode: ex.course?.code || "EXAM",
      questions: (ex.questions || []).map((q: any) => ({
        id: q.id,
        questionText: q.questionText,
        questionType: q.questionType,
        options: q.options || [],
        correctAnswer: q.correctAnswer,
        points: q.points || 1,
      })),
    })),
  };

  return <StudentPortalClient initialData={portalData} />;
}
