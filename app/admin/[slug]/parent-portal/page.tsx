import React from "react";
import { Metadata } from "next";
import prisma from "@/server/db/prismadb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { ParentPortalClient, ParentPortalData } from "@/components/school/ParentPortalClient";
import { HiShieldCheck, HiBuildingOffice2, HiDevicePhoneMobile } from "react-icons/hi2";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";

interface PageProps {
  params: Promise<{ slug: string }> | { slug: string };
  searchParams: Promise<{ phone?: string; loginCode?: string }> | { phone?: string; loginCode?: string };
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
    title: `Parent Portal | ${schoolName}`,
    description: `Official Parent & Guardian Portal for ${schoolName}. View fee statements, attendance, and CBC performance.`,
  };
}

export default async function SchoolParentPortalPage({ params, searchParams }: PageProps) {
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
  await requireAdminPage(company, "parent-portal");

  // 2. Resolve Parent Identity
  const session = await getServerSession(authOptions);
  const queryLoginCode = resolvedSearchParams?.loginCode;
  const queryParentPhone = resolvedSearchParams?.phone;

  let parentRecord = null;

  if (session?.user?.id) {
    parentRecord = await prisma.parent.findFirst({
      where: {
        userId: session.user.id,
        companyId: company.id,
      },
    });
  }

  if (!parentRecord && queryLoginCode) {
    parentRecord = await prisma.parent.findFirst({
      where: {
        loginCode: queryLoginCode.trim(),
        companyId: company.id,
      },
    });
  }

  if (!parentRecord && queryParentPhone && queryLoginCode) {
    const cleanPhone = queryParentPhone.replace(/[\s\-\+]/g, "");
    parentRecord = await prisma.parent.findFirst({
      where: {
        phone: { contains: cleanPhone.slice(-9) },
        loginCode: queryLoginCode.trim(),
        companyId: company.id,
      },
    });
  }

  // If not authenticated, render the Parent Access Screen
  if (!parentRecord) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6 text-center">
          <div className="w-16 h-16 bg-emerald-500/10 text-emerald-400 rounded-2xl flex items-center justify-center mx-auto border border-emerald-500/20">
            <HiShieldCheck className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">{company.name}</h1>
            <p className="text-xs text-slate-400 mt-1">Parent & Guardian Portal Access</p>
          </div>

          <form method="GET" action={`/school/${slug}/parent`} className="space-y-4 text-left">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Registered Parent Phone Number
              </label>
              <input
                type="tel"
                name="phone"
                placeholder="e.g. 0712 345 678"
                className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 transition"
                required
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Enter the phone number registered with the school admissions office.
              </p>
            </div>

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition shadow-lg shadow-emerald-900/30 flex items-center justify-center gap-2"
            >
              <HiDevicePhoneMobile className="w-4 h-4" />
              Access My Children&apos;s Records
            </button>
          </form>

          <div className="pt-4 border-t border-slate-800/80 text-[11px] text-slate-500">
            {company.contactPhone && <div>School Bursar: <span className="text-slate-400">{company.contactPhone}</span></div>}
            <div>Secured by SalesmanPro School Operating System</div>
          </div>
        </div>
      </div>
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

  const initialData: ParentPortalData = {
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
    parent: {
      id: parentRecord.id,
      phone: parentRecord.phone,
      loginCode: parentRecord.loginCode,
    },
    children: enrichedChildren,
  };

  return <ParentPortalClient initialData={initialData} />;
}
