"use client";

import React, { useState } from "react";
import {
  FiZap as Sparkles,
  FiAward as GraduationCap,
  FiCreditCard as Wallet,
  FiCalendar as CalendarCheck,
  FiBell as Bell,
  FiSend as Send,
  FiShield as ShieldCheck,
} from "react-icons/fi";

interface ParentAIAssistantProps {
  slug: string;
  companyId?: string;
  parentId?: string;
  loginCode?: string;
  childrenList?: Array<{
    id: string;
    firstName: string;
    lastName: string;
    admissionNumber: string;
    gradeLevel?: string;
  }>;
}

export default function ParentAIAssistant({
  slug,
  companyId,
  parentId,
  loginCode,
  childrenList = [],
}: ParentAIAssistantProps) {
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    childrenList[0]?.id || "",
  );
  const [question, setQuestion] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [response, setResponse] = useState<any>(null);
  const [error, setError] = useState<string>("");

  async function askParentAdvisor(promptOverride?: string) {
    const activeQuestion =
      promptOverride ||
      question ||
      "Give me a clear summary of my child's academic performance, attendance, and fee balance.";

    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/school/${slug}/parent-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          parentId,
          loginCode,
          studentId: selectedStudentId || childrenList[0]?.id,
          question: activeQuestion,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setError(data.error || "Could not retrieve child summary.");
      } else {
        setResponse(data);
      }
    } catch (e: any) {
      setError(e.message || "Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
              Parent AI Academic & Fee Advisor • Child-Scoped Privacy
            </div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">
              Ask About Your Child&apos;s Progress, Attendance & Fee Statements
            </h3>
          </div>
        </div>

        {childrenList.length > 1 && (
          <select
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {childrenList.map((child) => (
              <option key={child.id} value={child.id}>
                {child.firstName} {child.lastName} ({child.admissionNumber})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Quick Preset Prompts */}
      <div className="flex flex-wrap gap-2">
        {[
          {
            label: "Academic Progress & Weak Topics",
            prompt: "How is my child performing academically this term, and which subjects need home revision?",
            icon: GraduationCap,
          },
          {
            label: "Explain Fee Statement & Balance",
            prompt: "Explain my child's current fee statement, payments made, and remaining balance.",
            icon: Wallet,
          },
          {
            label: "Attendance & Punctuality",
            prompt: "What is my child's attendance rate this term?",
            icon: CalendarCheck,
          },
          {
            label: "School Announcements & Weekend Tips",
            prompt: "Summarize recent school announcements and give me 3 weekend revision tips for my child.",
            icon: Bell,
          },
        ].map((item, idx) => {
          const Icon = item.icon;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setQuestion(item.prompt);
                askParentAdvisor(item.prompt);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-emerald-400 hover:bg-emerald-50 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300"
            >
              <Icon className="h-3.5 w-3.5 text-emerald-600" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Custom Question Bar */}
      <div className="flex gap-2">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask any question about your child's grades, homework, attendance, or school fees..."
          className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
        <button
          type="button"
          disabled={loading}
          onClick={() => askParentAdvisor()}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          {loading ? "Analyzing..." : "Ask AI"}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {response && (
        <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-white p-3 shadow-sm dark:bg-slate-900">
              <div className="text-xs text-slate-500">Academic Average</div>
              <div className="text-lg font-extrabold text-indigo-600 dark:text-indigo-400">
                {response.metrics?.averageScorePercentage == null ? "—" : `${response.metrics.averageScorePercentage}%`}
              </div>
            </div>
            <div className="rounded-xl bg-white p-3 shadow-sm dark:bg-slate-900">
              <div className="text-xs text-slate-500">Attendance Rate</div>
              <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                {response.metrics?.attendanceRatePercentage == null ? "—" : `${response.metrics.attendanceRatePercentage}%`}
              </div>
            </div>
            <div className="rounded-xl bg-white p-3 shadow-sm dark:bg-slate-900">
              <div className="text-xs text-slate-500">Fees Paid</div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white">
                KES {(response.metrics?.totalFeePaid ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl bg-white p-3 shadow-sm dark:bg-slate-900">
              <div className="text-xs text-slate-500">Fee Balance</div>
              <div className="text-lg font-extrabold text-rose-600 dark:text-rose-400">
                KES {(response.metrics?.feeBalance ?? 0).toLocaleString()}
              </div>
            </div>
          </div>

          <div className="whitespace-pre-line text-sm leading-relaxed text-slate-800 dark:text-slate-200">
            {response.reply}
          </div>
        </div>
      )}
    </div>
  );
}

