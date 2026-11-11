"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  GiftIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  UserGroupIcon,
  CogIcon,
  PencilSquareIcon,
  XMarkIcon,
  TrophyIcon,
  SparklesIcon,
  BoltIcon,
  StarIcon,
  SunIcon,
  MoonIcon,
} from "@heroicons/react/24/outline";

interface LoyaltyProgram {
  id?: string;
  name: string;
  pointsPerKes: number;
  kesPerPoint: number;
  minRedeemPoints: number;
  maxRedeemPct: number;
  expiryDays: number | null;
  tierBronzeMin: number;
  tierSilverMin: number;
  tierGoldMin: number;
  tierPlatinumMin: number;
  isActive: boolean;
}

interface Stats {
  totalMembers: number;
  totalPointsIssued: number;
  totalRedeemed: number;
}

const TIER_CONFIG = [
  { name: "BRONZE", color: "from-amber-600 to-amber-400 dark:from-amber-700 dark:to-amber-500", icon: "🥉", min: 0 },
  { name: "SILVER", color: "from-slate-400 to-slate-300 dark:from-slate-500 dark:to-slate-400", icon: "🥈", min: 1000 },
  { name: "GOLD", color: "from-yellow-500 to-amber-300 dark:from-yellow-600 dark:to-yellow-400", icon: "🥇", min: 5000 },
  { name: "PLATINUM", color: "from-cyan-500 to-indigo-500 dark:from-cyan-400 dark:to-indigo-400", icon: "💎", min: 20000 },
];

const DEFAULTS: LoyaltyProgram = {
  name: "Loyalty Rewards",
  pointsPerKes: 1,
  kesPerPoint: 0.5,
  minRedeemPoints: 100,
  maxRedeemPct: 0.3,
  expiryDays: null,
  tierBronzeMin: 0,
  tierSilverMin: 1000,
  tierGoldMin: 5000,
  tierPlatinumMin: 20000,
  isActive: true,
};

