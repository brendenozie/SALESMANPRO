"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckBadgeIcon, MagnifyingGlassIcon, ArrowLeftIcon, PrinterIcon } from "@heroicons/react/24/outline";

interface CertificateItem {
  id: string;
  certificateNo: string;
  courseId: string;
  courseTitle: string;
  recipientName: string;
  issuedAt: string;
}

export default function CertificatesClient({
  slug,
  companyName,
  isAdminOrInstructor,
  certificates,
}: {
  slug: string;
  companyName: string;
  isAdminOrInstructor: boolean;
  certificates: CertificateItem[];
}) {
  const [query, setQuery] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyResult, setVerifyResult] = useState<string | null>(null);

  const filtered = certificates.filter(
    (c) =>
      c.courseTitle.toLowerCase().includes(query.toLowerCase()) ||
      c.recipientName.toLowerCase().includes(query.toLowerCase()) ||
      c.certificateNo.toLowerCase().includes(query.toLowerCase())
  );

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyCode.trim()) return;
    setVerifyResult("Verifying...");
    try {
      const res = await fetch(`/api/lms/certificates?certificateNo=${encodeURIComponent(verifyCode.trim())}`);
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setVerifyResult(
          `Verified: ${json.data.recipientName} completed "${json.data.courseTitle}" (${new Date(
            json.data.issuedAt
          ).toLocaleDateString()})`
        );
      } else {
        setVerifyResult("Certificate not found or revoked.");
      }
    } catch {
      setVerifyResult("Verification failed.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 md:p-8 max-w-6xl mx-auto space-y-6 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href={`/admin/${slug}`} className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-600 hover:underline mb-2">
            <ArrowLeftIcon className="w-4 h-4" /> Back to Dashboard
          </Link>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <CheckBadgeIcon className="w-7 h-7 text-amber-500" />
            {isAdminOrInstructor ? "Academy Certificate Registry" : "My Earned Certificates"}
          </h1>
          <p className="text-sm text-slate-500">{companyName}</p>
        </div>

        <form onSubmit={handleVerify} className="flex items-center gap-2">
          <input
            type="text"
            value={verifyCode}
            onChange={(e) => setVerifyCode(e.target.value)}
            placeholder="Verify CERT-..."
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
          <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-purple-600 text-white text-xs font-bold">
            Verify
          </button>
        </form>
      </div>

      {verifyResult && (
        <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-800 dark:text-indigo-200">
          {verifyResult}
        </div>
      )}

      <div className="relative max-w-sm">
        <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by learner, course, or certificate no..."
          className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center space-y-2">
          <CheckBadgeIcon className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="font-bold text-slate-700 dark:text-slate-200">No certificates issued yet</p>
          <p className="text-xs text-slate-500">Complete all lessons in a course to earn your completion certificate.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((cert) => (
            <div
              key={cert.id}
              className="bg-white dark:bg-slate-900 border-2 border-amber-200/70 dark:border-amber-900/50 rounded-3xl p-6 space-y-3 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 font-mono">
                  {cert.certificateNo}
                </span>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white inline-flex items-center gap-1"
                >
                  <PrinterIcon className="w-4 h-4" /> Print
                </button>
              </div>
              <div>
                <p className="text-xs text-slate-400 uppercase font-bold">Awarded To</p>
                <p className="text-lg font-extrabold text-slate-900 dark:text-white">{cert.recipientName}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400 uppercase font-bold">Course Completed</p>
                <p className="text-sm font-bold text-purple-700 dark:text-purple-300">{cert.courseTitle}</p>
              </div>
              <p className="text-[11px] text-slate-400">
                Issued on {new Date(cert.issuedAt).toLocaleDateString()} &bull; {companyName}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
