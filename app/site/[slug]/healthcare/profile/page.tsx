"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import useSWR from "swr";
import { clinicField, ClinicPage, BookLink, useClinic, useClinicUrl } from "@/components/site/healthcare/clinic";
import { goToSignIn } from "@/components/site/healthcare/signIn";
import CustomerDownloadsPanel from "@/components/site/shared/CustomerDownloadsPanel";
import { formatDay, formatMoney, localDate } from "@/components/site/services/useServiceBooking";

interface Visit { id: string; date: string; time: string; status: string; service: string | null; patientName: string | null; doctorId: string | null; doctorName: string | null }
interface Care {
  currency: string;
  appointments: Visit[];
  prescriptions: Array<{ id: string; medication: string; dosage: string; instructions: string | null; status: string; issuedDate: string }>;
  results: Array<{ id: string; testName: string; results: unknown; resultNotes: string | null; verifiedAt: string | null }>;
  invoices: Array<{ id: string; amount: number; balance: number; status: string; invoiceDate: string }>;
}

const load = async (url: string): Promise<Care> => {
  const res = await fetch(url, { cache: "no-store" });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) throw new Error(json?.message || "We could not load your records.");
  return json.data;
};
const words = (s: string) => { const w = s.toLowerCase().replace(/_/g, " "); return w.charAt(0).toUpperCase() + w.slice(1); };
const CHANGEABLE = ["PENDING", "SCHEDULED", "CONFIRMED"];
const list = "divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900";
const quiet = "text-sm text-slate-600 dark:text-slate-300";

/** Results are stored as { name: value } or as text. */
function resultRows(value: unknown): Array<[string, string]> {
  if (!value) return [];
  if (typeof value !== "object") return [["Result", String(value)]];
  return Object.entries(value as Record<string, unknown>).map(([k, v]) => [Array.isArray(value) ? "Result" : k, v && typeof v === "object" ? Object.values(v as object).join(" ") : String(v ?? "")]);
}

function Mover({ slug, visit, onDone, onClose }: { slug: string; visit: Visit; onDone: () => void; onClose: () => void }) {
  const { primary } = useClinic();
  const [date, setDate] = useState(visit.date);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    setSlots(null);
    setNote("");
    const q = new URLSearchParams({ date, ...(visit.doctorId ? { doctorId: visit.doctorId } : {}), ...(visit.service ? { service: visit.service } : {}) });
    fetch(`/api/site/${encodeURIComponent(slug)}/healthcare/booking?${q}`, { signal: abort.signal, cache: "no-store" })
      .then((r) => r.json())
      .then((j) => { setSlots(j?.data?.availableSlots || []); setNote(j?.data?.closedReason || (j?.success ? "" : j?.message) || ""); })
      .catch(() => { if (!abort.signal.aborted) { setSlots([]); setNote("We could not load the free times."); } });
    return () => abort.abort();
  }, [slug, date, visit.doctorId, visit.service]);
  const move = async (time: string) => {
    setBusy(true);
    const res = await fetch(`/api/site/${encodeURIComponent(slug)}/me/healthcare`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: visit.id, action: "reschedule", date, time }) });
    const json = await res.json().catch(() => null);
    setBusy(false);
    if (res.ok) onDone(); else setNote(json?.message || "Your appointment was not moved.");
  };
  return (
    <div className="mt-4 rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
      <label className="block max-w-xs text-sm font-semibold">New date<input type="date" min={localDate(0)} value={date} onChange={(e) => setDate(e.target.value)} className={`mt-1 font-normal ${clinicField}`} /></label>
      <div className="mt-3 flex flex-wrap gap-2" aria-live="polite">
        {slots === null ? <p className={quiet}>Loading times...</p> : slots.map((t) => (
          <button key={t} type="button" disabled={busy} onClick={() => move(t)} className="rounded-lg px-3 py-2 text-sm font-semibold tabular-nums text-white disabled:opacity-50" style={{ backgroundColor: primary }}>{t}</button>
        ))}
        {slots?.length === 0 && !note && <p className={quiet}>No free times on this day.</p>}
      </div>
      {note && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{note}</p>}
      <button type="button" onClick={onClose} className="mt-3 text-sm font-semibold underline">Keep the current time</button>
    </div>
  );
}