export default function LoyaltyProgramClient({ companyId, slug }: { companyId: string; slug: string }) {
  const [program, setProgram] = useState<LoyaltyProgram>(DEFAULTS);
  const [stats, setStats] = useState<Stats>({ totalMembers: 0, totalPointsIssued: 0, totalRedeemed: 0 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<LoyaltyProgram>(DEFAULTS);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [darkMode, setDarkMode] = useState(true);

  const showToast = (msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`/api/loyalty?companyId=${companyId}`);
      const data = await r.json();
      if (data.program) setProgram(data.program);
      if (data.stats) setStats(data.stats);
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    load();
  }, [load]);

  const startEdit = () => {
    setDraft({ ...program });
    setEditing(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const r = await fetch("/api/loyalty", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, ...draft }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      setProgram(data.program);
      setEditing(false);
      showToast("Loyalty programme saved successfully ✓");
    } catch (e: any) {
      showToast(e.message, false);
    } finally {
      setSaving(false);
    }
  };

  const f = (v: number) => v.toLocaleString("en-KE");

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50 dark:bg-slate-950">
        <ArrowPathIcon className="h-8 w-8 animate-spin text-violet-600 dark:text-violet-400" />
      </div>
    );
  }

  return (
    <div className={`${darkMode ? "dark" : ""} min-h-screen font-sans select-none transition-colors duration-200`}>
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 p-4 sm:p-6 lg:p-8">
        
        {/* Toast Notification */}
        {toast && (
          <div
            className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-5 py-3 rounded-2xl shadow-2xl text-white font-medium backdrop-blur-md transition-all ${
              toast.ok ? "bg-emerald-600/90" : "bg-rose-600/90"
            }`}
          >
            {toast.ok ? <CheckCircleIcon className="h-5 w-5 shrink-0" /> : <XMarkIcon className="h-5 w-5 shrink-0" />}
            <span className="text-sm">{toast.msg}</span>
          </div>
        )}

        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <div className="p-2.5 rounded-2xl bg-violet-600/10 dark:bg-violet-500/20 text-violet-600 dark:text-violet-400">
                <GiftIcon className="h-6 w-6 sm:h-7 sm:w-7" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Loyalty & Rewards</h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 pl-0 sm:pl-[52px]">
              Configure earn rates, redemption rules, and tier thresholds
            </p>
          </div>

          <div className="flex items-center gap-3">
            {/* Theme Toggle */}
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Toggle Theme"
            >
              {darkMode ? <SunIcon className="w-4 h-4 text-amber-400" /> : <MoonIcon className="w-4 h-4 text-indigo-600" />}
            </button>

            <button
              onClick={startEdit}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 active:scale-[0.98] text-white font-semibold text-sm transition-all shadow-lg shadow-violet-600/25 flex-1 sm:flex-none"
            >
              <PencilSquareIcon className="h-4 w-4" /> Configure Programme
            </button>
          </div>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          {[
            { label: "Enrolled Members", value: f(stats.totalMembers), icon: UserGroupIcon, color: "from-blue-600 to-indigo-600", lightBg: "bg-blue-500/10 dark:bg-blue-500/20", lightText: "text-blue-600 dark:text-blue-400" },
            { label: "Points Issued", value: f(stats.totalPointsIssued), icon: StarIcon, color: "from-violet-600 to-purple-600", lightBg: "bg-violet-500/10 dark:bg-violet-500/20", lightText: "text-violet-600 dark:text-violet-400" },
            { label: "Points Redeemed", value: f(stats.totalRedeemed), icon: GiftIcon, color: "from-emerald-600 to-teal-600", lightBg: "bg-emerald-500/10 dark:bg-emerald-500/20", lightText: "text-emerald-600 dark:text-emerald-400" },
          ].map(({ label, value, icon: Icon, lightBg, lightText }) => (
            <div key={label} className="bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 shadow-sm backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-1">{label}</p>
                  <p className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">{value}</p>
                </div>
                <div className={`p-3.5 rounded-2xl ${lightBg} ${lightText}`}>
                  <Icon className="h-6 w-6 stroke-[2]" />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Programme Rules & Tiers Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          
          {/* Programme Status & Rules */}
          <div className="bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-6 shadow-sm backdrop-blur-xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-slate-900 dark:text-white font-extrabold text-base sm:text-lg flex items-center gap-2.5">
                <SparklesIcon className="h-5 w-5 text-violet-600 dark:text-violet-400" /> Programme Rules
              </h2>
              <span className={`px-3 py-1 rounded-full text-xs font-bold border ${program.isActive ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/50" : "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800/50"}`}>
                {program.isActive ? "● Active" : "● Inactive"}
              </span>
            </div>
            <div className="space-y-4">
              {[
                { label: "Programme Name", value: program.name },
                { label: "Points Earned", value: `${program.pointsPerKes} pts per KES 1 spent` },
                { label: "Redemption Value", value: `KES ${program.kesPerPoint} per point` },
                { label: "Minimum Redemption", value: `${f(program.minRedeemPoints)} points` },
                { label: "Max Redemption", value: `${Math.round(program.maxRedeemPct * 100)}% of order total` },
                { label: "Points Expiry", value: program.expiryDays ? `${program.expiryDays} days` : "Never expires" },
              ].map(({ label, value }) => (
                <div key={label} className="flex justify-between items-center text-sm py-1.5 border-b border-slate-100 dark:border-slate-800/60 last:border-none">
                  <span className="text-slate-500 dark:text-slate-400">{label}</span>
                  <span className="text-slate-900 dark:text-white font-semibold">{value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Tier Thresholds */}
          <div className="bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-6 shadow-sm backdrop-blur-xl">
            <h2 className="text-slate-900 dark:text-white font-extrabold text-base sm:text-lg flex items-center gap-2.5 mb-6">
              <TrophyIcon className="h-5 w-5 text-amber-500 dark:text-amber-400" /> Loyalty Tiers
            </h2>
            <div className="space-y-3">
              {TIER_CONFIG.map(({ name, color, icon, min }) => {
                const key = `tier${name.charAt(0) + name.slice(1).toLowerCase()}Min` as keyof LoyaltyProgram;
                const threshold = (program[key] as number) ?? min;
                return (
                  <div key={name} className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{icon}</span>
                      <div>
                        <span className="text-slate-900 dark:text-white font-bold text-sm block">{name}</span>
                        <span className="text-slate-500 dark:text-slate-400 text-xs">Tier qualification level</span>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-sm text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                      {f(threshold)}+ pts
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Edit Modal */}
        {editing && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl transition-all">
              
              <div className="sticky top-0 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-6 pt-6 pb-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between z-10">
                <h2 className="text-slate-900 dark:text-white text-lg font-extrabold flex items-center gap-2">
                  <CogIcon className="h-5 w-5 text-violet-600 dark:text-violet-400" /> Configure Programme
                </h2>
                <button onClick={() => setEditing(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
                  <XMarkIcon className="h-6 w-6" />
                </button>
              </div>

              <div className="p-6 space-y-6">
                {/* Name & Status */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1.5">Programme Name</label>
                    <input
                      value={draft.name}
                      onChange={e => setDraft(d => ({ ...d, name: e.target.value }))}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1.5">Status</label>
                    <select
                      value={draft.isActive ? "1" : "0"}
                      onChange={e => setDraft(d => ({ ...d, isActive: e.target.value === "1" }))}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500"
                    >
                      <option value="1">Active</option>
                      <option value="0">Inactive</option>
                    </select>
                  </div>
                </div>

                {/* Earn & Redeem Rates */}
                <div className="p-4 bg-violet-50 dark:bg-violet-950/20 rounded-2xl border border-violet-200 dark:border-violet-900/40">
                  <h3 className="text-violet-700 dark:text-violet-300 font-bold text-sm mb-3.5 flex items-center gap-2">
                    <BoltIcon className="h-4 w-4" /> Earn & Redemption Rates
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {[
                      { label: "Points per KES 1 spent", key: "pointsPerKes", step: 0.1, min: 0.1 },
                      { label: "KES value per 1 point", key: "kesPerPoint", step: 0.1, min: 0.1 },
                      { label: "Min points to redeem", key: "minRedeemPoints", step: 10, min: 10 },
                      { label: "Max % of order (0–1)", key: "maxRedeemPct", step: 0.05, min: 0.05 },
                    ].map(({ label, key, step, min }) => (
                      <div key={key}>
                        <label className="text-slate-600 dark:text-slate-400 text-xs font-semibold block mb-1">{label}</label>
                        <input
                          type="number"
                          step={step}
                          min={min}
                          value={(draft as any)[key]}
                          onChange={e => setDraft(d => ({ ...d, [key]: parseFloat(e.target.value) || 0 }))}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Expiry */}
                <div>
                  <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1.5">Points Expiry (days, leave blank for never)</label>
                  <input
                    type="number"
                    min={1}
                    placeholder="No expiry"
                    value={draft.expiryDays ?? ""}
                    onChange={e => setDraft(d => ({ ...d, expiryDays: e.target.value ? parseInt(e.target.value) : null }))}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500"
                  />
                </div>

                {/* Tier Thresholds */}
                <div className="p-4 bg-amber-50 dark:bg-amber-950/20 rounded-2xl border border-amber-200 dark:border-amber-900/40">
                  <h3 className="text-amber-700 dark:text-amber-300 font-bold text-sm mb-3.5 flex items-center gap-2">
                    <TrophyIcon className="h-4 w-4" /> Tier Thresholds (Cumulative Points)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {[
                      { label: "🥉 Bronze from", key: "tierBronzeMin" },
                      { label: "🥈 Silver from", key: "tierSilverMin" },
                      { label: "🥇 Gold from", key: "tierGoldMin" },
                      { label: "💎 Platinum from", key: "tierPlatinumMin" },
                    ].map(({ label, key }) => (
                      <div key={key}>
                        <label className="text-slate-600 dark:text-slate-400 text-xs font-semibold block mb-1">{label}</label>
                        <input
                          type="number"
                          min={0}
                          value={(draft as any)[key]}
                          onChange={e => setDraft(d => ({ ...d, [key]: parseInt(e.target.value) || 0 }))}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <button
                    onClick={() => setEditing(false)}
                    className="flex-1 py-3 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={save}
                    disabled={saving}
                    className="flex-1 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold text-sm transition shadow-lg shadow-violet-600/25 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {saving ? <ArrowPathIcon className="h-4 w-4 animate-spin" /> : <CheckCircleIcon className="h-4 w-4 stroke-[2.5]" />}
                    {saving ? "Saving..." : "Save Programme"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}