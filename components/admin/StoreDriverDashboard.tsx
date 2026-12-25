"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeftIcon, ArrowPathIcon, CameraIcon, CheckBadgeIcon, ChevronRightIcon, MapPinIcon, PhoneIcon, TruckIcon } from "@heroicons/react/24/outline";
import { canHandOver, DRIVER_STEPS, FAILURE_REASONS, statusTone, type ShipmentMessage } from "@/lib/logistics/shipmentView";
import { bucketOf } from "@/lib/logistics/deliveryStatusGroups";
import { uploadMediaFileWithProgress } from "@/lib/media/uploadClient";

interface Job {
  id: string; trackingNumber: string; status: string; statusLabel: string;
  customerName: string | null; customerContact: string | null; senderName: string | null; senderPhone: string | null;
  pickupAddress: string | null; deliveryAddress: string | null; deliveryInstructions: string | null;
  packageDescription: string | null; packageWeightKg: number | null; packageQuantity: number | null; notes: string | null;
  scheduledFor: string | null; vehicle: string | null; needsPin: boolean; collectOnDelivery: { amount: number; label: string } | null;
  deliveredAt: string | null; proof: { recipientName: string | null } | null; messages: ShipmentMessage[];
  moving: { rooms: number; crew: number; originFloor: number; destinationFloor: number; packing: boolean; assembly: boolean; accessNotes: string | null; inventory: Array<{ item: string; qty: number; room: string }> } | null;
}
interface Driver { name: string | null; status: string; vehicle: { registration: string; model: string } | null; stats: { activeDeliveries: number; completedToday: number } }

