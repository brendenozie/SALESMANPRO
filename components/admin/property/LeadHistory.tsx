"use client";

import React from "react";

export interface LeadActivity {
  id: string;
  type: "NOTE" | "REPLY" | "STATUS" | "ASSIGNED" | "CUSTOMER_UPDATE" | "CUSTOMER_MESSAGE" | "REQUEST" | "DOCUMENT";
  text: string;
  at: string;
  by?: string;
  channel?: string;
  status?: string;
}

const LABELS: Record<LeadActivity["type"], string> = {
  NOTE: "Note", REPLY: "Reply", STATUS: "Status", ASSIGNED: "Assignment", CUSTOMER_UPDATE: "Message to customer",
  CUSTOMER_MESSAGE: "From the customer", REQUEST: "Asked the customer for", DOCUMENT: "Document received",
};
const DELIVERY: Record<string, string> = { SENT: "Sent", FAILED: "Not delivered", NO_CHANNEL: "No channel to reach the customer" };

/** What happened to an inquiry, viewing or offer, newest first. */
export default function LeadHistory({ activity }: { activity?: LeadActivity[] | null }) {
  const entries = [...(activity || [])].sort((a, b) => +new Date(b.at) - +new Date(a.at));
  if (!entries.length) return <p className="text-sm text-slate-500 dark:text-slate-400">Nothing recorded yet.</p>;
  return (
    <ol className="space-y-3 max-h-64 overflow-y-auto pr-1">
      {entries.map((entry) => (
        <li key={entry.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-sm">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {LABELS[entry.type] || entry.type} · {new Date(entry.at).toLocaleString()}{entry.by ? ` · ${entry.by}` : ""}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-slate-800 dark:text-slate-100">{entry.text}</p>
          {entry.status && (
            <p className={`mt-1 text-xs font-semibold ${entry.status === "SENT" ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
              {DELIVERY[entry.status] || entry.status}{entry.channel ? ` (${entry.channel})` : ""}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
