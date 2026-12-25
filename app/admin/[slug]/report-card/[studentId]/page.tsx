import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import React from "react";
import { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import prisma from "@/server/db/prismadb";
import { generateCbcReportCard } from "@/lib/school/cbcEngine";
import { authorizeSchoolDocumentAccess } from "@/lib/school/schoolPageAuth";
import ReportCardActionButtons from "@/components/school/ReportCardActionButtons";
import {
  HiPrinter,
  HiAcademicCap,
  HiShieldCheck,
  HiCheckCircle,
  HiExclamationCircle,
} from "react-icons/hi2";

interface PageProps {
  params: Promise<{ slug: string; studentId: string }> | { slug: string; studentId: string };
  searchParams: Promise<{ academicYear?: string; term?: string }> | { academicYear?: string; term?: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const resolvedParams = await Promise.resolve(params);
  const { slug, studentId } = resolvedParams;

  const { authorized, company } = await authorizeSchoolDocumentAccess(slug, { studentId });
  if (!authorized || !company) return { title: "CBC Term Report Card" };
  const student = await prisma.student.findFirst({
    where: { id: studentId, companyId: company.id },
    select: { firstName: true, lastName: true, admissionNumber: true },
  });

  const studentName = student ? `${student.firstName} ${student.lastName}` : "Learner";
  const schoolName = company?.name || "School";

  return {
    title: `CBC Term Report Card - ${studentName} (${student?.admissionNumber}) | ${schoolName}`,
    description: `Official Ministry of Education & KICD Competency-Based Curriculum Report Card for ${studentName}.`,
  };
}

export default async function CbcReportCardPage({ params, searchParams }: PageProps) {
  const resolvedParams = await Promise.resolve(params);
  const resolvedSearchParams = await Promise.resolve(searchParams);
  const { slug, studentId } = resolvedParams;
  // Without a term in the address, the report is for the school's current one.
  const academicYear = resolvedSearchParams?.academicYear;
  const termName = resolvedSearchParams?.term;

  const auth = await authorizeSchoolDocumentAccess(slug, { studentId });
  if (!auth.authorized || !auth.company) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-3">
          <h1 className="text-lg font-bold">{auth.status === 401 ? "Sign In Required" : "Access Denied"}</h1>
          <p className="text-xs text-slate-400">{auth.reason || "You are not authorized to view this report card."}</p>
          <Link href={`/admin/${slug}`} className="inline-block px-4 py-2 rounded-xl bg-indigo-600 text-xs font-semibold">
            Return to School Portal
          </Link>
        </div>
      </div>
    );
  }
  const company = auth.company;
  await requireAdminPage(company, "report-card/[studentId]");

  const report = await generateCbcReportCard(studentId, {
    companyId: company.id,
    academicYear,
    termName,
    releasedOnly: auth.viewer !== "STAFF",
  });

  return (
    <div className="min-h-screen bg-slate-900 text-slate-900 py-8 px-4 sm:px-6 lg:px-8 flex flex-col items-center print:bg-white print:p-0">
      {/* Action Bar (Hidden on print) */}
      <div className="w-full max-w-4xl mb-6 flex flex-col sm:flex-row justify-between items-center gap-3 print:hidden">
        <Link
          href={`/admin/${slug}/parent-portal`}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition border border-slate-700"
        >
          &larr; Back to Parent Portal
        </Link>
        <div className="flex items-center gap-2">
          {report.payLinkUrl && !report.feeClearanceStatus.isCleared && (
            <a
              href={report.payLinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-md shadow-emerald-900/30"
            >
              💳 Pay Fees Online
            </a>
          )}
          <ReportCardActionButtons
            studentId={studentId}
            studentName={report.student.name}
            admissionNumber={report.student.admissionNumber}
            companyId={company.id}
          />
        </div>
      </div>

      {/* Official CBC Report Document */}
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl p-8 sm:p-12 border border-slate-200 print:shadow-none print:border-none print:p-6 print:rounded-none">
        {/* Document Header */}
        <div className="text-center pb-6 border-b-2 border-slate-900">
          <div className="flex justify-center mb-3">
            {company.logoUrl ? (
              <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200">
                <Image src={company.logoUrl || ""} alt={company.name} fill className="object-cover" />
              </div>
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-emerald-50 border border-emerald-300 flex items-center justify-center text-emerald-700 font-bold text-3xl">
                {company.name.charAt(0)}
              </div>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 uppercase tracking-tight">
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
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Learning Area Assessment Matrix
            </h3>
            {!report.hasRecordedGrades && (
              <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded border border-amber-200">
                No marks have been released for this term
              </span>
            )}
          </div>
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
                      {area.isRecorded ? `${area.score}%` : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-md font-bold text-[11px] ${
                          !area.rating
                            ? "bg-slate-100 text-slate-700 border border-slate-300"
                            : area.rating.code === "EE"
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                            : area.rating.code === "ME"
                            ? "bg-blue-100 text-blue-800 border border-blue-300"
                            : area.rating.code === "AE"
                            ? "bg-amber-100 text-amber-800 border border-amber-300"
                            : "bg-rose-100 text-rose-800 border border-rose-300"
                        }`}
                      >
                        {area.rating ? area.rating.code : "Not assessed"}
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

        {/* Attendance & Values Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6 text-xs">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <h4 className="font-bold text-slate-800 uppercase tracking-wider mb-2">
              Term Attendance Summary
            </h4>
            <div className="space-y-1.5 text-slate-600">
              <div className="flex justify-between">
                <span>Total Roll Call Days:</span>
                <span className="font-bold text-slate-900">{report.attendanceSummary.totalDaysHeld}</span>
              </div>
              <div className="flex justify-between">
                <span>Days Present:</span>
                <span className="font-bold text-emerald-700">{report.attendanceSummary.daysAttended}</span>
              </div>
              <div className="flex justify-between">
                <span>Days Absent:</span>
                <span className="font-bold text-rose-700">{report.attendanceSummary.daysAbsent}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-200">
                <span>Overall Attendance Rate:</span>
                <span className="font-bold text-slate-900">{report.attendanceSummary.attendanceRate === null ? "No register yet" : `${report.attendanceSummary.attendanceRate}%`}</span>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
            <h4 className="font-bold text-slate-800 uppercase tracking-wider mb-2">
              Core Values & Conduct
            </h4>
            <p className="text-[11px] text-slate-600 leading-relaxed mb-2">
              Demonstrates core national values: Responsibility, Integrity, Respect, Unity, and Peace.
            </p>
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
              <span className="font-medium text-slate-700">Financial Clearance:</span>
              <span className={`font-bold ${report.feeClearanceStatus.isCleared ? "text-emerald-700" : "text-amber-700"}`}>
                {report.feeClearanceStatus.statusText}
              </span>
            </div>
            {report.payLinkUrl && !report.feeClearanceStatus.isCleared && (
              <div className="pt-2 mt-2 border-t border-slate-200 flex items-center justify-between print:hidden">
                <span className="text-[11px] text-slate-500 font-medium">Settle Balance:</span>
                <a
                  href={report.payLinkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shadow-sm transition"
                >
                  Pay Online (M-Pesa) &rarr;
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Narrative Remarks & Signature Blocks */}
        <div className="space-y-4 pt-2 border-t border-slate-200 text-xs">
          <div>
            <span className="font-bold text-slate-900 block">Class Teacher&apos;s Remarks:</span>
            <p className="text-slate-700 italic mt-0.5 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
              &ldquo;{report.generalRemarks.classTeacher}&rdquo;
            </p>
          </div>

          <div>
            <span className="font-bold text-slate-900 block">Headteacher&apos;s Endorsement:</span>
            <p className="text-slate-700 italic mt-0.5 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
              &ldquo;{report.generalRemarks.headTeacher}&rdquo;
            </p>
          </div>

          {/* Signatures */}
          <div className="pt-6 grid grid-cols-2 sm:grid-cols-3 gap-6 text-center text-slate-500 text-[11px]">
            <div>
              <div className="border-b border-slate-400 pb-8 mb-1"></div>
              <span>Class Teacher Signature</span>
            </div>
            <div>
              <div className="border-b border-slate-400 pb-8 mb-1"></div>
              <span>Headteacher Stamp & Seal</span>
            </div>
            <div className="hidden sm:block">
              <div className="border-b border-slate-400 pb-8 mb-1"></div>
              <span>Official Issue Date</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
