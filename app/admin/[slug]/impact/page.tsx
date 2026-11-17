"use client";

import React, { useEffect, useState } from "react";
import { ChartBarIcon, PlusIcon } from "@heroicons/react/24/outline";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function ImpactAdminPage() {
  const [indicators, setIndicators] = useState<any[]>([]);
  const [form, setForm] = useState({ name: "", unit: "beneficiaries", baselineValue: "0", targetValue: "100", actualValue: "0", measurementPeriod: "2026", isVerified: false, isPublic: false });

  const loadData = async () => {
    const res = await fetch(`${apiBaseUrl}/admin/nonprofit/impact`);
    if (res.ok) {
      const json = await res.json();
      setIndicators(json?.data?.data || []);
    }
  };

  useEffect(() => { loadData(); }, []);

  return (
    <div className="p-6 md:p-8 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <ChartBarIcon className="w-8 h-8 text-emerald-600" />
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Impact Measurement & Evaluation (M&E)</h1>
            <p className="text-sm text-gray-500">Track baseline, target, and verified actual outcomes across programs and projects.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch(`${apiBaseUrl}/admin/nonprofit/impact`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(form),
              });
              if (res.ok) {
                setForm({ name: "", unit: "beneficiaries", baselineValue: "0", targetValue: "100", actualValue: "0", measurementPeriod: "2026", isVerified: false, isPublic: false });
                await loadData();
              }
            }}
            className="bg-white p-6 rounded-2xl shadow-sm border space-y-3 h-fit"
          >
            <h2 className="font-bold text-lg flex items-center gap-2"><PlusIcon className="w-5 h-5" /> Add Impact Indicator</h2>
            <input required placeholder="Indicator Name (e.g., Students Supported)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <input required placeholder="Unit (e.g., students, trees, households)" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <div className="grid grid-cols-3 gap-2">
              <input type="number" placeholder="Baseline" value={form.baselineValue} onChange={(e) => setForm({ ...form, baselineValue: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
              <input type="number" placeholder="Target" value={form.targetValue} onChange={(e) => setForm({ ...form, targetValue: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
              <input type="number" placeholder="Actual" value={form.actualValue} onChange={(e) => setForm({ ...form, actualValue: e.target.value })} className="px-3 py-2 border rounded-lg text-sm" />
            </div>
            <input placeholder="Period (e.g., Q4 2026)" value={form.measurementPeriod} onChange={(e) => setForm({ ...form, measurementPeriod: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm" />
            <label className="flex items-center gap-2 text-xs text-gray-700">
              <input type="checkbox" checked={form.isVerified} onChange={(e) => setForm({ ...form, isVerified: e.target.checked })} /> Verified by M&E Lead
            </label>
            <label className="flex items-center gap-2 text-xs text-gray-700">
              <input type="checkbox" checked={form.isPublic} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} /> Publish on Public Impact Page
            </label>
            <button type="submit" className="w-full py-2.5 bg-emerald-600 text-white rounded-lg font-semibold text-sm">Record Indicator</button>
          </form>

          <div className="lg:col-span-2 space-y-4">
            {indicators.map((ind) => {
              const pct = ind.targetValue > 0 ? Math.min(100, Math.round((ind.actualValue / ind.targetValue) * 100)) : 0;
              return (
                <div key={ind.id} className="bg-white p-5 rounded-2xl shadow-sm border">
                  <div className="flex justify-between items-center">
                    <h3 className="font-bold text-gray-900">{ind.name}</h3>
                    <span className={`text-xs px-2.5 py-1 rounded-full font-semibold ${ind.isVerified ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                      {ind.isVerified ? "Verified" : "Unverified"} {ind.isPublic ? "• Public" : ""}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 mt-1">
                    Actual: <strong>{ind.actualValue}</strong> / Target: {ind.targetValue} {ind.unit} ({pct}%)
                  </p>
                  <div className="w-full bg-gray-100 h-2 rounded-full mt-2 overflow-hidden">
                    <div className="bg-emerald-600 h-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
