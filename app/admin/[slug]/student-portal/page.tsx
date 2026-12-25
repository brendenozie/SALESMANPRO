import React from "react";
import { Metadata } from "next";
import prisma from "@/server/db/prismadb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { StudentPortalClient, StudentPortalData } from "@/components/school/StudentPortalClient";
import { HiAcademicCap, HiBuildingOffice2, HiIdentification } from "react-icons/hi2";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getStudentPortalData, PORTAL_SCHOOL_SELECT } from "@/lib/school/portalData";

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
    return <div className="p-8 text-center text-slate-900 dark:text-white">School not specified.</div>;
  }

  // 1. Resolve School
  const company = await prisma.company.findUnique({
    where: { slug },
    select: PORTAL_SCHOOL_SELECT,
  });

  if (!company) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center space-y-4">
          <HiBuildingOffice2 className="w-12 h-12 text-slate-500 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">School Not Found</h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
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
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6 text-center">
          <div className="w-16 h-16 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 rounded-2xl flex items-center justify-center mx-auto border border-indigo-500/20">
            <HiAcademicCap className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">{company.name}</h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Student Learning Portal Access</p>
          </div>

          <form method="GET" action={`/admin/${slug}/student-portal`} className="space-y-4 text-left">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Admission Number
              </label>
              <input
                type="text"
                name="admissionNumber"
                placeholder="e.g. ADM1042"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition font-mono uppercase"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Student Login PIN / Code
              </label>
              <input
                type="password"
                name="loginCode"
                placeholder="6-digit student code"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition font-mono"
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

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-500">
            Secured by SalesmanPro School Operating System
          </div>
        </div>
      </div>
    );
  }

  const portalData = JSON.parse(JSON.stringify(await getStudentPortalData(company, student))) as StudentPortalData;

  return <StudentPortalClient initialData={portalData} />;
}