export default function MyCarePage() {
  const slug = String(useParams()?.slug || "");
  const { status } = useSession();
  const { store, primary } = useClinic();
  const url = useClinicUrl();
  const { data, error, isLoading, mutate } = useSWR<Care>(status === "authenticated" && slug ? `/api/site/${encodeURIComponent(slug)}/me/healthcare` : null, load);
  const [open, setOpen] = useState<{ id: string; mode: "move" | "cancel" } | null>(null);
  const [problem, setProblem] = useState("");

  const cancel = async (id: string) => {
    setProblem("");
    const res = await fetch(`/api/site/${encodeURIComponent(slug)}/me/healthcare`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action: "cancel" }) });
    const json = await res.json().catch(() => null);
    if (!res.ok) return setProblem(json?.message || "Your appointment was not cancelled.");
    setOpen(null);
    mutate();
  };

  if (status === "unauthenticated") {
    return (
      <ClinicPage title="My care" intro={`Sign in to see your appointments, prescriptions, results and bills with ${store.name || "the clinic"}.`}>
        <button type="button" onClick={() => goToSignIn("signin", url("/healthcare/profile"))} className="rounded-xl px-6 py-3 font-bold text-white" style={{ backgroundColor: primary }}>Sign in</button>
        <p className={`mt-4 ${quiet}`}>Booked without an account? Sign in with the same email address to find your appointment.</p>
      </ClinicPage>
    );
  }
  if (status === "loading" || isLoading) {
    return <ClinicPage title="My care"><div className="h-48 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" /></ClinicPage>;
  }
  if (error || !data) {
    return <ClinicPage title="My care"><p role="alert">{error?.message || "We could not load your records."} <button type="button" className="font-semibold underline" onClick={() => mutate()}>Try again</button></p></ClinicPage>;
  }

  const today = localDate(0);
  const upcoming = data.appointments.filter((a) => a.date >= today && !["COMPLETED", "CANCELED", "NO_SHOW"].includes(a.status)).reverse();
  const past = data.appointments.filter((a) => !upcoming.includes(a));
  const visit = (a: Visit, actions: boolean) => (
    <li key={a.id} className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-bold">{formatDay(a.date)} at {a.time}</p>
          <p className={quiet}>{[a.service, a.doctorName && `with ${a.doctorName}`, a.patientName && `for ${a.patientName}`].filter(Boolean).join(", ")}</p>
          <p className={quiet}>{a.status === "PENDING" ? "Waiting for the clinic to confirm" : words(a.status)}</p>
        </div>
        {actions && CHANGEABLE.includes(a.status) && (
          <div className="flex gap-4 text-sm font-semibold">
            <button type="button" className="underline" onClick={() => setOpen({ id: a.id, mode: "move" })}>Change time</button>
            <button type="button" className="underline" onClick={() => { setProblem(""); setOpen({ id: a.id, mode: "cancel" }); }}>Cancel</button>
          </div>
        )}
      </div>
      {open?.id === a.id && open.mode === "move" && <Mover slug={slug} visit={a} onClose={() => setOpen(null)} onDone={() => { setOpen(null); mutate(); }} />}
      {open?.id === a.id && open.mode === "cancel" && (
        <div className="mt-4 rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
          <p>Cancel this appointment?</p>
          {problem && <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{problem}</p>}
          <div className="mt-3 flex gap-4">
            <button type="button" onClick={() => cancel(a.id)} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white">Cancel appointment</button>
            <button type="button" onClick={() => setOpen(null)} className="text-sm font-semibold underline">Keep it</button>
          </div>
        </div>
      )}
    </li>
  );
  const block = (title: string, rows: React.ReactNode[]) => rows.length > 0 && (
    <section className="mt-10"><h2 className="mb-3 text-xl font-black">{title}</h2><ul className={list}>{rows}</ul></section>
  );

  return (
    <ClinicPage title="My care" action={<BookLink />}>
      {data.appointments.length === 0 && <p>You have no appointments here yet. <Link className="font-semibold underline" href={url("/healthcare/booking")}>Book one</Link>.</p>}
      {block("Upcoming appointments", upcoming.map((a) => visit(a, true)))}
      {block("Prescriptions", data.prescriptions.map((p) => (
        <li key={p.id} className="p-5"><p className="font-bold">{p.medication}, {p.dosage}</p>{p.instructions && <p className={quiet}>{p.instructions}</p>}<p className={quiet}>{words(p.status)}, issued {formatDay(p.issuedDate.slice(0, 10))}</p></li>
      )))}
      {block("Test results", data.results.map((r) => (
        <li key={r.id} className="p-5"><p className="font-bold">{r.testName}</p>
          <dl className={`mt-1 ${quiet}`}>{resultRows(r.results).map(([k, v], i) => <div key={i} className="flex gap-3"><dt>{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
          {r.resultNotes && <p className={quiet}>{r.resultNotes}</p>}{r.verifiedAt && <p className={quiet}>Checked {formatDay(r.verifiedAt.slice(0, 10))}</p>}</li>
      )))}
      {block("Bills", data.invoices.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 p-5"><div><p className="font-bold">{formatMoney(i.amount, data.currency)}</p><p className={quiet}>{formatDay(i.invoiceDate.slice(0, 10))}</p></div>
          <p className="text-sm font-semibold">{i.balance > 0 ? `${formatMoney(i.balance, data.currency)} to pay at the clinic` : words(i.status)}</p></li>
      )))}
      {block("Past appointments", past.map((a) => visit(a, false)))}
      {/* The panel has no dark styles, so it keeps a white card in both modes. */}
      <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800">
        <CustomerDownloadsPanel slug={slug} />
      </section>
    </ClinicPage>
  );
}
