"use client";

import React, { useState, useEffect } from "react";
import { ChartBarIcon, ArrowPathIcon } from "@heroicons/react/24/outline";

export default function BusinessEmailAnalyticsTab({ companyId }: { companyId: string }) {
  const [data, setData] = useState<any>(null);
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/email/analytics?companyId=${encodeURIComponent(companyId)}&days=${days}`);
      const json = await res.json();
      if (json.success) setData(json.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [companyId, days]);

  const d = data?.delivery || {};
  const inbox = data?.inbox || {};

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ChartBarIcon className="w-5 h-5 text-orange-500" />
          <h3 className="font-bold text-base">Email Delivery &amp; Inbox SLA Analytics</h3>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={days}
            onChange={(e) => setDays(parseInt(e.target.value, 10))}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value={7}>Last 7 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={90}>Last 90 Days</option>
          </select>
          <button type="button" onClick={load} className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <ArrowPathIcon className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Provider Accepted", val: d.providerAccepted ?? 0 },
          { label: "Confirmed Delivered", val: d.confirmedDelivered ?? 0 },
          { label: "Bounced", val: d.bounced ?? 0 },
          { label: "Failed", val: d.failed ?? 0 },
          { label: "Unread Inbox", val: inbox.unreadThreads ?? 0 },
          {
            label: "Avg 1st Response",
            val: inbox.avgFirstResponseMinutes !== null && inbox.avgFirstResponseMinutes !== undefined
              ? `${inbox.avgFirstResponseMinutes}m`
              : "N/A",
          },
        ].map((card) => (
          <div
            key={card.label}
            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white">{card.val}</div>
            <div className="text-[11px] text-slate-400 mt-0.5">{card.label}</div>
          </div>
        ))}
      </div>

      <p className="text-[11px] text-slate-400">
        Metrics strictly distinguish between provider acceptance (SENT) and webhook-confirmed delivery (DELIVERED).
        Bounce rate: <strong>{d.bounceRatePct ?? 0}%</strong>.
      </p>
    </div>
  );
}
