"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { api, when } from "@/components/admin/fitness/shared";
import {
  QrCodeIcon,
  CheckCircleIcon,
  XCircleIcon,
  MagnifyingGlassIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";

interface Props {
  companyId: string;
  slug: string;
  locations: { id: string; name: string }[];
  members: Array<{
    id: string;
    loginCode?: string | null;
    membershipType?: string | null;
    membershipStatus?: string | null;
    user?: { id: string; name?: string | null; email?: string | null; phone?: string | null } | null;
  }>;
  initialCheckIns: any[];
}

export default function CheckInClient({ companyId, slug, locations, members, initialCheckIns }: Props) {
  const [checkIns, setCheckIns] = useState<any[]>(initialCheckIns);
  const [selectedLocationId, setSelectedLocationId] = useState<string>(locations[0]?.id || "");
  const [method, setMethod] = useState<"MANUAL_STAFF" | "QR_CODE" | "KIOSK" | "NFC">("MANUAL_STAFF");
  const [codeInput, setCodeInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [lastDecision, setLastDecision] = useState<{
    success: boolean;
    status: string;
    message: string;
    memberName?: string;
  } | null>(null);

  const refreshLogs = async () => {
    const res = await fetch(`/api/fitness/check-in?companyId=${companyId}`);
    if (res.ok) {
      const json = await res.json();
      if (json.success) setCheckIns(json.data || []);
    }
  };

  const submitCheckIn = async (payload: { consumerId?: string; loginCode?: string }, memberName?: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/fitness/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          locationId: selectedLocationId || undefined,
          method,
          ...payload,
        }),
      });
      const json = await res.json();
      const decision = {
        success: Boolean(json.success),
        status: json.data?.status || (json.success ? "SUCCESS" : "DENIED"),
        message: json.message || (json.success ? "Access Granted" : "Access Denied"),
        memberName: memberName || json.data?.checkIn?.consumer?.user?.name,
      };
      setLastDecision(decision);
      if (decision.success) {
        toast.success(decision.message);
      } else {
        toast.error(decision.message);
      }
      await refreshLogs();
    } finally {
      setLoading(false);
    }
  };

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    await submitCheckIn({ loginCode: codeInput.trim() });
    setCodeInput("");
  };

  // The page opens with the newest members. A search asks the server, so nobody is out of reach.
  const [found, setFound] = useState<any[] | null>(null);
  useEffect(() => {
    const q = search.trim();
    if (!q) return setFound(null);
    let live = true;
    const timer = setTimeout(() => api<any[]>(`fitness-clients?q=${encodeURIComponent(q)}`, companyId).then((r) => live && setFound(r.data.filter((m) => m.consumerId).map((m) => ({ id: m.id, loginCode: m.loginCode, note: `${m.membershipType}, ${String(m.membershipStatus).replace(/_/g, " ").toLowerCase()}`, user: { name: m.name, email: m.email === "N/A" ? "" : m.email } }))), () => live && setFound([])), 250);
    return () => { live = false; clearTimeout(timer); };
  }, [search, companyId]);
  const filteredMembers: any[] = found || members;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 p-6 md:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <QrCodeIcon className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
            Gym Check-In & Access Desk
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
            Verify membership eligibility, branch permissions, and log member arrivals in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/admin/${slug}/fitness-check-in/kiosk`}
            className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-600/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 text-xs font-bold"
          >
            Launch Kiosk Mode
          </Link>
          <select
            value={selectedLocationId}
            onChange={(e) => setSelectedLocationId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm"
          >
            <option value="">All Branches</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as any)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm"
          >
            <option value="MANUAL_STAFF">Manual Desk</option>
            <option value="QR_CODE">QR Scan</option>
            <option value="KIOSK">Self Kiosk</option>
            <option value="NFC">NFC / RFID</option>
          </select>
        </div>
      </div>

      {/* Decision Banner */}
      {lastDecision && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between ${
            lastDecision.success
              ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300"
              : "bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/40 text-rose-800 dark:text-rose-300"
          }`}
        >
          <div className="flex items-center gap-3">
            {lastDecision.success ? (
              <CheckCircleIcon className="w-7 h-7 shrink-0" />
            ) : (
              <XCircleIcon className="w-7 h-7 shrink-0" />
            )}
            <div>
              <p className="font-bold text-sm">
                {lastDecision.memberName ? `${lastDecision.memberName}: ` : ""}
                {lastDecision.success ? "Let in" : "Not let in"}
              </p>
              <p className="text-xs opacity-80">{lastDecision.message}</p>
            </div>
          </div>
          <button onClick={() => setLastDecision(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Quick Code / QR & Member Lookup */}
        <div className="lg:col-span-5 space-y-6">
          <form onSubmit={handleCodeSubmit} className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 space-y-3 shadow-sm">
            <h2 className="font-bold text-slate-900 dark:text-white text-sm">Quick Check-In by Member Code / QR</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Enter 6-digit login code or scan QR..."
                className="w-full min-w-0 flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={loading}
                className="shrink-0 whitespace-nowrap px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
              >
                Check In
              </button>
            </div>
          </form>

          <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-900 dark:text-white text-sm">Member Directory Lookup</h2>
              <span className="text-xs text-slate-500 dark:text-zinc-400">{filteredMembers.length} members</span>
            </div>
            <div className="relative">
              <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 dark:text-zinc-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, phone, or code..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm outline-none focus:border-emerald-500"
              />
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-800">
              {filteredMembers.map((m) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0 break-words">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">{m.user?.name || "Member"}</div>
                    <div className="text-xs text-slate-500 dark:text-zinc-400">
                      {m.user?.email} {m.loginCode ? `• #${m.loginCode}` : ""} {m.note ? `• ${m.note}` : ""}
                    </div>
                  </div>
                  <button
                    disabled={loading}
                    onClick={() => submitCheckIn({ consumerId: m.id }, m.user?.name || undefined)}
                    className="shrink-0 whitespace-nowrap px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-600/20 dark:text-emerald-400 dark:hover:bg-emerald-600/30 text-xs font-semibold"
                  >
                    Check In
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Live Check-In Log */}
        <div className="lg:col-span-7 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900 dark:text-white text-sm">Recent Access Log</h2>
            <button
              onClick={refreshLogs}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-300 transition"
              title="Refresh"
            >
              <ArrowPathIcon className="w-4 h-4" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500 dark:text-zinc-400 uppercase border-b border-slate-200 dark:border-zinc-800">
                <tr>
                  <th className="py-2.5 px-3">Member</th>
                  <th className="py-2.5 px-3">Branch</th>
                  <th className="py-2.5 px-3">Method</th>
                  <th className="py-2.5 px-3">Decision</th>
                  <th className="py-2.5 px-3">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {checkIns.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500 dark:text-zinc-500">
                      No check-ins recorded yet.
                    </td>
                  </tr>
                ) : (
                  checkIns.map((ci) => (
                    <tr key={ci.id}>
                      <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                        {ci.consumer?.user?.name || "Member"}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-zinc-400">{ci.location?.name || "Main"}</td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-zinc-400">{ci.method}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            ci.status === "SUCCESS"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400"
                              : "bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-400"
                          }`}
                        >
                          {ci.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-zinc-400">
                        {when(ci.checkInTime)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
