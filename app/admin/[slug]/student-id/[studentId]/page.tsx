import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import React from "react";
import { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import prisma from "@/server/db/prismadb";
import { authorizeSchoolDocumentAccess } from "@/lib/school/schoolPageAuth";
import QRCode from "qrcode";
import { HiPrinter, HiArrowLeft, HiShieldCheck, HiPhone, HiIdentification } from "react-icons/hi2";

interface PageProps {
  params: Promise<{ slug: string; studentId: string }> | { slug: string; studentId: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const resolvedParams = await Promise.resolve(params);
  const { slug, studentId } = resolvedParams;

  const { authorized, company } = await authorizeSchoolDocumentAccess(slug, { studentId });
  if (!authorized || !company) return { title: "Official Student ID Card" };
  const student = await prisma.student.findFirst({
    where: { id: studentId, companyId: company.id },
    select: { firstName: true, lastName: true, admissionNumber: true },
  });

  const studentName = student ? `${student.firstName} ${student.lastName}` : "Learner";
  return {
    title: `Official Student ID Card - ${studentName} (${student?.admissionNumber}) | ${company?.name || "School"}`,
    description: `Official biometric and barcode gate pass identification card for ${studentName}.`,
  };
}

export default async function StudentIdCardPage({ params }: PageProps) {
  const resolvedParams = await Promise.resolve(params);
  const { slug, studentId } = resolvedParams;

  const auth = await authorizeSchoolDocumentAccess(slug, { studentId });
  if (!auth.authorized || !auth.company) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-3">
          <h1 className="text-lg font-bold">{auth.status === 401 ? "Sign In Required" : "Access Denied"}</h1>
          <p className="text-xs text-slate-400">{auth.reason || "You are not authorized to view this Student ID."}</p>
          <Link href={`/admin/${slug}`} className="inline-block px-4 py-2 rounded-xl bg-indigo-600 text-xs font-semibold">
            Return to School Portal
          </Link>
        </div>
      </div>
    );
  }
  const company = auth.company;
  await requireAdminPage(company, "student-id/[studentId]");

  const student = await prisma.student.findFirst({
    where: { id: studentId, companyId: company.id },
    include: {
      parent: {
        include: {
          user: { select: { name: true, phone: true } },
        },
      },
    },
  });

  if (!student) {
    return <div className="p-8 text-center text-white">Student or School not found.</div>;
  }

  const appBaseUrl = process.env.NEXTAUTH_URL || process.env.APP_URL || "https://salesmanpro.store";
  const verificationUrl = `${appBaseUrl}/admin/${slug}/parent-portal?adm=${encodeURIComponent(student.admissionNumber)}`;

  // Generate QR Code data URL
  const qrCodeDataUrl = await QRCode.toDataURL(verificationUrl, {
    width: 256,
    margin: 1,
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });

  const parentPhone =
    student.parent?.phone ||
    student.parent?.user?.phone ||
    student.phone ||
    student.contactPhone ||
    "0700-000000";
  const parentName = student.parent?.user?.name || "Parent/Guardian";
  const studentName = `${student.firstName} ${student.lastName}`.trim();
  const currentClass = student.currentClass || "Grade 4";
  const academicYear = "2026/2027";

  return (
    <div className="min-h-screen bg-slate-900 text-slate-900 py-8 px-4 flex flex-col items-center print:bg-white print:p-0">
      {/* Top Action Bar */}
      <div className="w-full max-w-2xl mb-6 flex justify-between items-center print:hidden bg-slate-800 p-4 rounded-2xl border border-slate-700 text-white">
        <Link
          href={`/admin/${slug}/students`}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs font-semibold transition"
        >
          <HiArrowLeft className="w-4 h-4" />
          Students Directory
        </Link>
        <button
          // @ts-ignore
          onClick={"window.print()"}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-lg shadow-emerald-900/30"
        >
          <HiPrinter className="w-4 h-4" />
          Print ID Badge (CR80)
        </button>
      </div>

      {/* ID Badge Container (Dual Side View: Front & Back) */}
      <div className="w-full max-w-2xl flex flex-col sm:flex-row items-center justify-center gap-8 print:gap-4 print:m-0">
        {/* ================= CARD FRONT ================= */}
        <div className="w-[340px] h-[214px] bg-white rounded-2xl shadow-2xl border-2 border-slate-800 p-4 flex flex-col justify-between relative overflow-hidden print:shadow-none print:m-2">
          {/* Top Banner Accent */}
          <div className="absolute top-0 left-0 right-0 h-3 bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600" />

          {/* School Header */}
          <div className="flex items-center gap-2.5 pt-1 border-b border-slate-200 pb-2">
            {company.logoUrl ? (
              <div className="relative w-9 h-9 rounded-lg overflow-hidden border border-slate-200 shrink-0">
                <Image src={company.logoUrl} alt={company.name} fill className="object-cover" />
              </div>
            ) : (
              <div className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center text-white font-black text-sm shrink-0">
                {company.name.charAt(0)}
              </div>
            )}
            <div className="leading-tight overflow-hidden">
              <h2 className="font-extrabold text-slate-900 text-[11px] uppercase tracking-wide truncate">
                {company.name}
              </h2>
              <span className="text-[8px] text-slate-500 font-semibold block uppercase tracking-wider">
                Official Learner Identification Card
              </span>
            </div>
          </div>

          {/* Card Body: Photo + Info + QR */}
          <div className="flex items-center justify-between gap-3 my-auto py-1">
            {/* Student Photo */}
            <div className="relative w-20 h-24 rounded-xl overflow-hidden border-2 border-slate-300 bg-slate-100 shrink-0 flex items-center justify-center">
              {student.profilePicture ? (
                <Image src={student.profilePicture} alt={studentName} fill className="object-cover" />
              ) : (
                <div className="flex flex-col items-center justify-center text-slate-400">
                  <HiIdentification className="w-10 h-10 text-slate-400" />
                  <span className="text-[8px] font-bold mt-0.5 text-slate-500">STUDENT</span>
                </div>
              )}
            </div>

            {/* Info Block */}
            <div className="flex-1 min-w-0 pr-1">
              <span className="text-[8px] text-slate-400 font-bold uppercase tracking-wider block">Full Name</span>
              <h3 className="font-extrabold text-slate-900 text-xs leading-snug truncate uppercase">
                {studentName}
              </h3>

              <div className="mt-1.5 grid grid-cols-2 gap-1 text-[9px]">
                <div>
                  <span className="text-slate-400 text-[7px] font-bold block uppercase">Adm No</span>
                  <span className="font-mono font-black text-slate-900">{student.admissionNumber}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[7px] font-bold block uppercase">UPI / NEMIS</span>
                  <span className="font-mono font-bold text-slate-800 truncate block">
                    {student.nemisNumber || student.admissionNumber}
                  </span>
                </div>
              </div>

              <div className="mt-1 flex items-center justify-between text-[8px] text-slate-600">
                <span>Class: <strong className="font-semibold text-slate-900">{currentClass}</strong></span>
                <span>Session: <strong className="font-semibold text-slate-900">{academicYear}</strong></span>
              </div>
            </div>

            {/* QR Code */}
            <div className="w-16 h-16 shrink-0 bg-white p-1 rounded-lg border border-slate-200 flex flex-col items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrCodeDataUrl} alt="Verification QR" className="w-full h-full object-contain" />
            </div>
          </div>

          {/* Bottom Security Footer */}
          <div className="pt-1 border-t border-slate-200 flex items-center justify-between text-[7px] text-slate-500">
            <span className="flex items-center gap-1 font-semibold text-emerald-700">
              <HiShieldCheck className="w-2.5 h-2.5" /> VERIFIED LEARNER GATE PASS
            </span>
            <span className="font-mono text-slate-400">EXP: 12/2027</span>
          </div>
        </div>

        {/* ================= CARD BACK ================= */}
        <div className="w-[340px] h-[214px] bg-slate-50 rounded-2xl shadow-2xl border-2 border-slate-800 p-4 flex flex-col justify-between text-[8px] print:shadow-none print:m-2">
          {/* Back Header */}
          <div className="border-b border-slate-200 pb-1.5">
            <span className="font-bold text-slate-800 uppercase tracking-wider block text-[9px]">
              Conditions of Issue & Gate Safety
            </span>
            <p className="text-slate-500 leading-tight mt-0.5">
              This card is the property of {company.name}. It must be presented upon request at campus gates, during field trips, and library borrowing.
            </p>
          </div>

          {/* Emergency Contact Block */}
          <div className="bg-white p-2 rounded-xl border border-slate-200 space-y-1 my-auto">
            <span className="text-[7px] font-bold uppercase tracking-wider text-rose-600 block">
              Emergency & Guardian Contacts
            </span>
            <div className="flex justify-between items-center text-slate-700">
              <span className="font-medium truncate max-w-[140px]">{parentName}:</span>
              <span className="font-mono font-bold flex items-center gap-0.5 text-slate-900">
                <HiPhone className="w-2.5 h-2.5 text-emerald-600" /> {parentPhone}
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span>School Admin Line:</span>
              <span className="font-mono">{company.contactPhone || "0711-000-000"}</span>
            </div>
          </div>

          {/* Signatures & Seal */}
          <div className="pt-1.5 border-t border-slate-200 flex items-end justify-between text-[7px] text-slate-500">
            <div className="w-28 text-center">
              <div className="border-b border-dashed border-slate-400 pb-3 mb-0.5" />
              <span className="font-bold text-slate-700 block">Principal&apos;s Signature</span>
            </div>
            <div className="text-right">
              <span className="font-semibold text-slate-600 block">{company.address || "Nairobi, Kenya"}</span>
              <span className="text-slate-400 font-mono">Issued by Ministry Accredited SMS</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

