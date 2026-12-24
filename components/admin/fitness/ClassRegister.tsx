"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api, MemberPicker, Modal, money, PRIMARY, SECONDARY, when, type PickedMember } from "./shared";

const STATUS: Record<string, string> = { CONFIRMED: "Booked", PENDING: "Not paid yet", WAITLISTED: "Waiting", ATTENDED: "Came", COMPLETED: "Came", NO_SHOW: "Missed" };
const MEMBERSHIP: Record<string, string> = { ACTIVE: "active", RENEWAL_DUE: "renewal due", EXPIRED: "ended", SUSPENDED: "paused", CANCELLED: "cancelled", PENDING: "not started" };

/** Who is in a class, whether their membership is good, and who came. Used at the desk and by the trainer. */
export default function ClassRegister({ companyId, scheduleId, onClose, onChanged }: { companyId: string; scheduleId: string; onClose: () => void; onChanged?: () => void }) {
  const [data, setData] = useState<{ schedule: any; roster: any[] } | null>(null);
  const [can, setCan] = useState<any>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [adding, setAdding] = useState(false);
  const [member, setMember] = useState<PickedMember | null>(null);
  const load = useCallback(() => api(`fitness-class-schedules/${scheduleId}`, companyId).then((r) => { setData(r.data); setCan(r.meta?.abilities || {}); }, (e) => setError(e.message)), [scheduleId, companyId]);
  useEffect(() => { void load(); }, [load]);
  const act = async (id: string, work: () => Promise<unknown>) => {
    setBusy(id);
    setError("");
    try { await work(); await load(); onChanged?.(); } catch (err: any) { setError(err.message); } finally { setBusy(""); }
  };
  const mark = (id: string, status: string) => act(id, () => api(`fitness-bookings/${id}`, companyId, { status }, "PUT"));
  return (
    <Modal title={data ? data.schedule.title : "Register"} onClose={onClose} wide>
      {data && <p className="mb-4 text-sm text-slate-600 dark:text-zinc-300">{when(data.schedule.startTime)}{data.schedule.educator?.user?.name ? `, ${data.schedule.educator.user.name}` : ""}{data.schedule.location?.name ? `, ${data.schedule.location.name}` : ""}. {data.schedule.bookedCount} of {data.schedule.maxCapacity} places taken.</p>}
      {error && <p role="alert" className="mb-3 text-sm font-medium text-rose-700 dark:text-rose-300">{error}</p>}
      {!data && !error && <p role="status">Loading the register…</p>}
      {data?.roster.length === 0 && <p className="text-sm">Nobody has booked yet.</p>}
      <ul className="divide-y divide-slate-100 dark:divide-zinc-800">
        {data?.roster.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="text-sm">
              <p className="font-semibold">{r.name}{r.waitlistPosition ? ` (waiting, number ${r.waitlistPosition})` : ""}</p>
              <p className="text-slate-600 dark:text-zinc-300">{r.membership ? `${r.membership.plan}, ${MEMBERSHIP[r.membership.status] || r.membership.status}` : "No membership"}{r.balanceDue > 0 ? `. ${money(r.currency, r.balanceDue)} due` : ""}{r.phone ? `. ${r.phone}` : ""}</p>
              {r.notes && <p className="text-slate-500 dark:text-zinc-400">{r.notes}</p>}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold">{STATUS[r.status] || r.status}</span>
              {can.coach || can.desk ? !["WAITLISTED", "PENDING"].includes(r.status) && (
                <>
                  <button type="button" disabled={busy === r.id || r.status === "ATTENDED"} aria-pressed={r.status === "ATTENDED"} onClick={() => mark(r.id, "ATTENDED")} className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-950 dark:text-emerald-200">Came</button>
                  <button type="button" disabled={busy === r.id || r.status === "NO_SHOW"} aria-pressed={r.status === "NO_SHOW"} onClick={() => mark(r.id, "NO_SHOW")} className="rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:bg-amber-950 dark:text-amber-200">Missed</button>
                </>
              ) : null}
              {can.desk && ["CONFIRMED", "PENDING", "WAITLISTED"].includes(r.status) && <button type="button" disabled={busy === r.id} onClick={() => mark(r.id, "CANCELLED")} className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:bg-rose-950/50 dark:text-rose-300">Take off</button>}
            </div>
          </li>
        ))}
      </ul>
      {can.desk && data && (adding ? (
        <div className="mt-4 space-y-3 border-t border-slate-200 pt-4 dark:border-zinc-800">
          <MemberPicker companyId={companyId} value={member} onPick={setMember} />
          <div className="flex gap-2"><button type="button" disabled={!member || busy === "add"} onClick={() => act("add", async () => { await api("fitness-bookings", companyId, { classScheduleId: scheduleId, consumerId: member!.id }); setMember(null); setAdding(false); })} className={PRIMARY}>Book them in</button><button type="button" onClick={() => setAdding(false)} className={SECONDARY}>Close</button></div>
        </div>
      ) : <button type="button" onClick={() => setAdding(true)} className={`${SECONDARY} mt-4`}>Add someone</button>)}
    </Modal>
  );
}
