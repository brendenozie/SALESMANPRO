"use client";

import React, { useMemo, useState } from "react";
import { Toaster, toast } from "react-hot-toast";
import { BeakerIcon, LightBulbIcon, PhoneIcon, PlusIcon, WrenchIcon } from "@heroicons/react/24/outline";
import LeadHistory, { type LeadActivity } from "@/components/admin/property/LeadHistory";
import FileRequestModal from "./FileRequestModal";

export interface Ticket {
  id: string;
  dbId: string;
  room: string;
  wing: string;
  category: string;
  issue: string;
  priority: string;
  status: string;
  notes: string;
  assignedToId: string | null;
  assignedToName: string | null;
  activity: LeadActivity[];
  reportedBy: { name: string; phone?: string | null };
  createdAt: string;
}

interface Props {
  initialTickets: Ticket[];
  rooms: { id: string; roomNumber: string; block?: { name: string } }[];
  staff: { id: string; name: string; job: string }[];
  /** Managers assign and file work. Other staff update what is assigned to them. */
  canManage: boolean;
  userId: string | null;
}

const TABS = ["All Tickets", "Active", "High Priority", "Completed"] as const;
const EDGE: Record<string, string> = { URGENT: "#b91c1c", HIGH: "#ef4444", MEDIUM: "#f59e0b", LOW: "#3b82f6" };
const BADGE: Record<string, string> = {
  PENDING: "bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400",
  IN_PROGRESS: "bg-blue-500/10 border-blue-500/20 text-blue-600 dark:text-blue-400",
  COMPLETED: "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400",
  CANCELLED: "bg-slate-500/10 border-slate-500/20 text-slate-600 dark:text-slate-400",
};
const isOpen = (t: Ticket) => ["PENDING", "IN_PROGRESS"].includes(t.status);
const FIELD = "w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-white focus:border-orange-500 outline-none";

function CategoryIcon({ category }: { category: string }) {
  if (category === "PLUMBING") return <BeakerIcon className="h-7 w-7" />;
  if (category === "ELECTRICAL") return <LightBulbIcon className="h-7 w-7" />;
  return <WrenchIcon className="h-7 w-7" />;
}

