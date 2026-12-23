"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";

interface Work {
  id: string; taskName: string; description: string | null; dueTime: string; status: string; priority: string; assignedToId: string | null;
  createdAt: string; assignedTo: { name: string | null } | null; createdBy: { name: string | null } | null;
}
interface Data { assignments: Work[]; issues: Work[]; staff: Array<{ userId: string; name: string; jobTitle: string }>; canManage: boolean }

const STATUS: Record<string, string> = { PENDING: "To do", IN_PROGRESS: "In progress", COMPLETED: "Done", CANCELED: "Cancelled" };
const FIELD = "w-full px-3 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500";
const BUTTON = "px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50";

/** Who does what at an event, and what has gone wrong. Managers assign; staff update their own work and report problems. */
export default function EventTeamPanel({ eventId }: { eventId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [duty, setDuty] = useState({ userId: "", duty: "", time: "", instructions: "" });
  const [issue, setIssue] = useState({ title: "", details: "", urgent: false });
  const url = `/api/admin/events/${eventId}/staff`;

  const load = useCallback(async () => {
    const res = await fetch(url, { cache: "no-store" }).catch(() => null);
    const json = await res?.json().catch(() => null);
    if (res?.ok) setData(json.data);
    else setError(json?.message || "The team could not be loaded.");
  }, [url]);
  useEffect(() => {
    setData(null);
    setError(null);
    load();
  }, [load]);

  const send = async (method: "POST" | "PATCH", body: unknown) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.message || "That did not work. Please try again.");
      await load();
      return true;
    } catch (err: any) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <p className="text-sm text-slate-500 dark:text-slate-400" role="status">{error || "Loading..."}</p>;
  const openIssues = data.issues.filter((i) => i.status === "PENDING" || i.status === "IN_PROGRESS");
  const set = (taskId: string, status: string) => send("PATCH", { taskId, status });

  const row = (w: Work, who: string, buttons: React.ReactNode) => (
    <li key={w.id} className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
      <div className="min-w-0">
        <p className={`text-sm font-semibold ${w.status === "COMPLETED" || w.status === "CANCELED" ? "text-slate-400 line-through" : ""}`}>
          {w.priority === "HIGH" && <ExclamationTriangleIcon className="inline w-4 h-4 mr-1 text-rose-600" aria-label="Urgent" />}
          {w.taskName}{w.dueTime ? ` (${w.dueTime})` : ""}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">{who} · {STATUS[w.status] || w.status}</p>
        {w.description && <p className="text-xs mt-1 whitespace-pre-line text-slate-600 dark:text-slate-300">{w.description}</p>}
      </div>
      <div className="flex gap-2 shrink-0">{buttons}</div>
    </li>
  );

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>}

      <section>
        <h4 className="text-sm font-bold">{data.canManage ? "Team" : "Your duties"}</h4>
        {data.assignments.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{data.canManage ? "Nobody is assigned yet." : "You have no duties at this event."}</p>}
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {data.assignments.map((w) => row(w, w.assignedTo?.name || "Staff", (
            <>
              {w.status === "PENDING" && <button type="button" disabled={busy} className={BUTTON} onClick={() => set(w.id, "IN_PROGRESS")}>Start</button>}
              {(w.status === "PENDING" || w.status === "IN_PROGRESS") && <button type="button" disabled={busy} className={BUTTON} onClick={() => set(w.id, "COMPLETED")}><CheckIcon className="inline w-3.5 h-3.5" /> Done</button>}
              {data.canManage && w.status !== "CANCELED" && w.status !== "COMPLETED" && <button type="button" disabled={busy} className={BUTTON} onClick={() => set(w.id, "CANCELED")}>Remove</button>}
            </>
          )))}
        </ul>
        {data.canManage && (
          <form
            className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await send("POST", { kind: "ASSIGNMENT", ...duty })) setDuty({ userId: "", duty: "", time: "", instructions: "" });
            }}
          >
            <select required aria-label="Staff member" className={FIELD} value={duty.userId} onChange={(e) => setDuty({ ...duty, userId: e.target.value })}>
              <option value="">Choose a staff member</option>
              {data.staff.map((s) => <option key={s.userId} value={s.userId}>{s.name} ({s.jobTitle})</option>)}
            </select>
            <input required maxLength={120} aria-label="Duty" placeholder="Duty, such as Main gate" className={FIELD} value={duty.duty} onChange={(e) => setDuty({ ...duty, duty: e.target.value })} />
            <input type="time" aria-label="Start time" className={FIELD} value={duty.time} onChange={(e) => setDuty({ ...duty, time: e.target.value })} />
            <input maxLength={1000} aria-label="Instructions" placeholder="Instructions (optional)" className={FIELD} value={duty.instructions} onChange={(e) => setDuty({ ...duty, instructions: e.target.value })} />
            <button type="submit" disabled={busy} className="sm:col-span-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50">Assign and notify</button>
          </form>
        )}
      </section>

      <section>
        <h4 className="text-sm font-bold">Problems{openIssues.length > 0 ? ` (${openIssues.length} open)` : ""}</h4>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {data.issues.map((w) => row(w, `Reported by ${w.createdBy?.name || "staff"}`, data.canManage && (w.status === "PENDING" || w.status === "IN_PROGRESS") && (
            <>
              {w.status === "PENDING" && <button type="button" disabled={busy} className={BUTTON} onClick={() => set(w.id, "IN_PROGRESS")}>On it</button>}
              <button type="button" disabled={busy} className={BUTTON} onClick={() => set(w.id, "COMPLETED")}>Solved</button>
            </>
          )))}
        </ul>
        <form
          className="mt-3 space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await send("POST", { kind: "ISSUE", ...issue })) setIssue({ title: "", details: "", urgent: false });
          }}
        >
          <input required maxLength={120} aria-label="Problem" placeholder="Report a problem, such as Scanner not working" className={FIELD} value={issue.title} onChange={(e) => setIssue({ ...issue, title: e.target.value })} />
          {issue.title && (
            <>
              <textarea rows={2} maxLength={1000} aria-label="Details" placeholder="Details (optional)" className={FIELD} value={issue.details} onChange={(e) => setIssue({ ...issue, details: e.target.value })} />
              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={issue.urgent} onChange={(e) => setIssue({ ...issue, urgent: e.target.checked })} /> Urgent</label>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-50">Tell the managers</button>
              </div>
            </>
          )}
        </form>
      </section>
    </div>
  );
}
