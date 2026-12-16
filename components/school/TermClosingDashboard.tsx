"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircleIcon,
  ClockIcon,
  LockClosedIcon,
  LockOpenIcon,
  DocumentCheckIcon,
} from "@heroicons/react/24/outline";

interface TermClosingDashboardProps {
  companyId: string;
  slug: string;
}

export default function TermClosingDashboard({
  companyId,
  slug,
}: TermClosingDashboardProps) {
  const [terms, setTerms] = useState<Array<{ id: string; name: string; lifecycleStatus?: string }>>([]);
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [readiness, setReadiness] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!companyId) return;
    fetch(`/api/school/ai/command?companyId=${encodeURIComponent(companyId)}&slug=${encodeURIComponent(slug)}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.success && Array.isArray(j.terms) && j.terms.length > 0) {
          setTerms(j.terms);
          setSelectedTermId(j.terms[0].id);
        }
      })
      .catch(() => {});
  }, [companyId, slug]);

  const loadReadiness = async (termId: string) => {
    if (!termId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/school/term-closing?companyId=${encodeURIComponent(companyId)}&slug=${encodeURIComponent(slug)}&termId=${encodeURIComponent(termId)}`
      );
      const json = await res.json();
      if (json.success) setReadiness(json.data);
    } catch {}
    setLoading(false);
  };

  useEffect(() => {
    if (selectedTermId) loadReadiness(selectedTermId);
  }, [selectedTermId]);

  const handleAction = async (action: "PUBLISH" | "CLOSE" | "REOPEN", forceClose = false) => {
    if (!selectedTermId) return;
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/school/term-closing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          slug,
          termId: selectedTermId,
          action,
          forceClose,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setStatusMsg(json.message || `Term ${action.toLowerCase()} completed.`);
        await loadReadiness(selectedTermId);
      } else {
        setStatusMsg(json.error || json.message || "Operation blocked");
      }
    } catch {}
    setLoading(false);
  };

  if (terms.length === 0) return null;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <DocumentCheckIcon className="w-3.5 h-3.5" />
            End-of-Term Readiness & Closing
          </span>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Term Closing Checklist
          </h3>
        </div>

        <select
          value={selectedTermId}
          onChange={(e) => setSelectedTermId(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold"
        >
          {terms.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 px-3.5 py-2 text-xs font-bold text-indigo-800 dark:text-indigo-200">
          {statusMsg}
        </div>
      )}

      {readiness && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(readiness.checks || []).map((c: any) => (
              <div
                key={c.key}
                className={`rounded-xl border p-3 flex items-start gap-2.5 text-xs ${
                  c.status === "COMPLETE"
                    ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20"
                    : "border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20"
                }`}
              >
                {c.status === "COMPLETE" ? (
                  <CheckCircleIcon className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <ClockIcon className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{c.label}</p>
                  <p className="text-slate-600 dark:text-slate-300">{c.detail}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Status:{" "}
              <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300">
                {readiness.lifecycleStatus}
              </span>
            </span>

            <div className="flex flex-wrap gap-2">
              {readiness.lifecycleStatus !== "CLOSED" ? (
                <>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleAction("PUBLISH")}
                    className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                  >
                    Publish Results & Snapshots
                  </button>
                  <button
                    type="button"
                    disabled={loading || !readiness.isReadyToClose}
                    onClick={() => handleAction("CLOSE")}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                  >
                    <LockClosedIcon className="w-3.5 h-3.5" />
                    Close Term
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleAction("REOPEN")}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
                >
                  <LockOpenIcon className="w-3.5 h-3.5" />
                  Authorized Reopen
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
