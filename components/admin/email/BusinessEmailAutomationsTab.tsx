"use client";

import React, { useState, useEffect } from "react";
import { BoltIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import toast from "react-hot-toast";

export default function BusinessEmailAutomationsTab({ companyId }: { companyId: string }) {
  const [rules, setRules] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [triggers, setTriggers] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [triggerEvent, setTriggerEvent] = useState("NEW_ORDER");
  const [templateId, setTemplateId] = useState("");
  const [recipientRule, setRecipientRule] = useState("CUSTOMER");

  const load = async () => {
    setLoading(true);
    try {
      const [aRes, tRes] = await Promise.all([
        fetch(`/api/admin/email/automations?companyId=${encodeURIComponent(companyId)}`),
        fetch(`/api/admin/email/templates?companyId=${encodeURIComponent(companyId)}`),
      ]);
      const [aJson, tJson] = await Promise.all([aRes.json(), tRes.json()]);
      if (aJson.success && aJson.data) {
        setRules(aJson.data.rules || []);
        setRuns(aJson.data.recentRuns || []);
        setTriggers(aJson.data.availableTriggers || []);
      }
      if (tJson.success) setTemplates(tJson.data?.templates || []);
    } catch {
      toast.error("Failed to load automations");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [companyId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/admin/email/automations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          triggerEvent,
          templateId: templateId || null,
          recipientRule,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message);
      toast.success("Automation rule created!");
      setName("");
      await load();
    } catch (err: any) {
      toast.error(err.message || "Failed to create rule");
    }
  };

  const toggleRule = async (id: string, current: boolean) => {
    await fetch(`/api/admin/email/automations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !current }),
    });
    await load();
  };

  const deleteRule = async (id: string) => {
    await fetch(`/api/admin/email/automations/${id}`, { method: "DELETE" });
    toast.success("Rule removed");
    await load();
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2">
          <BoltIcon className="w-5 h-5 text-orange-500" />
          <h3 className="font-bold text-base">13-Trigger Business Email Automation Builder</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Rule Name (e.g. Send Invoice Notice)"
            className="px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <select
            value={triggerEvent}
            onChange={(e) => setTriggerEvent(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            {triggers.map((t) => (
              <option key={t.id} value={t.id}>
                [{t.category}] {t.label}
              </option>
            ))}
          </select>
          <select
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="">Default System Copy</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                Template: {t.name}
              </option>
            ))}
          </select>
          <select
            value={recipientRule}
            onChange={(e) => setRecipientRule(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="CUSTOMER">Recipient: Customer</option>
            <option value="LEAD">Recipient: Lead</option>
            <option value="STORE_ADMIN">Recipient: Store Admin</option>
          </select>
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-orange-600 text-white"
        >
          <PlusIcon className="w-4 h-4" />
          Create Automation Rule
        </button>
      </form>

      {/* Active Rules */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <h4 className="font-bold text-sm">Configured Rules ({rules.length})</h4>
        {loading ? (
          <p className="text-xs text-slate-400">Loading rules...</p>
        ) : rules.length === 0 ? (
          <p className="text-xs text-slate-400">No automation rules configured yet.</p>
        ) : (
          rules.map((r) => (
            <div
              key={r.id}
              className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-3 text-xs"
            >
              <div>
                <div className="font-bold text-slate-900 dark:text-white">{r.name}</div>
                <div className="text-[11px] text-slate-400">
                  Trigger: <strong>{r.triggerEvent}</strong> · Runs: {r.runCount}
                  {r.template ? ` · Template: ${r.template.name}` : ""}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleRule(r.id, r.isActive)}
                  className={`px-2.5 py-1 rounded-lg font-bold ${
                    r.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {r.isActive ? "ACTIVE" : "PAUSED"}
                </button>
                <button type="button" onClick={() => deleteRule(r.id)} className="text-rose-500 p-1">
                  <TrashIcon className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Recent Runs */}
      {runs.length > 0 && (
        <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <h4 className="font-bold text-sm">Recent Automation Executions</h4>
          {runs.slice(0, 10).map((run) => (
            <div key={run.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span>{run.rule?.name || run.triggerEvent} → {run.recipient}</span>
              <span className="font-bold">{run.status}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
