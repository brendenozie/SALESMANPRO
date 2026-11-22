"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  PlayIcon,
  CheckCircleIcon,
  XCircleIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";
import { StoreOption } from "./types";

interface AuditAndSimulatorTabProps {
  stores: StoreOption[];
  onToast: (type: "success" | "error", msg: string) => void;
}

export default function AuditAndSimulatorTab({
  stores,
  onToast,
}: AuditAndSimulatorTabProps) {
  const [logs, setLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [actionFilter, setActionFilter] = useState("");
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  // Simulator State
  const [simPath, setSimPath] = useState("/admin/demo/orders");
  const [simMethod, setSimMethod] = useState("GET");
  const [simEnv, setSimEnv] = useState<"development" | "staging" | "production">("production");
  const [simRole, setSimRole] = useState("ADMIN");
  const [simCompanyId, setSimCompanyId] = useState("");
  const [simUnverifiedCompanyId, setSimUnverifiedCompanyId] = useState("");
  const [simAuth, setSimAuth] = useState(true);
  const [simPlan, setSimPlan] = useState("");
  const [simLoading, setSimLoading] = useState(false);
  const [simResult, setSimResult] = useState<any>(null);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const qs = actionFilter ? `?action=${encodeURIComponent(actionFilter)}` : "";
      const res = await fetch(`/api/super-admin/route-access/audit${qs}`);
      const json = await res.json();
      if (json.success) setLogs(json.data.logs || []);
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setLoadingLogs(false);
    }
  }, [actionFilter, onToast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSimLoading(true);
    try {
      const res = await fetch("/api/super-admin/route-access/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType: "ROUTE",
          pathname: simPath,
          httpMethod: simMethod,
          environment: simEnv,
          role: simRole,
          companyId: simCompanyId || null,
          unverifiedCompanyId: simUnverifiedCompanyId || null,
          authenticated: simAuth,
          planName: simPlan || undefined,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Simulation failed");
      setSimResult(json.data);
    } catch (err: any) {
      onToast("error", err.message);
    } finally {
      setSimLoading(false);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {/* 12-Step Policy Evaluation Simulator */}
      <form
        onSubmit={handleSimulate}
        className="p-6 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              12-Step Authorization Policy Simulator
            </h3>
            <p className="text-slate-500 mt-0.5">
              Dry-run any route, role, environment, tenant, or subscription state to verify exact enforcement decisions before rollout.
            </p>
          </div>
          <button
            disabled={simLoading}
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-black bg-amber-500 text-slate-950 hover:bg-amber-400"
          >
            <PlayIcon className="h-4 w-4" />
            {simLoading ? "Evaluating..." : "Run Evaluation"}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label className="block font-bold mb-1">Route Path</label>
            <input value={simPath} onChange={(e) => setSimPath(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono" />
          </div>
          <div>
            <label className="block font-bold mb-1">Method</label>
            <select value={simMethod} onChange={(e) => setSimMethod(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="PATCH">PATCH</option>
              <option value="DELETE">DELETE</option>
              <option value="ACTION">ACTION</option>
            </select>
          </div>
          <div>
            <label className="block font-bold mb-1">Environment</label>
            <select value={simEnv} onChange={(e) => setSimEnv(e.target.value as any)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
              <option value="production">production</option>
              <option value="staging">staging</option>
              <option value="development">development</option>
            </select>
          </div>
          <div>
            <label className="block font-bold mb-1">User Role</label>
            <select value={simRole} onChange={(e) => setSimRole(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
              <option value="USER">USER</option>
              <option value="STAFF">STAFF</option>
              <option value="AGENT">AGENT</option>
              <option value="MANAGER">MANAGER</option>
              <option value="ADMIN">ADMIN</option>
              <option value="GHUBA_ADMIN">GHUBA_ADMIN</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
            </select>
          </div>
          <div>
            <label className="block font-bold mb-1">Authoritative Store</label>
            <select value={simCompanyId} onChange={(e) => setSimCompanyId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
              <option value="">None / Platform</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-bold mb-1">Spoofed Client CompanyId (Optional Test)</label>
            <input value={simUnverifiedCompanyId} onChange={(e) => setSimUnverifiedCompanyId(e.target.value)} placeholder="Leave empty unless testing anti-spoofing" className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 font-mono" />
          </div>
          <div>
            <label className="block font-bold mb-1">Simulated Plan Name (Optional)</label>
            <select value={simPlan} onChange={(e) => setSimPlan(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700">
              <option value="">Default / No Override</option>
              <option value="Starter Store">Starter Store</option>
              <option value="Business Pro">Business Pro</option>
              <option value="Enterprise OS">Enterprise OS</option>
              <option value="Growth & Scale OS">Growth & Scale OS</option>
            </select>
          </div>
          <label className="flex items-center gap-2 pt-5 font-bold">
            <input type="checkbox" checked={simAuth} onChange={(e) => setSimAuth(e.target.checked)} className="h-4 w-4 accent-amber-500" />
            Authenticated Session Active
          </label>
        </div>

        {simResult && (
          <div className={`p-4 rounded-2xl border space-y-3 ${simResult.allowed ? "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30" : "bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30"}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-black text-sm">
                {simResult.allowed ? (
                  <CheckCircleIcon className="h-5 w-5 text-emerald-600" />
                ) : (
                  <XCircleIcon className="h-5 w-5 text-rose-600" />
                )}
                <span>
                  {simResult.allowed ? "PERMITTED" : "DENIED"} ({simResult.httpStatus} • {simResult.code})
                </span>
              </div>
              <span className="font-mono text-[11px]">{simResult.latencyMs} ms</span>
            </div>
            <p className="font-semibold">{simResult.internalReason}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {(simResult.trace || []).map((t: any) => (
                <div key={`${t.step}-${t.name}`} className="p-2 rounded-xl bg-white/80 dark:bg-slate-950/80 border border-slate-200/70 dark:border-slate-800">
                  <div className="flex justify-between font-bold text-[10px]">
                    <span>{t.step}. {t.name}</span>
                    <span className={t.outcome === "FAIL" ? "text-rose-500" : t.outcome === "PASS" ? "text-emerald-600" : "text-slate-400"}>
                      {t.outcome}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{t.detail}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Immutable Audit Log Viewer */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheckIcon className="h-5 w-5 text-emerald-500" />
            Immutable Tamper-Evident Audit Trail
          </h3>
          <input
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            placeholder="Filter by action (e.g. GRANT_TENANT_WHITELIST)"
            className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
          />
        </div>

        <div className="space-y-2">
          {loadingLogs ? (
            <p className="py-6 text-center text-slate-500">Loading audit logs...</p>
          ) : logs.length === 0 ? (
            <p className="py-6 text-center text-slate-500">No audit entries recorded yet.</p>
          ) : (
            logs.map((l, idx) => {
              const id = l.id || String(idx);
              const open = expandedLogId === id;
              return (
                <div key={id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div
                    onClick={() => setExpandedLogId(open ? null : id)}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <span className="font-black text-amber-600 dark:text-amber-400">{l.action}</span>{" "}
                      <span className="font-mono font-bold text-slate-900 dark:text-white">{l.targetId}</span>
                      <p className="text-[11px] text-slate-500">
                        Actor: {l.actorEmail} ({l.actorRole}) • Reason: {l.reason || "—"}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${l.integrityValid ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-600"}`}>
                        {l.integrityValid ? "CHECKSUM OK" : "TAMPER WARNING"}
                      </span>
                      <p className="text-[10px] text-slate-400 mt-0.5">{new Date(l.createdAt).toLocaleString()}</p>
                    </div>
                  </div>
                  {open && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] font-mono">
                      <div>
                        <p className="font-bold text-slate-500 mb-1">Previous Config</p>
                        <pre className="p-2 rounded-xl bg-white dark:bg-slate-900 overflow-x-auto">
                          {JSON.stringify(l.previousConfig ?? null, null, 2)}
                        </pre>
                      </div>
                      <div>
                        <p className="font-bold text-slate-500 mb-1">New Config</p>
                        <pre className="p-2 rounded-xl bg-white dark:bg-slate-900 overflow-x-auto">
                          {JSON.stringify(l.newConfig ?? null, null, 2)}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