export default function MaintenancePageClient({ initialTickets, rooms, staff, canManage, userId }: Props) {
  const [tickets, setTickets] = useState(initialTickets);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [filter, setFilter] = useState<(typeof TABS)[number]>("All Tickets");
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const shown = useMemo(() => tickets.filter((t) =>
    filter === "Active" ? isOpen(t) : filter === "High Priority" ? ["HIGH", "URGENT"].includes(t.priority) : filter === "Completed" ? t.status === "COMPLETED" : true), [tickets, filter]);

  const change = async (ticket: Ticket, body: Record<string, unknown>, done: string) => {
    setBusyId(ticket.dbId);
    try {
      const res = await fetch(`/api/admin/property/maintenance/${ticket.dbId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.message || "The ticket could not be updated");
      setTickets((all) => all.map((t) => (t.dbId === ticket.dbId ? json.data : t)));
      toast.success(done);
      return true;
    } catch (error: any) {
      toast.error(error.message);
      return false;
    } finally {
      setBusyId(null);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 p-4 sm:p-8 font-sans">
      <Toaster position="top-right" />
      <div className="max-w-7xl mx-auto">
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 mb-12">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="h-1 w-10 bg-orange-500 rounded-full" />
              <span className="text-orange-500 text-[10px] font-black uppercase tracking-[0.2em]">Facility Upkeep</span>
            </div>
            <h1 className="text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Service <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-amber-500">Tickets.</span>
            </h1>
          </div>
          {canManage && (
            <button onClick={() => setIsModalOpen(true)} className="flex items-center gap-2 px-8 py-4 bg-orange-600 hover:bg-orange-500 text-white rounded-[2rem] font-bold text-sm transition-all shadow-lg shadow-orange-900/40">
              <PlusIcon className="h-5 w-5 stroke-[3px]" />
              File New Request
            </button>
          )}
        </header>

        <div className="flex gap-4 mb-8 overflow-x-auto pb-2">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border whitespace-nowrap transition-all ${
                filter === tab ? "bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-black dark:border-white" : "bg-white dark:bg-slate-900/50 text-slate-500 border-slate-200 dark:border-slate-800"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          {shown.length === 0 && (
            <p className="py-20 text-center text-sm font-medium text-slate-500 dark:text-slate-400 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-[2.5rem]">
              {tickets.length ? "No tickets match this filter." : canManage ? "No maintenance requests yet. Tenants report them from their portal, or you can file one." : "Nothing is assigned to you."}
            </p>
          )}
          {shown.map((tkt) => {
            const mayUpdate = canManage || (Boolean(userId) && tkt.assignedToId === userId);
            const expanded = openId === tkt.dbId;
            const busy = busyId === tkt.dbId;
            return (
              <div key={tkt.dbId} className="bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-[2.5rem] p-6 border-l-4 transition-all" style={{ borderLeftColor: EDGE[tkt.priority] || EDGE.LOW }}>
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="flex items-center gap-6 w-full lg:w-1/2 min-w-0">
                    <div className="h-14 w-14 shrink-0 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center text-orange-500 dark:text-orange-400">
                      <CategoryIcon category={tkt.category} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-[10px] font-mono text-slate-500 uppercase tracking-tighter">{tkt.id}</span>
                        <span className="text-[10px] font-black text-orange-600 dark:text-orange-500 uppercase tracking-widest">{tkt.wing ? `${tkt.wing} · ` : ""}Unit {tkt.room}</span>
                        <span className="text-[10px] font-bold text-slate-500 uppercase">{tkt.priority}</span>
                      </div>
                      <h4 className="text-lg font-bold text-slate-900 dark:text-white leading-tight break-words">{tkt.issue}</h4>
                      <p className="text-[10px] text-slate-500 font-medium mt-1 uppercase tracking-wider">
                        Reported by {tkt.reportedBy.name}, {new Date(tkt.createdAt).toLocaleDateString()}{tkt.assignedToName ? ` · With ${tkt.assignedToName}` : " · Not assigned"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 lg:ml-auto">
                    <span className={`px-4 py-2 rounded-xl border text-[9px] font-black uppercase tracking-widest ${BADGE[tkt.status] || BADGE.PENDING}`}>{tkt.status.replace("_", " ")}</span>
                    {mayUpdate && tkt.status === "PENDING" && (
                      <button disabled={busy} onClick={() => change(tkt, { status: "IN_PROGRESS" }, "Work started. The tenant is told")} className="px-5 py-3 bg-blue-600/10 hover:bg-blue-600 text-blue-600 dark:text-blue-400 hover:text-white border border-blue-600/20 rounded-xl text-[10px] font-black uppercase transition-all disabled:opacity-50">
                        Start
                      </button>
                    )}
                    {mayUpdate && isOpen(tkt) && (
                      <button disabled={busy} onClick={() => change(tkt, { status: "COMPLETED" }, "Marked resolved. The tenant is told")} className="px-5 py-3 bg-emerald-600/10 hover:bg-emerald-600 text-emerald-600 dark:text-emerald-500 hover:text-white border border-emerald-600/20 rounded-xl text-[10px] font-black uppercase transition-all disabled:opacity-50">
                        Mark Resolved
                      </button>
                    )}
                    <button
                      aria-expanded={expanded}
                      onClick={() => { setOpenId(expanded ? null : tkt.dbId); setNote(""); }}
                      className="px-5 py-3 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl text-[10px] font-black uppercase transition-all"
                    >
                      {expanded ? "Close" : "Details"}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      {canManage && (
                        <>
                          <label className="block space-y-1.5">
                            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Assigned to</span>
                            <select value={tkt.assignedToId || ""} disabled={busy} onChange={(e) => change(tkt, { assignedToId: e.target.value || null }, e.target.value ? "Assigned. They have been told" : "No longer assigned")} className={FIELD}>
                              <option value="">Nobody yet</option>
                              {tkt.assignedToId && !staff.some((s) => s.id === tkt.assignedToId) && <option value={tkt.assignedToId}>{tkt.assignedToName}</option>}
                              {staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.job})</option>)}
                            </select>
                          </label>
                          {staff.length === 0 && <p className="text-xs text-slate-500">Add team members with a login under Staff to assign work to them.</p>}
                          <div className="grid grid-cols-2 gap-3">
                            <label className="block space-y-1.5">
                              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Priority</span>
                              <select value={tkt.priority} disabled={busy} onChange={(e) => change(tkt, { priority: e.target.value }, "Priority changed")} className={FIELD}>
                                {["LOW", "MEDIUM", "HIGH", "URGENT"].map((p) => <option key={p}>{p}</option>)}
                              </select>
                            </label>
                            <label className="block space-y-1.5">
                              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Status</span>
                              <select value={tkt.status} disabled={busy} onChange={(e) => change(tkt, { status: e.target.value }, "Status changed")} className={FIELD}>
                                {["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
                              </select>
                            </label>
                          </div>
                        </>
                      )}
                      {mayUpdate && (
                        <form onSubmit={async (e) => { e.preventDefault(); if (note.trim() && (await change(tkt, { notes: note.trim() }, "Update saved"))) setNote(""); }} className="space-y-2">
                          <label className="block space-y-1.5">
                            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Progress note (the tenant can read the latest one)</span>
                            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was done, or what is needed" className={`${FIELD} resize-none`} />
                          </label>
                          <button disabled={busy || !note.trim()} className="px-5 py-2.5 bg-orange-600 hover:bg-orange-500 text-white rounded-xl text-[10px] font-black uppercase transition-all disabled:opacity-50">Save note</button>
                        </form>
                      )}
                      {tkt.reportedBy.phone && (
                        <a href={`tel:${tkt.reportedBy.phone}`} className="inline-flex items-center gap-2 text-xs font-bold text-orange-600 dark:text-orange-400 hover:underline">
                          <PhoneIcon className="h-4 w-4" /> Call {tkt.reportedBy.name}
                        </a>
                      )}
                    </div>
                    <div>
                      <p className="mb-2 text-[10px] font-black text-slate-500 uppercase tracking-widest">History</p>
                      <LeadHistory activity={tkt.activity} />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {isModalOpen && <FileRequestModal rooms={rooms} onClose={() => setIsModalOpen(false)} onSuccess={(created: Ticket) => setTickets((all) => [created, ...all])} />}
    </main>
  );
}