const card = "rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900";
const field = "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white";
const big = "w-full rounded-2xl py-4 text-base font-bold disabled:opacity-50";
const primary = `${big} bg-sky-600 text-white hover:bg-sky-700`;
const quiet = `${big} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800`;
const time = (v: string | null) => (v ? new Date(v).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const directions = (address: string | null) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address || "")}`;

/** Where the phone is now, if the driver allows it. A step is never held up waiting for this. */
function whereAmI(allowed: boolean): Promise<{ lat: number; lng: number } | undefined> {
  if (!allowed || !navigator.geolocation) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const giveUp = setTimeout(() => resolve(undefined), 5000);
    navigator.geolocation.getCurrentPosition(
      (p) => { clearTimeout(giveUp); resolve({ lat: p.coords.latitude, lng: p.coords.longitude }); },
      () => { clearTimeout(giveUp); resolve(undefined); },
      { enableHighAccuracy: true, timeout: 4500, maximumAge: 60_000 },
    );
  });
}

export default function StoreDriverDashboard({ companyId }: { companyId: string; currentUserId: string }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [driver, setDriver] = useState<Driver | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [tab, setTab] = useState<"open" | "done">("open");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [share, setShare] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/driver/deliveries?filter=all", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error);
      setJobs(json.deliveries); setDriver(json.driver); setError(null);
    } catch {
      setError("Your deliveries could not be loaded. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    setShare(localStorage.getItem("driver-share-location") !== "no");
    const wanted = new URLSearchParams(window.location.search).get("delivery");
    if (wanted) setOpenId(wanted);
    const t = setInterval(() => document.visibilityState === "visible" && load(), 45_000);
    return () => clearInterval(t);
  }, [load]);

  const job = jobs.find((j) => j.id === openId) || null;
  const isOpen = (j: Job) => ["awaiting_pickup", "in_transit"].includes(bucketOf(j.status));
  const shown = jobs.filter((j) => (tab === "open" ? isOpen(j) : !isOpen(j))).sort((a, b) => (tab === "done" ? (b.deliveredAt || b.scheduledFor || "").localeCompare(a.deliveredAt || a.scheduledFor || "") : 0));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <main className="mx-auto max-w-lg p-4 pb-16 sm:p-6">
        <div aria-live="polite">
          {error && <p className="mb-4 rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">{error}</p>}
          {notice && <p className="mb-4 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">{notice}</p>}
        </div>
        {job ? (
          <JobView key={job.id} job={job} companyId={companyId} share={share} onStart={() => { setError(null); setNotice(null); }} onBack={() => { setOpenId(null); setNotice(null); }} onDone={async (message, close) => { setError(null); setNotice(message); if (close) setOpenId(null); await load(); }} onError={(m) => { setNotice(null); setError(m); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
        ) : (
          <>
            <header className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold">My deliveries</h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{driver?.name}{driver?.vehicle ? ` · ${driver.vehicle.registration}` : ""}</p>
              </div>
              <button type="button" onClick={load} aria-label="Refresh" className="rounded-xl border border-slate-300 p-2.5 hover:bg-white dark:border-slate-700 dark:hover:bg-slate-900"><ArrowPathIcon className="h-5 w-5" /></button>
            </header>
            {driver && driver.status !== "ACTIVE" && <p className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">Your driver account is not active. Contact your manager.</p>}
            <div className="mb-4 grid grid-cols-2 gap-3">
              <div className={`${card} p-4`}><p className="text-2xl font-bold tabular-nums">{driver?.stats.activeDeliveries ?? "–"}</p><p className="text-sm text-slate-600 dark:text-slate-300">To do</p></div>
              <div className={`${card} p-4`}><p className="text-2xl font-bold tabular-nums">{driver?.stats.completedToday ?? "–"}</p><p className="text-sm text-slate-600 dark:text-slate-300">Delivered today</p></div>
            </div>
            <div className="mb-4 grid grid-cols-2 rounded-xl border border-slate-300 p-1 dark:border-slate-700" role="group" aria-label="Show">
              {(["open", "done"] as const).map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)} className={`rounded-lg py-2 text-sm font-semibold ${tab === t ? "bg-sky-600 text-white" : "text-slate-700 dark:text-slate-200"}`}>{t === "open" ? "To do" : "Finished"}</button>)}
            </div>
            {shown.length === 0 ? (
              <div className={`${card} p-10 text-center`}><TruckIcon className="mx-auto mb-3 h-10 w-10 text-slate-400" /><p className="text-sm text-slate-600 dark:text-slate-300">{loading ? "Loading…" : tab === "open" ? "Nothing to deliver right now. New jobs appear here." : "Nothing finished yet."}</p></div>
            ) : (
              <ul className="space-y-3">
                {shown.map((j) => {
                  const unread = j.messages.filter((m) => m.from !== "DRIVER" && !m.seen).length;
                  return (
                    <li key={j.id}>
                      <button type="button" onClick={() => { setOpenId(j.id); setNotice(null); }} className={`${card} flex w-full items-center gap-3 p-4 text-left hover:border-sky-400`}>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2"><span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${statusTone(j.status)}`}>{j.statusLabel}</span>{unread > 0 && <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-semibold text-white">{unread} new</span>}</span>
                          <span className="mt-2 block truncate font-semibold">{bucketOf(j.status) === "awaiting_pickup" ? j.pickupAddress : j.deliveryAddress}</span>
                          <span className="block truncate text-sm text-slate-600 dark:text-slate-300">{j.packageDescription} · {time(tab === "done" ? j.deliveredAt || j.scheduledFor : j.scheduledFor)}</span>
                          {j.collectOnDelivery && <span className="mt-1 block text-sm font-semibold text-amber-700 dark:text-amber-400">Collect {j.collectOnDelivery.label}</span>}
                        </span>
                        <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-400" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <label className="mt-6 flex items-start gap-3 text-sm text-slate-700 dark:text-slate-200">
              <input type="checkbox" checked={share} onChange={(e) => { setShare(e.target.checked); localStorage.setItem("driver-share-location", e.target.checked ? "yes" : "no"); }} className="mt-0.5 h-4 w-4 rounded border-slate-400 text-sky-600" />
              <span>Send my location with each update<span className="block text-slate-600 dark:text-slate-300">Only when you press a button. You are not followed in between.</span></span>
            </label>
          </>
        )}
      </main>
    </div>
  );
}

