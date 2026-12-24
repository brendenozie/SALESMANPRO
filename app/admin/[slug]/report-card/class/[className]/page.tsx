import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import React from "react";
import { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import prisma from "@/server/db/prismadb";
import { generateCbcReportCard } from "@/lib/school/cbcEngine";
import { authorizeSchoolDocumentAccess } from "@/lib/school/schoolPageAuth";
import ReportCardActionButtons from "@/components/school/ReportCardActionButtons";
import { HiPrinter, HiArrowLeft, HiAcademicCap } from "react-icons/hi2";

interface PageProps {
  params: Promise<{ slug: string; className: string }> | { slug: string; className: string };
  searchParams: Promise<{ academicYear?: string; term?: string }> | { academicYear?: string; term?: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const resolvedParams = await Promise.resolve(params);
  const { slug, className } = resolvedParams;
  const decodedClass = decodeURIComponent(className);

  const company = await prisma.company.findUnique({
    where: { slug },
    select: { name: true },
  });

  return {
    title: `Batch CBC Report Cards - ${decodedClass} | ${company?.name || "School"}`,
    description: `Official KICD Competency-Based Curriculum Term Reports for all learners in ${decodedClass}.`,
  };
}

export default async function BatchClassReportCardPage({ params, searchParams }: PageProps) {
  const resolvedParams = await Promise.resolve(params);
  const resolvedSearchParams = await Promise.resolve(searchParams);
  const { slug, className } = resolvedParams;
  const decodedClass = decodeURIComponent(className);
  const academicYear = resolvedSearchParams?.academicYear || "2026";
  const termName = resolvedSearchParams?.term || "Term 1";

  const auth = await authorizeSchoolDocumentAccess(slug, { requireStaffOrEducator: true });
  if (!auth.authorized || !auth.company) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-3">
          <h1 className="text-lg font-bold">{auth.status === 401 ? "Sign In Required" : "Access Denied"}</h1>
          <p className="text-xs text-slate-400">{auth.reason || "Only authorized school staff can view class report cards."}</p>
          <Link href={`/admin/${slug}`} className="inline-block px-4 py-2 rounded-xl bg-indigo-600 text-xs font-semibold">
            Return to School Portal
          </Link>
        </div>
      </div>
    );
  }
  const company = auth.company;
  await requireAdminPage(company, "report-card/class/[className]");

  // Fetch all students in this class
  const students = await prisma.student.findMany({
    where: {
      companyId: company.id,
      OR: [
        { currentClass: decodedClass },
        { currentClass: { contains: decodedClass } },
      ],
    },
    select: { id: true, firstName: true, lastName: true, admissionNumber: true },
    orderBy: { firstName: "asc" },
  });

  if (students.length === 0) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-6 space-y-4">
        <HiAcademicCap className="w-16 h-16 text-slate-500" />
        <h1 className="text-xl font-bold">No Students Found</h1>
        <p className="text-xs text-slate-400">
          No learners are currently assigned to class &quot;{decodedClass}&quot;.
        </p>
        <Link
          href={`/admin/${slug}/parent-portal`}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-xs font-semibold"
        >
          Return to Portal
        </Link>
      </div>
    );
  }

  // Resolve Classroom & Term IDs for bulk exports
  const [classroomRecord, termRecord] = await Promise.all([
    prisma.classroom.findFirst({
      where: {
        companyId: company.id,
        OR: [{ name: decodedClass }, { name: { contains: decodedClass } }],
      },
      select: { id: true },
    }),
    prisma.term.findFirst({
      where: {
        companyId: company.id,
        name: { contains: termName },
      },
      select: { id: true },
    }),
  ]);

  // Generate CBC report cards for each student
  const reports = await Promise.all(
    students.map((student) =>
      generateCbcReportCard(student.id, {
        companyId: company.id,
        academicYear,
        termName,
      })
    )
  );

  return (
    <div className="min-h-screen bg-slate-900 text-slate-900 py-8 px-4 sm:px-6 lg:px-8 flex flex-col items-center print:bg-white print:p-0">
      {/* Top Action Bar (Hidden when printing) */}
      <div className="w-full max-w-4xl mb-6 flex justify-between items-center print:hidden bg-slate-800/80 backdrop-blur-md p-4 rounded-2xl border border-slate-700 text-white">
        <div className="flex items-center gap-3">
          <Link
            href={`/admin/${slug}/teachergrades`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs font-semibold transition"
          >
            <HiArrowLeft className="w-4 h-4" />
            Gradebook
          </Link>
          <div>
            <h1 className="text-sm font-bold text-white">
              {decodedClass} — Batch CBC Report Cards
            </h1>
            <p className="text-[11px] text-slate-400">
              {students.length} Learners • {termName} {academicYear}
            </p>
          </div>
        </div>

        <ReportCardActionButtons
          isBatch={true}
          studentIds={students.map((s) => s.id)}
          className={decodedClass}
          totalStudents={students.length}
          companyId={company.id}
          classroomId={classroomRecord?.id}
          termId={termRecord?.id}
        />
      </div>

      {/* Reports Collection with Page Breaks */}
      <div className="w-full max-w-4xl space-y-12 print:space-y-0">
        {reports.map((report, rIdx) => (
          <div
            key={rIdx}
            className="w-full bg-white rounded-2xl shadow-2xl p-8 sm:p-12 border border-slate-200 print:shadow-none print:border-none print:p-6 print:rounded-none print:break-after-page break-after-page"
          >
            {/* Document Header */}
            <div className="text-center pb-6 border-b-2 border-slate-900">
              <div className="flex justify-center mb-3">
                {company.logoUrl ? (
                  <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200">
                    <Image
                      src={company.logoUrl || ""}
                      alt={company.name}
                      fill
                      className="object-cover"
                    />
                  </div>
                ) : (
                  <div className="w-20 h-20 rounded-2xl bg-emerald-50 border border-emerald-300 flex items-center justify-center text-emerald-700 font-bold text-3xl">
                    {company.name.charAt(0)}
                  </div>
                )}
              </div>
              <h1 className="text-2xl font-extrabold text-slate-900 uppercase tracking-tight">
                {company.name}
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                {company.address || "P.O. Box • Ministry of Education Quality Assurance"}
              </p>
              <div className="mt-2 inline-block px-4 py-1 rounded-full bg-slate-100 text-slate-800 font-bold text-xs uppercase tracking-wider border border-slate-300">
                Competency-Based Assessment (CBE) Learner Progress Report
              </div>
            </div>

            {/* Learner Biodata & Term Information */}
            <div className="my-6 grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-slate-500 block uppercase text-[10px] font-bold">Learner Name</span>
                <span className="font-bold text-slate-900 text-sm mt-0.5 block">{report.student.name}</span>
              </div>
              <div>
                <span className="text-slate-500 block uppercase text-[10px] font-bold">Admission Number</span>
                <span className="font-bold text-slate-900 text-sm mt-0.5 block font-mono">
                  {report.student.admissionNumber}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block uppercase text-[10px] font-bold">Class / Grade</span>
                <span className="font-bold text-slate-900 text-sm mt-0.5 block">{report.student.currentClass}</span>
              </div>
              <div>
                <span className="text-slate-500 block uppercase text-[10px] font-bold">Academic Session</span>
                <span className="font-bold text-slate-900 text-sm mt-0.5 block">
                  {report.termInfo.academicYear} • {report.termInfo.term}
                </span>
              </div>
            </div>

            {/* 4-Level Performance Scale Legend */}
            <div className="mb-6">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                KICD Performance Level Descriptors
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="p-2.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900">
                  <span className="font-bold block">Level 4: EE (80-100%)</span>
                  <span className="text-[10px] text-emerald-800">Exceeding Expectation</span>
                </div>
                <div className="p-2.5 rounded-lg border border-blue-300 bg-blue-50 text-blue-900">
                  <span className="font-bold block">Level 3: ME (65-79%)</span>
                  <span className="text-[10px] text-blue-800">Meeting Expectation</span>
                </div>
                <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900">
                  <span className="font-bold block">Level 2: AE (50-64%)</span>
                  <span className="text-[10px] text-amber-800">Approaching Expectation</span>
                </div>
                <div className="p-2.5 rounded-lg border border-rose-300 bg-rose-50 text-rose-900">
                  <span className="font-bold block">Level 1: BE (0-49%)</span>
                  <span className="text-[10px] text-rose-800">Below Expectation</span>
                </div>
              </div>
            </div>

            {/* Learning Areas Assessment Table */}
            <div className="mb-6">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                Learning Area Assessment Matrix
              </h3>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 border-b border-slate-200 text-slate-700">
                    <tr>
                      <th className="py-2.5 px-3 font-bold">Learning Area</th>
                      <th className="py-2.5 px-3 font-bold text-center">Score</th>
                      <th className="py-2.5 px-3 font-bold text-center">Rating</th>
                      <th className="py-2.5 px-3 font-bold">Teacher Assessment & Competency Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.learningAreaResults.map((area, idx) => (
                      <tr key={idx} className={idx % 2 === 0 ? "bg-white" : "bg-slate-50/50"}>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{area.name}</td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-800">
                          {area.score}%
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-md font-bold text-[11px] ${
                              area.rating.code === "EE"
                                ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                : area.rating.code === "ME"
                                ? "bg-blue-100 text-blue-800 border border-blue-300"
                                : area.rating.code === "AE"
                                ? "bg-amber-100 text-amber-800 border border-amber-300"
                                : "bg-rose-100 text-rose-800 border border-rose-300"
                            }`}
                          >
                            {area.rating.code}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 text-[11px] leading-relaxed">
                          {area.teacherComment}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Overall Rating & Summary */}
            {(() => {
              const summary = report.summary || {
                overallRating: report.overallRating,
                overallScore:
                  report.learningAreaResults.length > 0
                    ? Math.round(
                        report.learningAreaResults.reduce((a, c) => a + c.score, 0) /
                          report.learningAreaResults.length,
                      )
                    : 70,
                exceedingCount: report.learningAreaResults.filter((r) => r.rating?.code === "EE").length,
                meetingCount: report.learningAreaResults.filter((r) => r.rating?.code === "ME").length,
                approachingCount: report.learningAreaResults.filter((r) => r.rating?.code === "AE").length,
                belowCount: report.learningAreaResults.filter((r) => r.rating?.code === "BE").length,
              };

              return (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs">
                  <div>
                    <span className="text-slate-500 block uppercase text-[10px] font-bold">Overall Term Rating</span>
                    <span className="font-extrabold text-slate-900 text-base">
                      {summary.overallRating.descriptor} ({summary.overallRating.code})
                    </span>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Mean Assessment Score: <strong className="font-mono">{summary.overallScore}%</strong>
                    </p>
                  </div>

                  <div className="flex gap-6 text-center text-xs">
                    <div>
                      <div className="font-bold text-emerald-700 text-sm">{summary.exceedingCount}</div>
                      <div className="text-[10px] text-slate-500 uppercase font-semibold">EE Areas</div>
                    </div>
                    <div>
                      <div className="font-bold text-blue-700 text-sm">{summary.meetingCount}</div>
                      <div className="text-[10px] text-slate-500 uppercase font-semibold">ME Areas</div>
                    </div>
                    <div>
                      <div className="font-bold text-amber-700 text-sm">{summary.approachingCount}</div>
                      <div className="text-[10px] text-slate-500 uppercase font-semibold">AE Areas</div>
                    </div>
                    <div>
                      <div className="font-bold text-rose-700 text-sm">{summary.belowCount}</div>
                      <div className="text-[10px] text-slate-500 uppercase font-semibold">BE Areas</div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Official Sign-off and Stamp Area */}
            <div className="mt-8 pt-6 border-t-2 border-slate-900 grid grid-cols-3 gap-6 text-center text-xs">
              <div>
                <div className="h-10 border-b border-dashed border-slate-400 mb-1" />
                <span className="font-bold text-slate-800 block">Class Teacher</span>
                <span className="text-[10px] text-slate-500">Signature & Date</span>
              </div>
              <div>
                <div className="h-10 border-b border-dashed border-slate-400 mb-1 flex items-center justify-center">
                  <span className="text-[9px] uppercase tracking-widest text-slate-400 font-bold border border-slate-300 rounded px-2 py-0.5">
                    Official School Stamp
                  </span>
                </div>
                <span className="font-bold text-slate-800 block">Quality Assurance</span>
                <span className="text-[10px] text-slate-500">School Seal</span>
              </div>
              <div>
                <div className="h-10 border-b border-dashed border-slate-400 mb-1" />
                <span className="font-bold text-slate-800 block">Head Teacher / Principal</span>
                <span className="text-[10px] text-slate-500">Official Certification</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

