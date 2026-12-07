"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckBadgeIcon, MagnifyingGlassIcon, ArrowLeftIcon, ArrowDownTrayIcon, DocumentTextIcon, PlusCircleIcon, TrashIcon } from "@heroicons/react/24/outline";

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
  companyId,
  companyName,
  isAdminOrInstructor,
  courses = [],
  certificates: initialCertificates,
}: {
  slug: string;
  companyId: string;
  companyName: string;
  isAdminOrInstructor: boolean;
  courses?: Array<{ id: string; title: string }>;
  certificates: CertificateItem[];
}) {
  const [certificates, setCertificates] = useState<CertificateItem[]>(initialCertificates);
  const [query, setQuery] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyResult, setVerifyResult] = useState<string | null>(null);
  const [issueCourseId, setIssueCourseId] = useState(courses[0]?.id || "");
  const [recipientName, setRecipientName] = useState("");
  const [issuing, setIssuing] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const handleManualIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedCourse = courses.find((c) => c.id === issueCourseId);
    if (!selectedCourse || !recipientName.trim()) return;
    setIssuing(true);
    setActionMsg(null);
    try {
      const res = await fetch("/api/lms/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          courseId: selectedCourse.id,
          courseTitle: selectedCourse.title,
          recipientName: recipientName.trim(),
          adminOverride: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setActionMsg(json.message || "Failed to issue certificate.");
        return;
      }
      if (json.data) {
        setCertificates((prev) => [
          {
            id: json.data.id,
            certificateNo: json.data.certificateNo,
            courseId: json.data.courseId,
            courseTitle: json.data.courseTitle,
            recipientName: json.data.recipientName,
            issuedAt: json.data.issuedAt || new Date().toISOString(),
          },
          ...prev.filter((c) => c.id !== json.data.id),
        ]);
        setRecipientName("");
        setActionMsg(`Certificate ${json.data.certificateNo} issued.`);
      }
    } catch {
      setActionMsg("Network error issuing certificate.");
    } finally {
      setIssuing(false);
    }
  };

  const handleRevoke = async (cert: CertificateItem) => {
    if (!confirm(`Revoke certificate ${cert.certificateNo} for ${cert.recipientName}?`)) return;
    setActionMsg(null);
    try {
      const res = await fetch(`/api/lms/certificates?id=${encodeURIComponent(cert.id)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setActionMsg(json.message || "Failed to revoke certificate.");
        return;
      }
      setCertificates((prev) => prev.filter((c) => c.id !== cert.id));
      setActionMsg(`Certificate ${cert.certificateNo} revoked.`);
    } catch {
      setActionMsg("Network error revoking certificate.");
    }
  };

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

        <div className="flex flex-wrap items-center gap-2">
          {isAdminOrInstructor && (
            <Link
              href={`/admin/${slug}/document-settings`}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              PDF Templates &amp; Branding
            </Link>
          )}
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
      </div>

      {verifyResult && (
        <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-800 dark:text-indigo-200">
          {verifyResult}
        </div>
      )}

      {actionMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          {actionMsg}
        </div>
      )}

      {isAdminOrInstructor && courses.length > 0 && (
        <form
          onSubmit={handleManualIssue}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
        >
          <select
            value={issueCourseId}
            onChange={(e) => setIssueCourseId(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={recipientName}
            onChange={(e) => setRecipientName(e.target.value)}
            placeholder="Recipient full name..."
            className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            required
          />
          <button
            type="submit"
            disabled={issuing}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <PlusCircleIcon className="w-4 h-4" />
            {issuing ? "Issuing..." : "Issue Certificate"}
          </button>
        </form>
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
                <div className="flex items-center gap-3">
                  <a
                    href={`/api/documents/CERTIFICATE/${cert.id}/pdf?companyId=${encodeURIComponent(companyId)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                  >
                    <DocumentTextIcon className="w-4 h-4" /> Preview
                  </a>
                  <a
                    href={`/api/documents/CERTIFICATE/${cert.id}/pdf?download=true&companyId=${encodeURIComponent(companyId)}`}
                    download={`${cert.certificateNo}.pdf`}
                    className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                  >
                    <ArrowDownTrayIcon className="w-4 h-4" /> Download PDF
                  </a>
                  {isAdminOrInstructor && (
                    <button
                      type="button"
                      onClick={() => handleRevoke(cert)}
                      className="text-xs font-bold text-rose-500 hover:text-rose-700 inline-flex items-center gap-1"
                      title="Revoke certificate"
                    >
                      <TrashIcon className="w-4 h-4" /> Revoke
                    </button>
                  )}
                </div>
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