function JobView({ job, companyId, share, onStart, onBack, onDone, onError }: { job: Job; companyId: string; share: boolean; onStart: () => void; onBack: () => void; onDone: (message: string, close?: boolean) => Promise<void>; onError: (message: string) => void }) {
  const [view, setView] = useState<"job" | "handover" | "problem">("job");
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [to, setTo] = useState<"TEAM" | "CUSTOMER">("TEAM");
  const bucket = bucketOf(job.status);
  const open = bucket === "awaiting_pickup" || bucket === "in_transit";

  const send = async (body: Record<string, unknown>, locate = false, close = false): Promise<boolean> => {
    setBusy(true);
    onStart();
    try {
      const location = locate ? await whereAmI(share) : undefined;
      const res = await fetch(`/api/driver/deliveries/${job.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, ...(location ? { location } : {}) }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || json.message || "That did not work. Please try again.");
      await onDone(json.message, close);
      return true;
    } catch (e: any) {
      onError(e.message === "Failed to fetch" ? "No connection. Your update was not saved. Try again when you have signal." : e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (view === "handover") return <Handover job={job} companyId={companyId} busy={busy} onBack={() => setView("job")} onError={onError} onSubmit={(body) => send(body, true, true)} />;
  if (view === "problem") return <Problem job={job} busy={busy} onBack={() => setView("job")} onSubmit={(body) => send(body, true, true)} />;

  const Stop = ({ name, address, person, phone, here }: { name: string; address: string | null; person: string | null; phone: string | null; here: boolean }) => (
    <div className={`p-4 ${here ? "" : "opacity-70"}`}>
      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{name}</p>
      <p className="mt-1 font-semibold">{address}</p>
      {person && <p className="text-sm text-slate-600 dark:text-slate-300">{person}</p>}
      {open && (
        <div className="mt-3 flex gap-2">
          <a href={directions(address)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700"><MapPinIcon className="h-4 w-4" /> Directions</a>
          {phone && <a href={`tel:${phone}`} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold dark:border-slate-700"><PhoneIcon className="h-4 w-4" /> Call</a>}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 py-1 text-sm font-semibold text-sky-700 dark:text-sky-400"><ArrowLeftIcon className="h-4 w-4" /> My deliveries</button>
      <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="font-mono text-xl font-bold">{job.trackingNumber}</h1><span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusTone(job.status)}`}>{job.statusLabel}</span></div>

      <div className={`${card} divide-y divide-slate-200 dark:divide-slate-800`}>
        <Stop name="Pick up" address={job.pickupAddress} person={job.senderName} phone={job.senderPhone} here={bucket !== "in_transit"} />
        <Stop name="Deliver" address={job.deliveryAddress} person={job.customerName} phone={job.customerContact} here={bucket !== "awaiting_pickup"} />
      </div>

      {(job.deliveryInstructions || job.collectOnDelivery) && (
        <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
          {job.collectOnDelivery && <p className="font-bold">Collect {job.collectOnDelivery.label} on delivery.</p>}
          {job.deliveryInstructions && <p className="whitespace-pre-line">{job.deliveryInstructions}</p>}
        </div>
      )}

      <div className={`${card} p-4 text-sm`}>
        <p className="font-semibold">{job.packageDescription}</p>
        <p className="text-slate-600 dark:text-slate-300">{[job.packageWeightKg && `${job.packageWeightKg} kg`, job.packageQuantity && `${job.packageQuantity} ${job.packageQuantity === 1 ? "piece" : "pieces"}`, job.vehicle, time(job.scheduledFor)].filter(Boolean).join(" · ")}</p>
        {job.notes && <p className="mt-2 whitespace-pre-line">{job.notes}</p>}
        {job.moving && (
          <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
            <p>{job.moving.rooms} rooms, crew of {job.moving.crew}. Floor {job.moving.originFloor} to floor {job.moving.destinationFloor}.{job.moving.packing ? " Packing." : ""}{job.moving.assembly ? " Assembly." : ""}</p>
            {job.moving.accessNotes && <p className="mt-1">{job.moving.accessNotes}</p>}
            {job.moving.inventory.length > 0 && <ul className="mt-2 list-inside list-disc">{job.moving.inventory.map((i, n) => <li key={n}>{i.qty} × {i.item}{i.room ? ` (${i.room})` : ""}</li>)}</ul>}
          </div>
        )}
      </div>

      {open && (
        <div className="space-y-3">
          {canHandOver(job.status) && <button type="button" onClick={() => setView("handover")} className={`${big} bg-emerald-600 text-white hover:bg-emerald-700`}>Hand over</button>}
          {(DRIVER_STEPS[job.status] || []).map((s, i) => <button key={s.status} type="button" disabled={busy} onClick={() => send({ status: s.status }, true)} className={i === 0 && !canHandOver(job.status) ? primary : quiet}>{busy ? "Saving…" : s.label}</button>)}
          <button type="button" onClick={() => setView("problem")} className={`${big} text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10`}>I cannot {bucket === "awaiting_pickup" ? "collect" : "deliver"} this</button>
        </div>
      )}
      {bucket === "delivered" && <p className={`${card} flex items-center gap-2 p-4 text-sm`}><CheckBadgeIcon className="h-5 w-5 text-emerald-600" /> Received by {job.proof?.recipientName || job.customerName}, {time(job.deliveredAt)}</p>}

      <div className={`${card} p-4`}>
        <h2 className="font-bold">Messages</h2>
        <ul className="mt-3 space-y-3">
          {job.messages.map((m) => (
            <li key={m.id} className={`rounded-xl p-3 text-sm ${m.from === "DRIVER" ? "ml-6 bg-sky-50 dark:bg-sky-500/10" : "mr-6 bg-slate-100 dark:bg-slate-800"}`}>
              <p className="text-xs text-slate-600 dark:text-slate-300">{m.from === "DRIVER" ? `You to the ${m.to === "CUSTOMER" ? "customer" : "office"}` : `${m.name} (${m.from === "TEAM" ? "office" : "customer"})`} · {time(m.at)}</p>
              <p className="mt-1 whitespace-pre-line">{m.text}</p>
              {m.from !== "DRIVER" && (m.seen ? <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">Seen</p> : <button type="button" disabled={busy} onClick={() => send({ action: "SEEN", messageId: m.id })} className="mt-2 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white">I have seen this</button>)}
            </li>
          ))}
          {job.messages.length === 0 && <li className="text-sm text-slate-600 dark:text-slate-300">No messages.</li>}
        </ul>
        {open && (
          <form className="mt-4 space-y-2" onSubmit={async (e) => { e.preventDefault(); if (await send({ action: "MESSAGE", text, to })) setText(""); }}>
            <textarea required rows={2} maxLength={1000} aria-label="Message" placeholder="Write a message" value={text} onChange={(e) => setText(e.target.value)} className={field} />
            <div className="flex gap-2">
              <select aria-label="Send to" value={to} onChange={(e) => setTo(e.target.value as any)} className={field}><option value="TEAM">To the office</option><option value="CUSTOMER">To the customer</option></select>
              <button disabled={busy} className="shrink-0 rounded-xl bg-sky-600 px-5 font-semibold text-white disabled:opacity-50">Send</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function Handover({ job, companyId, busy, onBack, onSubmit, onError }: { job: Job; companyId: string; busy: boolean; onBack: () => void; onSubmit: (body: Record<string, unknown>) => void; onError: (m: string) => void }) {
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState("");
  const [uploading, setUploading] = useState<number | null>(null);
  const [paid, setPaid] = useState<"" | "CASH" | "MPESA" | "CARD" | "NO">("");
  const [reference, setReference] = useState("");
  const [unpaid, setUnpaid] = useState("");
  const pad = useRef<HTMLCanvasElement>(null);
  const [signed, setSigned] = useState(false);
  const drawing = useRef(false);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - box.left) / box.width) * e.currentTarget.width, ((e.clientY - box.top) / box.height) * e.currentTarget.height] as const;
  };
  const addPhoto = async (file?: File) => {
    if (!file) return;
    setUploading(1);
    try {
      setPhoto(await uploadMediaFileWithProgress(file, { type: "image", companyId, onProgress: (p: number) => setUploading(p) } as any));
    } catch (e: any) {
      onError(e?.message || "The photo could not be sent. Try again, or use a signature.");
    } finally {
      setUploading(null);
    }
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      action: "CONFIRM_DELIVERY", note,
      proof: { recipientName: name, otpCode: pin, imageUrl: photo || undefined, signatureUrl: signed ? pad.current?.toDataURL("image/png") : undefined },
      ...(job.collectOnDelivery ? { payment: paid === "NO" ? { unpaidReason: unpaid } : { method: paid, reference } } : {}),
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 py-1 text-sm font-semibold text-sky-700 dark:text-sky-400"><ArrowLeftIcon className="h-4 w-4" /> Back</button>
      <h1 className="text-2xl font-bold">Hand over</h1>
      <div><label htmlFor="ho-name" className="mb-1.5 block text-sm font-semibold">Who received it?</label><input id="ho-name" required maxLength={120} autoComplete="off" placeholder={job.customerName || "Full name"} value={name} onChange={(e) => setName(e.target.value)} className={field} /></div>
      {job.needsPin && <div><label htmlFor="ho-pin" className="mb-1.5 block text-sm font-semibold">Handover PIN from the recipient</label><input id="ho-pin" required inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} className={`${field} text-center font-mono text-2xl tracking-[0.5em]`} /></div>}
      {job.collectOnDelivery && (
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-semibold">Collect {job.collectOnDelivery.label}</legend>
          <div className="grid grid-cols-2 gap-2">
            {([["CASH", "Cash"], ["MPESA", "M-Pesa"], ["CARD", "Card"], ["NO", "Not paid"]] as const).map(([id, text]) => <button key={id} type="button" aria-pressed={paid === id} onClick={() => setPaid(id)} className={`rounded-xl border py-3 text-sm font-semibold ${paid === id ? "border-sky-600 bg-sky-600 text-white" : "border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900"}`}>{text}</button>)}
          </div>
          {(paid === "MPESA" || paid === "CARD") && <input required aria-label="Payment reference" placeholder="Payment reference" value={reference} onChange={(e) => setReference(e.target.value)} className={field} />}
          {paid === "NO" && <input required aria-label="Why was it not paid?" placeholder="Why was it not paid?" value={unpaid} onChange={(e) => setUnpaid(e.target.value)} className={field} />}
        </fieldset>
      )}
      <div>
        <div className="mb-1.5 flex justify-between text-sm"><span className="font-semibold">Signature{job.needsPin ? " (optional)" : ""}</span>{signed && <button type="button" className="font-semibold text-sky-700 dark:text-sky-400" onClick={() => { const c = pad.current; c?.getContext("2d")?.clearRect(0, 0, c.width, c.height); setSigned(false); }}>Clear</button>}</div>
        <canvas ref={pad} width={400} height={140} aria-label="Signature area" className="h-36 w-full touch-none rounded-xl border border-dashed border-slate-400 bg-white"
          onPointerDown={(e) => { const c = e.currentTarget.getContext("2d")!; const [x, y] = point(e); e.currentTarget.setPointerCapture(e.pointerId); c.lineWidth = 2.5; c.lineCap = "round"; c.strokeStyle = "#0f172a"; c.beginPath(); c.moveTo(x, y); drawing.current = true; }}
          onPointerMove={(e) => { if (!drawing.current) return; const [x, y] = point(e); const c = e.currentTarget.getContext("2d")!; c.lineTo(x, y); c.stroke(); setSigned(true); }}
          onPointerUp={() => { drawing.current = false; }} onPointerCancel={() => { drawing.current = false; }} />
      </div>
      <div>
        <label className={`${quiet} flex cursor-pointer items-center justify-center gap-2`}><CameraIcon className="h-5 w-5" />{uploading !== null ? `Sending ${Math.round(uploading)}%` : photo ? "Take another photo" : `Take a photo${job.needsPin ? " (optional)" : ""}`}<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={(e) => addPhoto(e.target.files?.[0])} /></label>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo && <img src={photo} alt="Delivery" className="mt-3 h-40 w-full rounded-xl object-cover" />}
      </div>
      <div><label htmlFor="ho-note" className="mb-1.5 block text-sm font-semibold">Note (optional)</label><input id="ho-note" maxLength={300} placeholder="Left with reception" value={note} onChange={(e) => setNote(e.target.value)} className={field} /></div>
      {!job.needsPin && !signed && !photo && <p className="text-sm text-slate-600 dark:text-slate-300">Add a signature or a photo to finish.</p>}
      <button disabled={busy || uploading !== null || (!job.needsPin && !signed && !photo) || Boolean(job.collectOnDelivery && !paid)} className={`${big} bg-emerald-600 text-white hover:bg-emerald-700`}>{busy ? "Saving…" : "Complete delivery"}</button>
    </form>
  );
}

function Problem({ job, busy, onBack, onSubmit }: { job: Job; busy: boolean; onBack: () => void; onSubmit: (body: Record<string, unknown>) => void }) {
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const pickup = bucketOf(job.status) === "awaiting_pickup";
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); onSubmit({ action: "REPORT_EXCEPTION", exception: { reason, notes } }); }}>
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 py-1 text-sm font-semibold text-sky-700 dark:text-sky-400"><ArrowLeftIcon className="h-4 w-4" /> Back</button>
      <h1 className="text-2xl font-bold">{pickup ? "Could not collect" : "Could not deliver"}</h1>
      <p className="text-sm text-slate-600 dark:text-slate-300">The office is told at once, and the customer gets the reason.</p>
      <div><label htmlFor="pr-why" className="mb-1.5 block text-sm font-semibold">What happened?</label><select id="pr-why" required value={reason} onChange={(e) => setReason(e.target.value)} className={field}><option value="">Choose a reason</option>{Object.entries(FAILURE_REASONS).filter(([k]) => (pickup ? !["RECIPIENT_UNAVAILABLE", "REFUSED"].includes(k) : k !== "NOT_READY")).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <div><label htmlFor="pr-note" className="mb-1.5 block text-sm font-semibold">Details for the office</label><textarea id="pr-note" rows={4} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} className={field} /></div>
      <button disabled={busy} className={`${big} bg-rose-600 text-white hover:bg-rose-700`}>{busy ? "Saving…" : "Report this"}</button>
    </form>
  );
}
