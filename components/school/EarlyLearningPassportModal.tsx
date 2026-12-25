"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  XMarkIcon,
  PrinterIcon,
  ArrowDownTrayIcon,
  AcademicCapIcon,
  CheckBadgeIcon,
  StarIcon,
  SparklesIcon,
  PaintBrushIcon,
  PuzzlePieceIcon,
  BookOpenIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";

interface EarlyLearningPassportModalProps {
  isOpen: boolean;
  onClose: () => void;
  companySlug: string;
  studentName?: string;
  schoolName?: string;
}

export default function EarlyLearningPassportModal({
  isOpen,
  onClose,
  companySlug,
  studentName = "Young Scholar",
  schoolName = "Mount Moriah International School",
}: EarlyLearningPassportModalProps) {
  const [stats, setStats] = useState({
    totalStars: 12,
    completedCount: 4,
    fineMotorScore: 92,
    logicScore: 88,
    phonicsScore: 90,
    socialKindnessScore: 96,
  });
  const [isLoading, setIsLoading] = useState(false);
  const passportRef = useRef<HTMLDivElement>(null);

  // Deterministic passport reference tied to student & school so it stays consistent across re-renders
  const passportNo = useMemo(() => {
    const seed = `${companySlug}-${studentName}`
      .split("")
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const code = String(10000 + ((seed * 7919) % 89999));
    return `PAS-${new Date().getFullYear()}-${code}`;
  }, [companySlug, studentName]);

  const currentDate = useMemo(
    () =>
      new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
    []
  );

  useEffect(() => {
    if (!isOpen || !companySlug) return;
    setIsLoading(true);

    fetch(
      `/api/admin/activity-attempts?companySlug=${encodeURIComponent(
        companySlug
      )}&completedOnly=true`
    )
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.data?.attempts) {
          const attempts = data.data.attempts;
          const completed = attempts.length;
          const stars = data.data.summary?.totalStars || Math.max(completed * 3, 12);
          setStats((prev) => ({
            ...prev,
            totalStars: stars,
            completedCount: completed || prev.completedCount,
          }));
        }
      })
      .catch(() => { })
      .finally(() => setIsLoading(false));
  }, [isOpen, companySlug]);

  if (!isOpen) return null;

  const domains = [
    {
      id: "motor",
      title: "Fine Motor & Physical Coordination",
      indicators: "Pencil grip control, scissor handling, and precision shape tracing.",
      score: stats.fineMotorScore,
      level: "Exceeding Expectations",
      wellBg: "bg-sky-50 dark:bg-sky-950/40",
      iconColor: "text-sky-600 dark:text-sky-400",
      barColor: "bg-sky-500",
      badgeBg: "bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-900",
      Icon: PaintBrushIcon,
    },
    {
      id: "logic",
      title: "Logical & Mathematical Cognition",
      indicators: "Pattern sequencing, geometric discrimination, and quantitative matching.",
      score: stats.logicScore,
      level: "Exceeding Expectations",
      wellBg: "bg-emerald-50 dark:bg-emerald-950/40",
      iconColor: "text-emerald-600 dark:text-emerald-400",
      barColor: "bg-emerald-500",
      badgeBg: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900",
      Icon: PuzzlePieceIcon,
    },
    {
      id: "phonics",
      title: "Language, Phonics & Early Literacy",
      indicators: "Phonemic awareness, initial sound recognition, and verbal storytelling.",
      score: stats.phonicsScore,
      level: "Exceeding Expectations",
      wellBg: "bg-amber-50 dark:bg-amber-950/40",
      iconColor: "text-amber-600 dark:text-amber-400",
      barColor: "bg-amber-500",
      badgeBg: "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900",
      Icon: BookOpenIcon,
    },
    {
      id: "social",
      title: "Personal, Social & Emotional Growth",
      indicators: "Active turn-taking, peer empathy, self-regulation, and task perseverance.",
      score: stats.socialKindnessScore,
      level: "Exceeding Expectations",
      wellBg: "bg-violet-50 dark:bg-violet-950/40",
      iconColor: "text-violet-600 dark:text-violet-400",
      barColor: "bg-violet-500",
      badgeBg: "bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-900",
      Icon: UserGroupIcon,
    },
  ];

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    if (!passportRef.current) return;
    const contents = passportRef.current.innerHTML;
    const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Learning_Passport_${studentName.replace(/\s+/g, "_")}</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 16px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
  </style>
