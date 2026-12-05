"use client";

import React, { useState } from "react";
import toast from "react-hot-toast";
import { WrenchScrewdriverIcon, PlusIcon } from "@heroicons/react/24/outline";

interface Props {
  companyId: string;
  initialEquipment: any[];
  locations: { id: string; name: string }[];
}

export default function EquipmentClient({ companyId, initialEquipment, locations }: Props) {
  const [equipment, setEquipment] = useState(initialEquipment);
  const [showAdd, setShowAdd] = useState(false);
  const [maintTarget, setMaintTarget] = useState<any | null>(null);

  const [form, setForm] = useState({
    name: "",
    category: "Strength",
    locationId: locations[0]?.id || "",
    roomOrArea: "",
    serialNumber: "",
    condition: "GOOD",
    status: "AVAILABLE",
  });

  const [maintForm, setMaintForm] = useState({
    title: "",
    technicianName: "",
    cost: "",
    status: "IN_PROGRESS",
    notes: "",
  });

  const refresh = async () => {
    const res = await fetch(`/api/admin/fitness-equipment?companyId=${companyId}`);
    if (res.ok) {
      const json = await res.json();
      if (json.success) setEquipment(json.data || []);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/admin/fitness-equipment?companyId=${companyId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      toast.error(json.message || "Failed to add equipment");
      return;
    }
    toast.success("Equipment registered");
    setShowAdd(false);
    setForm({ name: "", category: "Strength", locationId: locations[0]?.id || "", roomOrArea: "", serialNumber: "", condition: "GOOD", status: "AVAILABLE" });
    await refresh();
  };

  const handleRecordMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!maintTarget) return;
    const res = await fetch(`/api/admin/fitness-equipment/maintenance?companyId=${companyId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        equipmentId: maintTarget.id,
        ...maintForm,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      toast.error(json.message || "Failed to record maintenance");
      return;
    }
    toast.success("Maintenance logged");
    setMaintTarget(null);
    setMaintForm({ title: "", technicianName: "", cost: "", status: "IN_PROGRESS", notes: "" });
    await refresh();
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 p-6 md:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <WrenchScrewdriverIcon className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
            Equipment & Maintenance
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
            Track gym assets, branch placement, operational status, and repair/maintenance logs.
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
        >
          <PlusIcon className="w-4 h-4" /> Register Equipment
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {equipment.length === 0 ? (
          <div className="col-span-full text-center py-12 text-slate-500 dark:text-zinc-500">No equipment registered yet.</div>
        ) : (
          equipment.map((item) => (
            <div key={item.id} className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 flex flex-col justify-between space-y-4 shadow-sm">
              <div>
                <div className="flex justify-between items-start gap-2">
                  <h3 className="font-bold text-slate-900 dark:text-white">{item.name}</h3>
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                      item.status === "AVAILABLE"
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400"
                        : "bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                  {item.category} • {item.location?.name || "Main"} {item.roomOrArea ? `(${item.roomOrArea})` : ""}
                </p>
                {item.serialNumber && <p className="text-[11px] text-slate-400 dark:text-zinc-500 mt-1">S/N: {item.serialNumber}</p>}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-zinc-400">Condition: {item.condition}</span>
                <button
                  onClick={() => setMaintTarget(item)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-200 font-semibold"
                >
                  Log Maintenance
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleAdd} className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 w-full max-w-md space-y-3 shadow-xl">
            <h2 className="font-bold text-lg text-slate-900 dark:text-white">Register Equipment</h2>
            <input required placeholder="Equipment Name (e.g. Treadmill Pro)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
            <input required placeholder="Category (Cardio, Strength...)" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
            <select value={form.locationId} onChange={(e) => setForm({ ...form, locationId: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm">
              <option value="">Main Facility</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
            <input placeholder="Room / Zone" value={form.roomOrArea} onChange={(e) => setForm({ ...form, roomOrArea: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
            <input placeholder="Serial Number" value={form.serialNumber} onChange={(e) => setForm({ ...form, serialNumber: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-sm">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold">Save</button>
            </div>
          </form>
        </div>
      )}

      {maintTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleRecordMaintenance} className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 w-full max-w-md space-y-3 shadow-xl">
            <h2 className="font-bold text-lg text-slate-900 dark:text-white">Log Maintenance: {maintTarget.name}</h2>
            <input required placeholder="Issue / Task Title" value={maintForm.title} onChange={(e) => setMaintForm({ ...maintForm, title: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
            <input placeholder="Technician / Vendor" value={maintForm.technicianName} onChange={(e) => setMaintForm({ ...maintForm, technicianName: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
            <input type="number" step="0.01" placeholder="Cost" value={maintForm.cost} onChange={(e) => setMaintForm({ ...maintForm, cost: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" />
            <select value={maintForm.status} onChange={(e) => setMaintForm({ ...maintForm, status: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm">
              <option value="SCHEDULED">SCHEDULED</option>
              <option value="IN_PROGRESS">IN_PROGRESS (Marks Maintenance)</option>
              <option value="COMPLETED">COMPLETED</option>
            </select>
            <textarea placeholder="Notes" value={maintForm.notes} onChange={(e) => setMaintForm({ ...maintForm, notes: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm" rows={2} />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setMaintTarget(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-sm">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold">Record Log</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
