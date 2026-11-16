"use client";

import React, { useState } from "react";
import Link from "next/link";
import { UserGroupIcon, CheckBadgeIcon, ArrowLeftIcon, PlusCircleIcon } from "@heroicons/react/24/outline";

interface CohortItem {
  id: string;
  cohortName: string;
  programmeId: string | null;
  startDate: string;
  endDate: string;
  capacity: number;
  employerSponsor: string;
}

interface PracticalItem {
  id: string;
  traineeName: string;
  competencyOutcome: string;
  notes: string;
  assessorName: string;
  evaluatedAt: string;
}

export default function CohortsClient({
  slug,
  companyId,
  companyName,
  initialCohorts,
  initialPracticals,
  programmes,
}: {
  slug: string;
  companyId: string;
  companyName: string;
  initialCohorts: CohortItem[];
  initialPracticals: PracticalItem[];
  programmes: Array<{ id: string; title: string }>;
}) {
  const [cohorts, setCohorts] = useState<CohortItem[]>(initialCohorts);
  const [practicals, setPracticals] = useState<PracticalItem[]>(initialPracticals);
  const [cohortName, setCohortName] = useState("");
  const [programmeId, setProgrammeId] = useState(programmes[0]?.id || "");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [capacity, setCapacity] = useState("30");
  const [employerSponsor, setEmployerSponsor] = useState("");

  const [traineeName, setTraineeName] = useState("");
  const [selectedCohortId, setSelectedCohortId] = useState(initialCohorts[0]?.id || "");
  const [outcome, setOutcome] = useState<"COMPETENT" | "NOT_YET_COMPETENT">("COMPETENT");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const handleCreateCohort = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cohortName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/training/cohorts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          action: "CREATE_COHORT",
          cohortName: cohortName.trim(),
          programmeId: programmeId || null,
          startDate,
          endDate,
          capacity: Number(capacity || 30),
          employerSponsor: employerSponsor.trim(),
        }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setCohorts((prev) => [
          {
            id: json.data.id,
            cohortName: cohortName.trim(),
            programmeId: programmeId || null,
            startDate,
            endDate,
            capacity: Number(capacity || 30),
            employerSponsor: employerSponsor.trim(),
          },
          ...prev,
        ]);
        setCohortName("");
        setEmployerSponsor("");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPractical = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!traineeName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/training/cohorts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          action: "RECORD_PRACTICAL",
          cohortId: selectedCohortId || null,
          traineeName: traineeName.trim(),
          competencyOutcome: outcome,
          notes: notes.trim(),
        }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setPracticals((prev) => [
          {
            id: json.data.id,
            traineeName: traineeName.trim(),
            competencyOutcome: outcome,
            notes: notes.trim(),
            assessorName: "You",
            evaluatedAt: new Date().toISOString(),
          },
          ...prev,
        ]);
        setTraineeName("");
        setNotes("");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 md:p-8 max-w-6xl mx-auto space-y-8 font-sans">
      <div>
        <Link href={`/admin/${slug}`} className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-600 hover:underline mb-2">
          <ArrowLeftIcon className="w-4 h-4" /> Back to Dashboard
        </Link>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <UserGroupIcon className="w-7 h-7 text-indigo-600" />
          Training Cohorts &amp; Practical Evaluations
        </h1>
        <p className="text-sm text-slate-500">{companyName}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Create Cohort */}
        <form onSubmit={handleCreateCohort} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4">
          <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <PlusCircleIcon className="w-5 h-5 text-indigo-600" /> Create Intake Cohort
          </h2>
          <input
            type="text"
            value={cohortName}
            onChange={(e) => setCohortName(e.target.value)}
            placeholder="Cohort Name (e.g. Jan 2027 Electrical Intake)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            required
          />
          <select
            value={programmeId}
            onChange={(e) => setProgrammeId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          >
            <option value="">Select Training Programme (optional)</option>
            {programmes.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-2">
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
            <input type="number" value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="Capacity" className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
          </div>
          <input
            type="text"
            value={employerSponsor}
            onChange={(e) => setEmployerSponsor(e.target.value)}
            placeholder="Employer / Industry Sponsor (optional)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          />
          <button type="submit" disabled={saving} className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">
            Create Cohort
          </button>
        </form>

        {/* Record Practical Evaluation */}
        <form onSubmit={handleRecordPractical} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4">
          <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CheckBadgeIcon className="w-5 h-5 text-emerald-600" /> Record Practical Competency
          </h2>
          <input
            type="text"
            value={traineeName}
            onChange={(e) => setTraineeName(e.target.value)}
            placeholder="Trainee Full Name"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            required
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={selectedCohortId}
              onChange={(e) => setSelectedCohortId(e.target.value)}
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            >
              <option value="">Any Cohort</option>
              {cohorts.map((c) => (
                <option key={c.id} value={c.id}>{c.cohortName}</option>
              ))}
            </select>
            <select
              value={outcome}
              onChange={(e) => setOutcome(e.target.value as any)}
              className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
            >
              <option value="COMPETENT">COMPETENT</option>
              <option value="NOT_YET_COMPETENT">NOT YET COMPETENT</option>
            </select>
          </div>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Workshop / practical assessment notes..."
            rows={2}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
          />
          <button type="submit" disabled={saving} className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
            Save Practical Evaluation
          </button>
        </form>
      </div>

      {/* Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-3">
          <h3 className="font-bold text-slate-900 dark:text-white text-sm">Active Cohorts ({cohorts.length})</h3>
          {cohorts.length === 0 ? (
            <p className="text-xs text-slate-400">No cohorts created yet.</p>
          ) : (
            cohorts.map((c) => (
              <div key={c.id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1">
                <div className="flex justify-between font-bold text-slate-900 dark:text-white">
                  <span>{c.cohortName}</span>
                  <span className="text-indigo-600">Cap: {c.capacity}</span>
                </div>
                <p className="text-slate-500">
                  {c.startDate || "TBD"} → {c.endDate || "TBD"} {c.employerSponsor ? `• Sponsor: ${c.employerSponsor}` : ""}
                </p>
              </div>
            ))
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-3">
          <h3 className="font-bold text-slate-900 dark:text-white text-sm">Recent Practical Sign-Offs ({practicals.length})</h3>
          {practicals.length === 0 ? (
            <p className="text-xs text-slate-400">No practical evaluations recorded yet.</p>
          ) : (
            practicals.map((p) => (
              <div key={p.id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs space-y-1">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-slate-900 dark:text-white">{p.traineeName}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    p.competencyOutcome === "COMPETENT"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-amber-100 text-amber-700"
                  }`}>
                    {p.competencyOutcome}
                  </span>
                </div>
                {p.notes && <p className="text-slate-500">{p.notes}</p>}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
