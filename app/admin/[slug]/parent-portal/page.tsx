import React from "react";
import { Metadata } from "next";
import prisma from "@/server/db/prismadb";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { ParentPortalClient, ParentPortalData } from "@/components/school/ParentPortalClient";
import { HiShieldCheck, HiBuildingOffice2, HiDevicePhoneMobile } from "react-icons/hi2";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getParentPortalData, PORTAL_SCHOOL_SELECT } from "@/lib/school/portalData";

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
  await requireAdminPage(company, "parent-portal");

  // 2. Resolve Parent Identity
  const session = await getServerSession(authOptions);
  const queryLoginCode = resolvedSearchParams?.loginCode;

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

  // If not authenticated, render the Parent Access Screen
  if (!parentRecord) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6 text-center">
          <div className="w-16 h-16 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 rounded-2xl flex items-center justify-center mx-auto border border-emerald-500/20">
            <HiShieldCheck className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">{company.name}</h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Parent & Guardian Portal Access</p>
          </div>

          <form method="GET" action={`/admin/${slug}/parent-portal`} className="space-y-4 text-left">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Parent Login Code
              </label>
              <input
                type="password"
                inputMode="numeric"
                name="loginCode"
                autoComplete="off"
                placeholder="6-digit parent code"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 transition"
                required
              />
              <p className="text-[11px] text-slate-500 mt-1">
                The school admissions office gives this code to each parent.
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

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-500">
            {company.contactPhone && <div>School Bursar: <span className="text-slate-600 dark:text-slate-400">{company.contactPhone}</span></div>}
            <div>Secured by SalesmanPro School Operating System</div>
          </div>
        </div>
      </div>
    );
  }

  const initialData = JSON.parse(JSON.stringify(await getParentPortalData(company, parentRecord))) as ParentPortalData;

  return <ParentPortalClient initialData={initialData} />;
}