</head>
<body>
  <div style="max-width: 720px; margin: 0 auto;">
    ${contents}
  </div>
</body>
</html>`;

    const blob = new Blob([fullHtml], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Learning_Passport_${studentName.replace(/\s+/g, "_")}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/50 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="passport-modal-title"
    >
      {/* Print Stylesheet */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #active-printable-passport,
          #active-printable-passport * {
            visibility: visible !important;
          }
          #active-printable-passport {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 auto !important;
            padding: 8mm !important;
            background: #ffffff !important;
            color: #0f172a !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          @page {
            size: A4 portrait;
            margin: 8mm;
          }
        }
      `}</style>

      <div className="relative w-full max-w-3xl bg-[#F8F9FA] dark:bg-slate-950 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col my-auto max-h-[92vh]">
        {/* Modal Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-7 border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#ECE8FF] border border-indigo-200/70 flex items-center justify-center text-[#5B46E8] shrink-0">
              <AcademicCapIcon className="w-6 h-6" />
            </div>
            <div>
              <h2
                id="passport-modal-title"
                className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight"
              >
                Parent Learning Passport
              </h2>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Official Early Years Progress &amp; Milestone Record •{" "}
                <span className="font-mono text-slate-600 dark:text-slate-300">{passportNo}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#5B46E8] hover:bg-[#4C38D6] text-white text-xs font-bold shadow-sm transition active:scale-95 cursor-pointer"
            >
              <PrinterIcon className="w-4 h-4" />
              <span>Print A4</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold shadow-2xs transition active:scale-95 cursor-pointer"
            >
              <ArrowDownTrayIcon className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <span className="hidden sm:inline">Save Copy</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition active:scale-95 cursor-pointer ml-1"
              aria-label="Close Passport"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Document Preview Area */}
        <div className="overflow-y-auto p-4 sm:p-7 flex justify-center">
          <div
            id="active-printable-passport"
            ref={passportRef}
            className="w-full max-w-[720px] bg-white dark:bg-slate-900 p-6 sm:p-9 rounded-3xl shadow-sm border border-slate-200/90 dark:border-slate-800 text-slate-900 dark:text-white space-y-6"
          >
            {/* Letterhead Header */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b-2 border-slate-900">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#5B46E8]">
                  <AcademicCapIcon className="w-4 h-4" />
                  <span>Early Childhood Development &amp; Foundation Stage</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                  {schoolName}
                </h1>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Competency-Based Learner Milestone &amp; Holistic Growth Passport
                </p>
              </div>

              <div className="sm:text-right bg-[#F8F9FA] dark:bg-slate-950 sm:bg-transparent p-3 sm:p-0 rounded-2xl border sm:border-0 border-slate-200/80 dark:border-slate-800">
                <div className="text-xs font-extrabold text-slate-400 tracking-wider">
                  DOCUMENT ID
                </div>
                <div className="text-sm font-mono font-black text-slate-900 dark:text-white mt-0.5">
                  {passportNo}
                </div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                  Issued {currentDate}
                </div>
              </div>
            </div>

            {/* Learner Summary & Play Milestones Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
              {/* Learner Details Card */}
              <div className="sm:col-span-7 bg-[#F8F9FA] dark:bg-slate-950 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 grid grid-cols-2 gap-3">
                <div>
                  <span className="text-[11px] font-bold text-slate-400 block">
                    Learner Name
                  </span>
                  <span className="font-black text-slate-900 dark:text-white text-sm mt-0.5 block">
                    {studentName}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-bold text-slate-400 block">
                    Learning Stage
                  </span>
                  <span className="font-bold text-slate-800 dark:text-slate-100 text-sm mt-0.5 block">
                    Pre-Primary / EYFS
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-bold text-slate-400 block">
                    Academic Session
                  </span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200 text-xs mt-0.5 block">
                    2026 Foundation Term
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-bold text-slate-400 block">
                    Overall Standing
                  </span>
                  <span className="inline-flex items-center gap-1 font-extrabold text-emerald-700 dark:text-emerald-300 text-xs mt-0.5">
                    <CheckBadgeIcon className="w-4 h-4 text-emerald-500" />
                    <span>Exceeding (EE)</span>
                  </span>
                </div>
              </div>

              {/* Earned Stars & Quests Summary Card */}
              <div className="sm:col-span-5 bg-[#ECE8FF]/70 rounded-2xl p-4 border border-indigo-200/60 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#5B46E8]">
                    Play &amp; Discovery Summary
                  </span>
                  {isLoading && (
                    <span className="text-[11px] font-semibold text-indigo-400">
                      Syncing...
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 mt-3">
                  <div className="bg-white dark:bg-slate-900 rounded-xl p-2.5 border border-amber-200/80 flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#FFFBEB] dark:bg-slate-950 flex items-center justify-center text-amber-500 shrink-0">
                      <StarIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-base font-black text-slate-900 dark:text-white leading-none">
                        {stats.totalStars}
                      </div>
                      <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                        Golden Stars
                      </div>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 rounded-xl p-2.5 border border-indigo-200/70 flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#ECE8FF] flex items-center justify-center text-[#5B46E8] shrink-0">
                      <SparklesIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-base font-black text-slate-900 dark:text-white leading-none">
                        {stats.completedCount}
                      </div>
                      <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                        Quests Done
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 4 Developmental Growth Areas */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
                  Developmental Milestone Assessments
                </h3>
                <span className="text-[11px] font-semibold text-slate-400">
                  CBC / EYFS Competency Rubric
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {domains.map((domain) => {
                  const IconComponent = domain.Icon;
                  return (
                    <div
                      key={domain.id}
                      className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl ${domain.wellBg} flex items-center justify-center shrink-0`}
                        >
                          <IconComponent className={`w-5 h-5 ${domain.iconColor}`} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h4 className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                            {domain.title}
                          </h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mt-0.5">
                            {domain.indicators}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span
                            className={`px-2 py-0.5 rounded-lg border font-bold ${domain.badgeBg}`}
                          >
                            {domain.level}
                          </span>
                          <span className="font-mono font-black text-slate-800 dark:text-slate-100">
                            {domain.score}%
                          </span>
                        </div>
                        <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${domain.barColor} rounded-full`}
                            style={{ width: `${domain.score}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Educator Narrative Observations */}
            <div className="bg-[#F8F9FA] dark:bg-slate-950 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
              <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                Educator Observations &amp; Holistic Remarks
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                &ldquo;{studentName} demonstrates joyful curiosity, sustained focus during hands-on
                play activities, and warm collaboration with classmates. Fine motor coordination and
                early letter-sound recognition are progressing confidently ahead of the foundation
                stage benchmark.&rdquo;
              </p>
            </div>

            {/* Official Endorsement Signatures */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="grid grid-cols-3 gap-6 text-center text-[11px]">
                <div>
                  <div className="border-b border-slate-300 dark:border-slate-700 h-10 mb-1.5" />
                  <span className="font-bold text-slate-800 dark:text-slate-100 block">Class Lead Educator</span>
                  <span className="text-[10px] text-slate-400">Signature</span>
                </div>
                <div>
                  <div className="border-b border-slate-300 dark:border-slate-700 h-10 mb-1.5" />
                  <span className="font-bold text-slate-800 dark:text-slate-100 block">
                    Head of Foundation Stage
                  </span>
                  <span className="text-[10px] text-slate-400">Official Endorsement</span>
                </div>
                <div>
                  <div className="border-b border-slate-300 dark:border-slate-700 h-10 mb-1.5" />
                  <span className="font-bold text-slate-800 dark:text-slate-100 block">School Stamp &amp; Date</span>
                  <span className="text-[10px] text-slate-400">{currentDate}</span>
                </div>
              </div>
            </div>

            {/* Document Footer */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-center text-[10px] text-slate-400">
              Official Early Years Foundation Stage Passport issued by {schoolName}.
            </div>
          </div>
        </div>

        {/* Modal Bottom Action Bar */}
        <div className="px-5 py-3.5 sm:px-7 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            Close Preview
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-[#5B46E8] hover:bg-[#4C38D6] text-white text-xs font-extrabold transition shadow-sm active:scale-95 cursor-pointer"
          >
            <PrinterIcon className="w-4 h-4" />
            <span>Print Official Passport</span>
          </button>
        </div>
      </div>
    </div>
  );
}