"use client";

import React, { useState } from "react";
import toast from "react-hot-toast";
import {
  CalendarDaysIcon,
  CheckCircleIcon,
  BoltIcon,
  PlusIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";

interface Props {
  companyId: string;
  educator: any | null;
  allTrainers: any[];
  initialBookings: any[];
  initialPlans: any[];
  members: Array<{ id: string; user?: { name?: string | null; email?: string | null } | null }>;
}

export default function TrainerPortalClient({
  companyId,
  educator,
  allTrainers,
  initialBookings,
  initialPlans,
  members,
}: Props) {
  const [bookings, setBookings] = useState(initialBookings);
  const [plans, setPlans] = useState(initialPlans);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [showAssessModal, setShowAssessModal] = useState(false);
  const [assessForm, setAssessForm] = useState({
    consumerId: members[0]?.id || "",
    weightKg: "",
    bodyFatPct: "",
    restingHr: "",
    goals: "",
    strengthNotes: "",
  });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [planForm, setPlanForm] = useState({
    title: "",
    description: "",
    consumerId: members[0]?.id || "",
    trainerId: educator?.id || allTrainers[0]?.id || "",
    weeksCount: "4",
    difficulty: "INTERMEDIATE",
  });

  const handleSessionStatus = async (bookingId: string, status: "COMPLETED" | "CONFIRMED" | "CANCELLED") => {
    setBusyId(bookingId);
    try {
      const res = await fetch(`/api/admin/fitness-bookings/${bookingId}?companyId=${companyId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.message || "Failed to update session");
        return;
      }
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, status } : b)));
      toast.success(`Session marked ${status}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/admin/fitness-workouts?companyId=${companyId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "plan", ...planForm }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      toast.error(json.message || "Failed to assign plan");
      return;
    }
    setPlans((prev) => [json.data, ...prev]);
    setShowPlanModal(false);
    setPlanForm({
      title: "",
      description: "",
      consumerId: members[0]?.id || "",
      trainerId: educator?.id || allTrainers[0]?.id || "",
      weeksCount: "4",
      difficulty: "INTERMEDIATE",
    });
    toast.success("Workout plan assigned to member");
  };

  const handleRecordAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/admin/fitness-assessments?companyId=${companyId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...assessForm,
        trainerId: educator?.id || undefined,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      toast.error(json.message || "Failed to record assessment");
      return;
    }
    setShowAssessModal(false);
    setAssessForm({
      consumerId: members[0]?.id || "",
      weightKg: "",
      bodyFatPct: "",
      restingHr: "",
      goals: "",
      strengthNotes: "",
    });
    toast.success("Fitness assessment saved");
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 p-6 md:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarDaysIcon className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
            Trainer Portal {educator?.user?.name ? `— ${educator.user.name}` : ""}
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
            Manage your coaching schedule, mark completed sessions, and assign training programmes.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowAssessModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-800 dark:text-white text-sm font-semibold border border-slate-200 dark:border-zinc-700"
          >
            <PlusIcon className="w-4 h-4" /> Record Assessment
          </button>
          <button
            onClick={() => setShowPlanModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
          >
            <PlusIcon className="w-4 h-4" /> Assign Workout Plan
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4 shadow-sm">
          <h2 className="font-bold text-slate-900 dark:text-white text-base">Upcoming & Recent Sessions ({bookings.length})</h2>
          <div className="divide-y divide-slate-100 dark:divide-zinc-800">
            {bookings.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-zinc-500">No sessions scheduled yet.</p>
            ) : (
              bookings.map((b) => {
                const memberName = b.consumer?.user?.name || b.client?.user?.name || "Member";
                return (
                  <div key={b.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white text-sm">{b.title}</p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Member: {memberName} • {b.bookingType} • {new Date(b.startTime).toLocaleString()}
                      </p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">
                        {b.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {b.status !== "COMPLETED" && (
                        <button
                          disabled={busyId === b.id}
                          onClick={() => handleSessionStatus(b.id, "COMPLETED")}
                          className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-600/20 dark:text-emerald-400 dark:hover:bg-emerald-600/30 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <CheckCircleIcon className="w-4 h-4" /> Complete
                        </button>
                      )}
                      {b.status !== "CANCELLED" && (
                        <button
                          disabled={busyId === b.id}
                          onClick={() => handleSessionStatus(b.id, "CANCELLED")}
                          className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-600/20 dark:text-rose-400 dark:hover:bg-rose-600/30 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <XCircleIcon className="w-4 h-4" /> Cancel
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4 shadow-sm">
          <h2 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-2">
            <BoltIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400" /> Assigned Training Plans ({plans.length})
          </h2>
          <div className="space-y-3">
            {plans.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-zinc-500">No training plans assigned yet.</p>
            ) : (
              plans.map((p) => (
                <div key={p.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-sm text-slate-900 dark:text-white">{p.title}</span>
                    <span className="text-[11px] text-emerald-600 dark:text-emerald-400">{p.status}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">Member: {p.consumer?.user?.name || "Unassigned"}</p>
                  <p className="text-xs text-slate-400 dark:text-zinc-500">{p.weeksCount} weeks • {p.difficulty}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {showPlanModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleAssignPlan} className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 w-full max-w-md space-y-3 shadow-xl">
            <h2 className="font-bold text-lg text-slate-900 dark:text-white">Assign Workout Plan</h2>
            <input required placeholder="Plan Title" value={planForm.title} onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
            <textarea placeholder="Goals / Instructions" value={planForm.description} onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" rows={2} />
            <select required value={planForm.consumerId} onChange={(e) => setPlanForm({ ...planForm, consumerId: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm">
              <option value="">Select Member...</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.user?.name || m.user?.email || m.id}</option>
              ))}
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowPlanModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-sm">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold">Assign Plan</button>
            </div>
          </form>
        </div>
      )}

      {showAssessModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleRecordAssessment} className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 w-full max-w-md space-y-3 shadow-xl">
            <h2 className="font-bold text-lg text-slate-900 dark:text-white">Record Fitness Assessment</h2>
            <select required value={assessForm.consumerId} onChange={(e) => setAssessForm({ ...assessForm, consumerId: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm">
              <option value="">Select Member...</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.user?.name || m.user?.email || m.id}</option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input type="number" step="0.1" placeholder="Weight (kg)" value={assessForm.weightKg} onChange={(e) => setAssessForm({ ...assessForm, weightKg: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
              <input type="number" step="0.1" placeholder="Body Fat %" value={assessForm.bodyFatPct} onChange={(e) => setAssessForm({ ...assessForm, bodyFatPct: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
              <input type="number" placeholder="Resting HR" value={assessForm.restingHr} onChange={(e) => setAssessForm({ ...assessForm, restingHr: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
            </div>
            <input placeholder="Fitness Goals" value={assessForm.goals} onChange={(e) => setAssessForm({ ...assessForm, goals: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
            <textarea placeholder="Strength / Mobility Notes" value={assessForm.strengthNotes} onChange={(e) => setAssessForm({ ...assessForm, strengthNotes: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" rows={2} />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAssessModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-sm">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold">Save Assessment</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
