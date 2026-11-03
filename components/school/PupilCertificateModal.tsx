"use client";

import React, { useRef } from "react";
import { HiXMark, HiPrinter, HiSparkles, HiStar } from "react-icons/hi2";

export interface CertificateData {
  studentName: string;
  activityTitle: string;
  category: string;
  schoolName?: string;
  starsEarned?: number;
  date?: string;
  artworkDataUrl?: string;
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
  const stars = data.starsEarned || 5;
  const issueDate = data.date || new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm overflow-y-auto">
      {/* Styles for print mode */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #printable-pupil-certificate,
          #printable-pupil-certificate * {
            visibility: visible !important;
          }
          #printable-pupil-certificate {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100vw !important;
            height: 100vh !important;
            margin: 0 !important;
            padding: 24px !important;
            background: #ffffff !important;
            box-shadow: none !important;
            border: 6px double #d97706 !important;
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

      <div className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border-4 border-amber-400 overflow-hidden flex flex-col my-8">
        {/* Modal Controls Header (Hidden in print) */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-amber-500 to-amber-600 text-white print:hidden">
          <div className="flex items-center gap-2">
            <HiSparkles className="w-6 h-6 text-yellow-200 animate-spin" />
            <span className="font-extrabold text-lg">Official Pupil Star Certificate</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 px-5 py-2.5 bg-white text-amber-900 rounded-2xl font-bold shadow-md hover:bg-amber-50 active:scale-95 transition"
            >
              <HiPrinter className="w-5 h-5 text-amber-600" />
              <span>Print Certificate 🖨️</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 text-white/80 hover:text-white hover:bg-black/10 rounded-full transition"
            >
              <HiXMark className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Printable Certificate Canvas */}
        <div
          id="printable-pupil-certificate"
          ref={certificateRef}
          className="p-8 sm:p-12 bg-[#fffdfa] text-slate-900 flex flex-col justify-between relative border-8 border-amber-200 m-2 rounded-2xl"
          style={{
            backgroundImage: "radial-gradient(#fef3c7 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        >
          {/* Ornate Gold Border Corners */}
          <div className="absolute top-3 left-3 w-8 h-8 border-t-4 border-l-4 border-amber-500 rounded-tl-lg" />
          <div className="absolute top-3 right-3 w-8 h-8 border-t-4 border-r-4 border-amber-500 rounded-tr-lg" />
          <div className="absolute bottom-3 left-3 w-8 h-8 border-b-4 border-l-4 border-amber-500 rounded-bl-lg" />
          <div className="absolute bottom-3 right-3 w-8 h-8 border-b-4 border-r-4 border-amber-500 rounded-br-lg" />

          {/* Certificate Header */}
          <div className="text-center space-y-2">
            <div className="inline-block px-4 py-1 bg-amber-100 text-amber-900 rounded-full text-xs font-black uppercase tracking-widest border border-amber-300">
              Early Childhood & Foundation Stage
            </div>
            <h1 className="text-3xl sm:text-4xl font-serif font-black text-amber-950 tracking-tight">
              {schoolName}
            </h1>
            <div className="flex items-center justify-center gap-2 py-1">
              <span className="h-0.5 w-16 bg-gradient-to-r from-transparent to-amber-500" />
              <HiSparkles className="w-5 h-5 text-amber-500" />
              <span className="text-xs uppercase font-bold text-amber-800 tracking-wider">
                Excellence • Curiosity • Discovery
              </span>
              <HiSparkles className="w-5 h-5 text-amber-500" />
              <span className="h-0.5 w-16 bg-gradient-to-l from-transparent to-amber-500" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-serif italic text-amber-700 font-bold pt-2">
              Certificate of Achievement
            </h2>
          </div>

          {/* Body Content */}
          <div className="text-center my-6 space-y-4">
            <p className="text-sm sm:text-base text-slate-600 font-medium">
              This proud certificate is warmly awarded to our superstar learner
            </p>

            <div className="inline-block border-b-4 border-amber-500 px-8 py-2">
              <h3 className="text-3xl sm:text-4xl font-black text-indigo-950 font-serif">
                {data.studentName || "Young Explorer"}
              </h3>
            </div>

            <p className="text-sm sm:text-base text-slate-700 max-w-xl mx-auto leading-relaxed">
              for wonderful enthusiasm, curiosity, and completing the early learning activity
            </p>

            <div className="inline-flex items-center gap-2 px-6 py-2 bg-amber-50 rounded-2xl border border-amber-200">
              <span className="text-lg">🌟</span>
              <span className="font-extrabold text-base sm:text-lg text-amber-950 font-sans">
                {data.activityTitle}
              </span>
              <span className="text-lg">🌟</span>
            </div>

            {/* If Artwork Snapshot exists (e.g. from Drawing activity) */}
            {data.artworkDataUrl && (
              <div className="my-3 flex flex-col items-center">
                <div className="p-2 bg-white rounded-xl shadow border-2 border-amber-300 max-w-[200px] max-h-[140px] overflow-hidden">
                  <img
                    src={data.artworkDataUrl}
                    alt="Pupil Artwork"
                    className="max-h-[120px] object-contain rounded"
                  />
                </div>
                <span className="text-[10px] text-amber-800 font-bold mt-1">Pupil Artwork Creation</span>
              </div>
            )}

            {/* Stars Row */}
            <div className="flex items-center justify-center gap-1.5 pt-2">
              {Array.from({ length: Math.min(stars, 5) }).map((_, i) => (
                <HiStar key={i} className="w-8 h-8 text-amber-400 drop-shadow fill-current" />
              ))}
            </div>
          </div>

          {/* Footer & Signature Section */}
          <div className="grid grid-cols-3 items-end pt-6 border-t-2 border-amber-200/60 mt-4 text-center">
            {/* Date */}
            <div>
              <p className="text-sm font-bold text-slate-800 font-serif border-b border-slate-400 pb-1 mx-4">
                {issueDate}
              </p>
              <p className="text-[11px] font-semibold text-slate-500 mt-1 uppercase tracking-wider">
                Date Awarded
              </p>
            </div>

            {/* Official Ribbon Badge */}
            <div className="flex flex-col items-center">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 border-4 border-amber-600 shadow-md flex items-center justify-center text-center p-2 text-white">
                <div className="text-[9px] sm:text-[10px] font-black uppercase leading-tight tracking-tighter">
                  Mount Moriah<br />⭐ Star ⭐<br />Pupil
                </div>
              </div>
            </div>

            {/* Teacher Signature */}
            <div>
              <p className="text-sm font-bold text-slate-800 font-serif border-b border-slate-400 pb-1 mx-4 italic">
                Early Years Educator
              </p>
              <p className="text-[11px] font-semibold text-slate-500 mt-1 uppercase tracking-wider">
                Class Teacher
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

