"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import ClassRegister from "@/components/admin/fitness/ClassRegister";
import { when } from "@/components/admin/fitness/shared";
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
  initialClasses: any[];
  initialBookings: any[];
  initialPlans: any[];
  members: Array<{ id: string; user?: { name?: string | null; email?: string | null } | null }>;
}

export default function TrainerPortalClient({
  companyId,
  educator,
  initialClasses,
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
    trainerId: educator?.id || "",
    weeksCount: "4",
    difficulty: "INTERMEDIATE",
  });

  const router = useRouter();
  const [register, setRegister] = useState("");
  const now = Date.now();
  const classes = initialClasses.filter((c) => new Date(c.endTime).getTime() > now - 14 * 86_400_000);

  const handleSessionStatus = async (bookingId: string, status: "COMPLETED" | "CONFIRMED" | "CANCELLED" | "NO_SHOW") => {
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
      toast.success(json.message || "Saved");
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
      trainerId: educator?.id || "",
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
            {educator?.user?.name || "All trainers"}
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
            Your classes and sessions, who is coming, and training plans.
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

      <section aria-labelledby="my-classes" className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4 shadow-sm">
        <h2 id="my-classes" className="font-bold text-slate-900 dark:text-white text-base">Classes ({classes.length})</h2>
        {classes.length === 0 && <p className="py-4 text-sm text-slate-500 dark:text-zinc-400">No classes in the last two weeks or coming up.</p>}
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {classes.map((c) => (
            <li key={c.id} className={`rounded-xl border border-slate-200 p-4 dark:border-zinc-800 ${new Date(c.endTime).getTime() < now ? "opacity-75" : ""}`}>
              <p className="font-semibold">{c.title}</p>
              <p className="text-sm text-slate-600 dark:text-zinc-300">{when(c.startTime)}{c.location?.name ? `, ${c.location.name}` : ""}{!educator && c.educator?.user?.name ? `, ${c.educator.user.name}` : ""}</p>
              <div className="mt-3 flex items-center justify-between"><span className="text-sm font-semibold">{c.bookedCount} of {c.maxCapacity}{c.waitlistCount ? `, ${c.waitlistCount} waiting` : ""}</span><button type="button" onClick={() => setRegister(c.id)} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600">Register</button></div>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4 shadow-sm">
          <h2 className="font-bold text-slate-900 dark:text-white text-base">Personal sessions ({bookings.length})</h2>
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
                        {memberName}, {when(b.startTime)}{b.location?.name ? `, ${b.location.name}` : ""}{!educator && b.educator?.user?.name ? `, ${b.educator.user.name}` : ""}
                      </p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">
                        {({ PENDING: "Waiting for your answer", CONFIRMED: "Booked", ATTENDED: "Came", COMPLETED: "Came", NO_SHOW: "Missed" } as Record<string, string>)[b.status] || b.status}
                      </span>
                      {b.notes && <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">{b.notes}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      {b.status === "PENDING" && !b.holdExpiresAt && <button type="button" disabled={busyId === b.id} onClick={() => handleSessionStatus(b.id, "CONFIRMED")} className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white hover:bg-emerald-600 text-xs font-semibold">Confirm</button>}
                      {b.status === "CONFIRMED" && new Date(b.startTime).getTime() - 2 * 3_600_000 < now && <button type="button" disabled={busyId === b.id} onClick={() => handleSessionStatus(b.id, "NO_SHOW")} className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-900 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200 text-xs font-semibold">Missed</button>}
                      {["CONFIRMED", "NO_SHOW"].includes(b.status) && new Date(b.startTime).getTime() - 2 * 3_600_000 < now && (
                        <button
                          disabled={busyId === b.id}
                          onClick={() => handleSessionStatus(b.id, "COMPLETED")}
                          className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-600/20 dark:text-emerald-400 dark:hover:bg-emerald-600/30 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <CheckCircleIcon className="w-4 h-4" /> Complete
                        </button>
                      )}
                      {["PENDING", "CONFIRMED"].includes(b.status) && (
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

      {register && <ClassRegister companyId={companyId} scheduleId={register} onClose={() => setRegister("")} onChanged={() => router.refresh()} />}

      {showPlanModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleAssignPlan} className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 w-full max-w-md space-y-3 shadow-xl">
            <h2 className="font-bold text-lg text-slate-900 dark:text-white">Assign Workout Plan</h2>
            <input required placeholder="Plan Title" value={planForm.title} onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
            <textarea placeholder="Goals / Instructions" value={planForm.description} onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" rows={2} />
            <select required value={planForm.consumerId} onChange={(e) => setPlanForm({ ...planForm, consumerId: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm">
              <option value="">Select Member...</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.user?.name || "Member"}</option>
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
                <option key={m.id} value={m.id}>{m.user?.name || "Member"}</option>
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
