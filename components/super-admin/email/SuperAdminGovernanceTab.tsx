"use client";

import React, { useState, useEffect } from "react";
import {
  ShieldExclamationIcon,
  ArrowPathIcon,
  NoSymbolIcon,
  PlayIcon,
  PauseIcon,
  QueueListIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import toast from "react-hot-toast";

export default function SuperAdminGovernanceTab() {
  const [tenants, setTenants] = useState<any[]>([]);
  const [suppressions, setSuppressions] = useState<any[]>([]);
  const [queues, setQueues] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [newSuppressEmail, setNewSuppressEmail] = useState("");
  const [newSuppressNotes, setNewSuppressNotes] = useState("");

  const loadAll = async () => {
    setLoading(true);
    try {
      const [tRes, sRes, qRes] = await Promise.all([
        fetch("/api/super-admin/email/tenants"),
        fetch("/api/super-admin/email/suppressions"),
        fetch("/api/super-admin/email/queues"),
      ]);
      const [tJson, sJson, qJson] = await Promise.all([tRes.json(), sRes.json(), qRes.json()]);
      if (tJson.success) setTenants(tJson.data?.tenants || []);
      if (sJson.success) setSuppressions(sJson.data?.suppressions || []);
      if (qJson.success) setQueues(qJson.data);
    } catch {
      toast.error("Failed to load governance controls");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleTenantPause = async (companyId: string, currentlyPaused: boolean) => {
    try {
      const res = await fetch("/api/super-admin/email/tenants", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          sendingPaused: !currentlyPaused,
          pauseReason: !currentlyPaused ? "Manually paused by Super Admin" : null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message);
      toast.success(!currentlyPaused ? "Tenant email sending paused" : "Tenant email sending resumed");
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || "Failed to update tenant status");
    }
  };

  const retryFailedQueue = async (queue: "delivery" | "broadcast") => {
    try {
      const res = await fetch("/api/super-admin/email/queues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queue, action: "retry_failed" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message);
      toast.success(json.message || "Retried failed jobs");
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || "Queue retry failed");
    }
  };

  const addSuppression = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSuppressEmail.trim()) return;
    try {
      const res = await fetch("/api/super-admin/email/suppressions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: newSuppressEmail.trim(), reason: "MANUAL_BLOCK", notes: newSuppressNotes.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message);
      toast.success("Added to global suppression list");
      setNewSuppressEmail("");
      setNewSuppressNotes("");
      await loadAll();
    } catch (err: any) {
      toast.error(err.message || "Failed to add suppression");
    }
  };

  const removeSuppression = async (id: string) => {
    try {
      const res = await fetch(`/api/super-admin/email/suppressions?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success("Suppression removed");
        await loadAll();
      }
    } catch {
      toast.error("Failed to remove suppression");
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Live BullMQ Queue Health */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <QueueListIcon className="w-5 h-5 text-orange-500" />
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              BullMQ Email Worker &amp; Queue Health
            </h3>
            {queues && (
              <span
                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                  queues.redisOnline
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                }`}
              >
                {queues.redisOnline ? "REDIS ONLINE" : "INLINE FALLBACK"}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={loadAll}
            className="text-xs font-semibold text-orange-600 flex items-center gap-1"
          >
            <ArrowPathIcon className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(["delivery", "broadcast"] as const).map((qKey) => {
            const q = queues?.[qKey] || { waiting: 0, active: 0, delayed: 0, failed: 0, completed: 0 };
            return (
              <div key={qKey} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between mb-3">
                  <span className="font-bold text-xs uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    email-{qKey}
                  </span>
                  {q.failed > 0 && (
                    <button
                      type="button"
                      onClick={() => retryFailedQueue(qKey)}
                      className="text-xs font-semibold text-orange-600 hover:underline"
                    >
                      Retry {q.failed} Failed
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-5 gap-2 text-center">
                  {["waiting", "active", "delayed", "failed", "completed"].map((k) => (
                    <div key={k} className="p-2 rounded-xl bg-white dark:bg-slate-900">
                      <div className="text-lg font-bold text-slate-900 dark:text-white">{q[k] ?? 0}</div>
                      <div className="text-[10px] text-slate-400 uppercase">{k}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tenant Resource Quotas & Kill-Switch */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <ShieldExclamationIcon className="w-5 h-5 text-orange-500" />
          <h3 className="font-bold text-base text-slate-900 dark:text-white">
            Tenant Email Quotas, Reputation &amp; Sending Kill-Switch
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase">
              <tr>
                <th className="py-2.5 pr-4">Tenant</th>
                <th className="py-2.5 pr-4">Provider</th>
                <th className="py-2.5 pr-4">Domains / IDs</th>
                <th className="py-2.5 pr-4">24h Volume</th>
                <th className="py-2.5 pr-4">Bounce / Compl.</th>
                <th className="py-2.5 pr-4">Daily / Monthly Limit</th>
                <th className="py-2.5 text-right">Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {tenants.map((t) => (
                <tr key={t.companyId}>
                  <td className="py-3 pr-4">
                    <div className="font-semibold text-slate-900 dark:text-white">{t.name}</div>
                    <div className="text-[11px] text-slate-400">{t.slug}</div>
                  </td>
                  <td className="py-3 pr-4">
                    {t.customProvider ? (
                      <span className="font-mono text-[11px]">{t.customProvider.provider}</span>
                    ) : (
                      <span className="text-slate-400">Fallback</span>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    {t.domainsCount} / {t.identitiesCount}
                  </td>
                  <td className="py-3 pr-4 font-semibold">{t.stats24h.sent24h}</td>
                  <td className="py-3 pr-4">
                    <span className={t.stats24h.bounceRate > 5 ? "text-rose-600 font-bold" : ""}>
                      {t.stats24h.bounceRate}%
                    </span>{" "}
                    / {t.stats24h.complaintRate}%
                  </td>
                  <td className="py-3 pr-4">
                    {t.quota.dailySendLimit.toLocaleString()} / {t.quota.monthlySendLimit.toLocaleString()}
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleTenantPause(t.companyId, Boolean(t.quota.sendingPaused))}
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg font-semibold ${
                        t.quota.sendingPaused
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                      }`}
                    >
                      {t.quota.sendingPaused ? <PlayIcon className="w-3.5 h-3.5" /> : <PauseIcon className="w-3.5 h-3.5" />}
                      {t.quota.sendingPaused ? "Resume" : "Pause"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Global Suppression List */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <NoSymbolIcon className="w-5 h-5 text-rose-500" />
          <h3 className="font-bold text-base text-slate-900 dark:text-white">
            Global Suppression List (Hard Bounces, Complaints &amp; Manual Blocks)
          </h3>
        </div>
        <form onSubmit={addSuppression} className="flex flex-col sm:flex-row gap-2">
          <input
            type="email"
            required
            value={newSuppressEmail}
            onChange={(e) => setNewSuppressEmail(e.target.value)}
            placeholder="bad-recipient@domain.com"
            className="flex-1 px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <input
            type="text"
            value={newSuppressNotes}
            onChange={(e) => setNewSuppressNotes(e.target.value)}
            placeholder="Reason / notes (optional)"
            className="flex-1 px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-700 text-white"
          >
            Suppress Address
          </button>
        </form>

        <div className="space-y-2">
          {suppressions.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-4">No suppressed email addresses.</p>
          ) : (
            suppressions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">{s.email}</span>
                  <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                    {s.reason}
                  </span>
                  {s.notes && <span className="ml-2 text-slate-400">{s.notes}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => removeSuppression(s.id)}
                  className="text-slate-400 hover:text-rose-500 p-1"
                  title="Remove suppression"
                >
                  <TrashIcon className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
