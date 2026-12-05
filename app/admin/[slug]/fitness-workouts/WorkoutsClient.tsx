"use client";

import React, { useState } from "react";
import toast from "react-hot-toast";
import { BoltIcon, PlusIcon } from "@heroicons/react/24/outline";

interface Props {
  companyId: string;
  initialExercises: any[];
  initialPlans: any[];
  members: Array<{ id: string; user?: { name?: string | null; email?: string | null } | null }>;
  trainers: Array<{ id: string; user?: { name?: string | null } | null }>;
}

export default function WorkoutsClient({ companyId, initialExercises, initialPlans, members, trainers }: Props) {
  const [tab, setTab] = useState<"plans" | "exercises">("plans");
  const [exercises, setExercises] = useState(initialExercises);
  const [plans, setPlans] = useState(initialPlans);
  const [showExerciseModal, setShowExerciseModal] = useState(false);
  const [showPlanModal, setShowPlanModal] = useState(false);

  const [exForm, setExForm] = useState({
    name: "",
    category: "Strength",
    muscleGroup: "Full Body",
    equipmentNeeded: "Barbell",
    difficulty: "INTERMEDIATE",
    defaultSets: "3",
    defaultReps: "10",
    instructions: "",
  });

  const [planForm, setPlanForm] = useState({
    title: "",
    description: "",
    consumerId: members[0]?.id || "",
    trainerId: trainers[0]?.id || "",
    weeksCount: "4",
    difficulty: "INTERMEDIATE",
  });
  const [splitDay, setSplitDay] = useState("Monday");
  const [splitExercise, setSplitExercise] = useState("");
  const [splitSetsReps, setSplitSetsReps] = useState("3x10");
  const [scheduleSplit, setScheduleSplit] = useState<
    Record<string, Array<{ name: string; setsReps: string }>>
  >({});

  const addExerciseToSplit = () => {
    const exName = splitExercise || exercises[0]?.name;
    if (!exName) return;
    setScheduleSplit((prev) => ({
      ...prev,
      [splitDay]: [...(prev[splitDay] || []), { name: exName, setsReps: splitSetsReps || "3x10" }],
    }));
  };

  const refresh = async () => {
    const res = await fetch(`/api/admin/fitness-workouts?companyId=${companyId}`);
    if (res.ok) {
      const json = await res.json();
      if (json.success) {
        setExercises(json.data.exercises || []);
        setPlans(json.data.plans || []);
      }
    }
  };

  const handleCreateExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/admin/fitness-workouts?companyId=${companyId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "exercise", ...exForm }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      toast.error(json.message || "Failed to create exercise");
      return;
    }
    toast.success("Exercise added to library");
    setShowExerciseModal(false);
    setExForm({ name: "", category: "Strength", muscleGroup: "Full Body", equipmentNeeded: "Barbell", difficulty: "INTERMEDIATE", defaultSets: "3", defaultReps: "10", instructions: "" });
    await refresh();
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/admin/fitness-workouts?companyId=${companyId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "plan",
        ...planForm,
        scheduleJson: Object.keys(scheduleSplit).length > 0 ? scheduleSplit : null,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      toast.error(json.message || "Failed to create training plan");
      return;
    }
    toast.success("Training plan created & assigned");
    setShowPlanModal(false);
    setPlanForm({ title: "", description: "", consumerId: members[0]?.id || "", trainerId: trainers[0]?.id || "", weeksCount: "4", difficulty: "INTERMEDIATE" });
    setScheduleSplit({});
    await refresh();
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 p-6 md:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BoltIcon className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
            Workouts & Exercise Library
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
            Build reusable exercises and assign structured workout programmes to gym members.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setShowExerciseModal(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-100 text-sm font-semibold border border-slate-200 dark:border-zinc-700"
          >
            <PlusIcon className="w-4 h-4" /> Add Exercise
          </button>
          <button
            onClick={() => setShowPlanModal(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
          >
            <PlusIcon className="w-4 h-4" /> Create Training Plan
          </button>
        </div>
      </div>

      <div className="flex gap-2 border-b border-slate-200 dark:border-zinc-800 pb-3">
        <button
          onClick={() => setTab("plans")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === "plans" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-zinc-400"}`}
        >
          Training Plans ({plans.length})
        </button>
        <button
          onClick={() => setTab("exercises")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === "exercises" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-zinc-400"}`}
        >
          Exercise Library ({exercises.length})
        </button>
      </div>

      {tab === "plans" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {plans.length === 0 ? (
            <div className="col-span-full text-center py-12 text-slate-500 dark:text-zinc-500">No training plans created yet.</div>
          ) : (
            plans.map((p) => (
              <div key={p.id} className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 space-y-2 shadow-sm">
                <div className="flex justify-between items-start">
                  <h3 className="font-bold text-slate-900 dark:text-white">{p.title}</h3>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400">{p.status}</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400">{p.description || "No description"}</p>
                <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 text-xs text-slate-600 dark:text-zinc-300 space-y-1">
                  <div>Member: {p.consumer?.user?.name || "Unassigned"}</div>
                  <div>Trainer: {p.trainer?.user?.name || "Unassigned"}</div>
                  <div>{p.weeksCount} weeks • {p.difficulty}</div>
                  {p.scheduleJson && typeof p.scheduleJson === "object" && Object.keys(p.scheduleJson).length > 0 && (
                    <div className="pt-2 mt-2 border-t border-slate-100 dark:border-zinc-800 space-y-1">
                      <p className="text-[11px] font-bold uppercase text-emerald-600 dark:text-emerald-400">Weekly Split</p>
                      {Object.entries(p.scheduleJson).map(([day, items]: [string, any]) => (
                        <p key={day} className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                          <span className="font-semibold text-slate-700 dark:text-zinc-200">{day}:</span>{" "}
                          {Array.isArray(items) ? items.map((i: any) => `${i.name} (${i.setsReps})`).join(", ") : ""}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {exercises.length === 0 ? (
            <div className="col-span-full text-center py-12 text-slate-500 dark:text-zinc-500">No exercises in library yet.</div>
          ) : (
            exercises.map((ex) => (
              <div key={ex.id} className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 space-y-2 shadow-sm">
                <h3 className="font-bold text-slate-900 dark:text-white">{ex.name}</h3>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">{ex.category}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">{ex.muscleGroup}</span>
                  {ex.equipmentNeeded && <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">{ex.equipmentNeeded}</span>}
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400">{ex.defaultSets} sets x {ex.defaultReps} reps</p>
              </div>
            ))
          )}
        </div>
      )}

      {showExerciseModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreateExercise} className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 w-full max-w-md space-y-3 shadow-xl">
            <h2 className="font-bold text-lg text-slate-900 dark:text-white">Add Exercise</h2>
            <input required placeholder="Exercise Name" value={exForm.name} onChange={(e) => setExForm({ ...exForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
            <div className="grid grid-cols-2 gap-3">
              <input required placeholder="Category (e.g. Strength)" value={exForm.category} onChange={(e) => setExForm({ ...exForm, category: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
              <input required placeholder="Muscle Group (e.g. Chest)" value={exForm.muscleGroup} onChange={(e) => setExForm({ ...exForm, muscleGroup: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
            </div>
            <input placeholder="Equipment Needed" value={exForm.equipmentNeeded} onChange={(e) => setExForm({ ...exForm, equipmentNeeded: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
            <textarea placeholder="Instructions" value={exForm.instructions} onChange={(e) => setExForm({ ...exForm, instructions: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" rows={2} />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowExerciseModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-sm">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold">Save Exercise</button>
            </div>
          </form>
        </div>
      )}

      {showPlanModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleCreatePlan} className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 w-full max-w-md space-y-3 shadow-xl">
            <h2 className="font-bold text-lg text-slate-900 dark:text-white">Create Training Plan</h2>
            <input required placeholder="Plan Title" value={planForm.title} onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
            <textarea placeholder="Description" value={planForm.description} onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" rows={2} />
            <select value={planForm.consumerId} onChange={(e) => setPlanForm({ ...planForm, consumerId: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm">
              <option value="">Unassigned (Template)</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.user?.name || m.user?.email || m.id}</option>
              ))}
            </select>
            <select value={planForm.trainerId} onChange={(e) => setPlanForm({ ...planForm, trainerId: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm">
              <option value="">No Trainer Assigned</option>
              {trainers.map((t) => (
                <option key={t.id} value={t.id}>{t.user?.name || t.id}</option>
              ))}
            </select>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 space-y-2">
              <p className="text-xs font-bold text-slate-700 dark:text-zinc-200">Weekly Split Builder</p>
              <div className="grid grid-cols-3 gap-2">
                <select value={splitDay} onChange={(e) => setSplitDay(e.target.value)} className="px-2 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs">
                  {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <input placeholder="Exercise" list="ex-options" value={splitExercise} onChange={(e) => setSplitExercise(e.target.value)} className="px-2 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs" />
                <datalist id="ex-options">
                  {exercises.map((ex) => <option key={ex.id} value={ex.name} />)}
                </datalist>
                <div className="flex gap-1">
                  <input placeholder="3x10" value={splitSetsReps} onChange={(e) => setSplitSetsReps(e.target.value)} className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs" />
                  <button type="button" onClick={addExerciseToSplit} className="px-2 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">+</button>
                </div>
              </div>
              {Object.keys(scheduleSplit).length > 0 && (
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 space-y-0.5 max-h-24 overflow-y-auto">
                  {Object.entries(scheduleSplit).map(([d, items]) => (
                    <div key={d}><span className="font-semibold">{d}:</span> {items.map((i) => `${i.name} (${i.setsReps})`).join(", ")}</div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowPlanModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-sm">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold">Create Plan</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
