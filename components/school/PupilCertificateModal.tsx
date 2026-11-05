"use client";

import React, { useRef } from "react";
import {
  XMarkIcon,
  PrinterIcon,
  ArrowDownTrayIcon,
  AcademicCapIcon,
  ShieldCheckIcon,
  PencilSquareIcon,
} from "@heroicons/react/24/outline";

export interface CertificateData {
  studentId?: string;
  companySlug?: string;
  studentName: string;
  activityTitle: string;
  category: string;
  schoolName?: string;
  starsEarned?: number;
  date?: string;
  artworkDataUrl?: string;
  certificateNumber?: string;
}

interface PupilCertificateModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: CertificateData;
}

export default function PupilCertificateModal({
  isOpen,
  onClose,
  data,
}: PupilCertificateModalProps) {
  const certificateRef = useRef<HTMLDivElement>(null);

  if (!isOpen) return null;

  const schoolName = data.schoolName || "Mount Moriah International School";
  const certificateNo =
    data.certificateNumber ||
    `CERT-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
  const issueDate =
    data.date ||
    new Date().toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    if (!certificateRef.current) return;
    const contents = certificateRef.current.innerHTML;
    const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Certificate_${certificateNo}</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 10mm;
    }
    body {
      font-family: 'Times New Roman', Times, Georgia, serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 24px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
  </style>
</head>
<body>
  ${contents}
</body>
</html>`;

    const blob = new Blob([fullHtml], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Certificate_${certificateNo}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto">
      {/* Exact Print Stylesheet */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #active-printable-certificate,
          #active-printable-certificate * {
            visibility: visible !important;
          }
          #active-printable-certificate {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            height: 100% !important;
            margin: 0 !important;
            padding: 12mm 16mm !important;
            background: #ffffff !important;
            box-shadow: none !important;
            border: 4px double #1e293b !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: space-between !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          @page {
            size: A4 landscape;
            margin: 8mm;
          }
        }
      `}</style>

      <div className="relative w-full max-w-4xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col my-4">
        {/* Top Control Bar */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50 shrink-0">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-slate-200 text-slate-800">
              <AcademicCapIcon className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Official Academic Certificate
              </h3>
              <p className="text-[11px] font-mono text-slate-500">#{certificateNo}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {data.studentId && data.companySlug && (
              <button
                onClick={() => {
                  window.location.href = `/admin/${data.companySlug}/pdf-editor?sourceType=CERTIFICATE&sourceId=${encodeURIComponent(data.studentId!)}`;
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition"
              >
                <PencilSquareIcon className="w-4 h-4" />
                <span>Edit PDF</span>
              </button>
            )}
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
            >
              <PrinterIcon className="w-4 h-4" />
              <span>Print Certificate</span>
            </button>
            <button
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition"
            >
              <ArrowDownTrayIcon className="w-4 h-4" />
              <span>Export HTML</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-800 rounded-lg transition ml-1"
              title="Close"
            >
              <XMarkIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Document Canvas (Landscape A4 Preview) */}
        <div className="overflow-x-auto p-4 sm:p-8 bg-slate-100/70 flex justify-center">
          <div
            id="active-printable-certificate"
            ref={certificateRef}
            className="w-full max-w-[840px] bg-white p-10 sm:p-14 border-4 border-double border-slate-800 text-slate-900 shadow-sm relative flex flex-col justify-between"
            style={{ minHeight: "560px" }}
          >
            {/* Header: Institution & Crest */}
            <div className="text-center space-y-1.5">
              <div className="text-[10px] font-sans font-bold uppercase tracking-widest text-slate-500">
                Department of Academic Affairs & Early Childhood Development
              </div>
              <h1 className="text-2xl sm:text-3xl font-serif font-black uppercase tracking-wider text-slate-900">
                {schoolName}
              </h1>
              <div className="flex items-center justify-center gap-3 py-1">
                <span className="h-px w-20 bg-slate-400" />
                <span className="text-[11px] font-serif uppercase tracking-widest text-slate-600 font-semibold">
                  Excellence &bull; Integrity &bull; Discovery
                </span>
                <span className="h-px w-20 bg-slate-400" />
              </div>
            </div>

            {/* Certificate Title */}
            <div className="text-center my-4 space-y-1">
              <h2 className="text-2xl sm:text-3xl font-serif italic text-slate-800 font-bold">
                Certificate of Merit & Achievement
              </h2>
              <p className="text-xs font-sans text-slate-500 uppercase tracking-widest">
                This official testimonial is conferred upon
              </p>
            </div>

            {/* Recipient Name */}
            <div className="text-center my-3">
              <div className="inline-block border-b-2 border-slate-900 pb-1 px-12">
                <h3 className="text-3xl sm:text-4xl font-serif font-bold text-slate-950 tracking-tight">
                  {data.studentName || "Distinguished Scholar"}
                </h3>
              </div>
            </div>

            {/* Achievement Citation */}
            <div className="text-center my-3 max-w-xl mx-auto space-y-2">
              <p className="text-xs sm:text-sm font-sans text-slate-700 leading-relaxed">
                in recognition of outstanding participation, demonstrated competency, and successful
                completion of the curricular assessment program:
              </p>
              <div className="inline-block px-4 py-1.5 bg-slate-50 border border-slate-300 rounded font-serif font-bold text-sm sm:text-base text-slate-900">
                {data.activityTitle}
              </div>
            </div>

            {/* Artwork thumbnail if present */}
            {data.artworkDataUrl && (
              <div className="my-2 flex justify-center">
                <img
                  src={data.artworkDataUrl}
                  alt="Portfolio Work"
                  className="max-h-20 border border-slate-300 p-1 rounded"
                />
              </div>
            )}

            {/* Signatures & Seal Grid */}
            <div className="pt-8 mt-4 border-t border-slate-300 grid grid-cols-3 gap-8 text-center text-xs">
              <div>
                <div className="border-b border-slate-400 pb-8 mb-1"></div>
                <span className="font-serif font-bold text-slate-900 block">Class Teacher / Mentor</span>
                <span className="text-[10px] font-sans text-slate-500">Instructor Signature</span>
              </div>

              <div className="flex flex-col items-center justify-end">
                <div className="w-16 h-16 rounded-full border-2 border-double border-slate-700 flex flex-col items-center justify-center p-1 mb-1">
                  <span className="text-[7px] font-bold uppercase tracking-wider text-slate-700 text-center leading-tight">
                    OFFICIAL
                    <br />
                    ACADEMY
                    <br />
                    SEAL
                  </span>
                </div>
                <span className="text-[9px] font-mono text-slate-500">NO: {certificateNo}</span>
              </div>

              <div>
                <div className="border-b border-slate-400 pb-8 mb-1"></div>
                <span className="font-serif font-bold text-slate-900 block">Head of School / Director</span>
                <span className="text-[10px] font-sans text-slate-500">Date: {issueDate}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer controls */}
        <div className="p-4 border-t border-slate-200 bg-white flex justify-between items-center shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition"
          >
            Close
          </button>
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition shadow-sm"
          >
            <PrinterIcon className="w-4 h-4" />
            <span>Print Official Certificate</span>
          </button>
        </div>
      </div>
    </div>
  );
}
