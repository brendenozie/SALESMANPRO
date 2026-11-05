"use client";

import React, { useState } from "react";
import toast from "react-hot-toast";
import { HiPrinter, HiArrowDownTray } from "react-icons/hi2";
import { FaWhatsapp } from "react-icons/fa";

interface ReportCardActionButtonsProps {
  studentId?: string;
  studentIds?: string[];
  studentName?: string;
  admissionNumber?: string;
  companyId?: string;
  termId?: string;
  classroomId?: string;
  className?: string;
  totalStudents?: number;
  isBatch?: boolean;
}

export default function ReportCardActionButtons({
  studentId,
  studentIds,
  studentName,
  companyId,
  termId,
  classroomId,
  totalStudents,
  isBatch = false,
}: ReportCardActionButtonsProps) {
  const [isSending, setIsSending] = useState(false);

  const handlePrint = () => {
    window.print();
  };

  const handleSendWhatsApp = async () => {
    setIsSending(true);
    const toastId = toast.loading(
      isBatch
        ? `Preparing WhatsApp notices for ${studentIds?.length || totalStudents} learners...`
        : `Sending WhatsApp report card for ${studentName || "learner"}...`
    );

    try {
      const res = await fetch("/api/admin/school/send-report-card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          studentIds,
          companyId,
          termId,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to dispatch WhatsApp alert");
      }

      toast.success(data.message, { id: toastId });

      // If single student direct link returned and not sent by Meta API, open WhatsApp
      if (!isBatch && data.data?.directUrl && !data.data?.sent) {
        window.open(data.data.directUrl, "_blank", "noopener,noreferrer");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to dispatch WhatsApp alert", { id: toastId });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex items-center gap-2 print:hidden">
      <button
        onClick={handlePrint}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition shadow-sm border border-slate-700"
      >
        <HiPrinter className="w-4 h-4 text-emerald-400" />
        {isBatch ? `Print All (${totalStudents || studentIds?.length})` : "Print Report Card"}
      </button>

      <button
        onClick={handleSendWhatsApp}
        disabled={isSending}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-md shadow-emerald-900/30 disabled:opacity-60"
      >
        <FaWhatsapp className="w-4 h-4 text-white" />
        {isSending
          ? "Dispatching..."
          : isBatch
          ? "WhatsApp All Parents"
          : "Send via WhatsApp"}
      </button>

      {isBatch && classroomId && termId && (
        <a
          href={`/api/school/reports/bulk-zip?classroomId=${classroomId}&termId=${termId}${
            companyId ? `&companyId=${companyId}` : ""
          }`}
          download
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition shadow-md shadow-indigo-900/30"
          title="Download all student reports and class broadsheet in a single ZIP file"
        >
          <HiArrowDownTray className="w-4 h-4 text-white" />
          Download Dossier (.zip)
        </a>
      )}
    </div>
  );
}

