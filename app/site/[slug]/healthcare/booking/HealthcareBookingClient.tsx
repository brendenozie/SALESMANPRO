"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { CheckCircleIcon } from "@heroicons/react/24/solid";
import { clinicField as field, ClinicPage, useClinic, useClinicUrl } from "@/components/site/healthcare/clinic";
import { formatDay, formatMoney } from "@/components/site/services/useServiceBooking";

export interface PublicClinic {
  currency: string;
  phone: string | null;
  today: string;
  services: Array<{ id: string; name: string; description: string | null; price: number; duration: string }>;
  fallbackService: string | null;
  doctors: Array<{ id: string; name: string; specialty: string }>;
  terms: { confirmedAtOnce: boolean };
}

interface Props {
  slug: string;
  clinicName: string;
  clinic: PublicClinic;
  defaultServiceId?: string;
  defaultDoctorId?: string;
}

interface Booked {
  reference: string;
  service: string;
  doctorName: string | null;
  date: string;
  time: string;
  status: string;
}

const step = "text-lg font-bold text-slate-900 dark:text-white";
const card = "rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:p-8";

export default function HealthcareBookingClient({ slug, clinicName, clinic, defaultServiceId = "", defaultDoctorId = "" }: Props) {
  const url = useClinicUrl();
  const { primary } = useClinic();
  const { data: session } = useSession();
  const [serviceId, setServiceId] = useState(
    clinic.services.some((s) => s.id === defaultServiceId) ? defaultServiceId : clinic.services[0]?.id || "",
  );
  const [doctorId, setDoctorId] = useState(clinic.doctors.some((d) => d.id === defaultDoctorId) ? defaultDoctorId : "");
  const [date, setDate] = useState(clinic.today);
  const [time, setTime] = useState("");
  const [day, setDay] = useState<{ loading: boolean; error: string; closed: string; slots: string[] }>({ loading: true, error: "", closed: "", slots: [] });
  const [refresh, setRefresh] = useState(0);
  const [form, setForm] = useState({ name: "", email: "", phone: "", notes: "" });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [booked, setBooked] = useState<Booked | null>(null);

  const service = useMemo(() => clinic.services.find((s) => s.id === serviceId), [clinic.services, serviceId]);
  const endpoint = `/api/site/${encodeURIComponent(slug)}/healthcare/booking`;

  useEffect(() => {
    const me = session?.user as { name?: string; email?: string } | undefined;
    if (me) setForm((f) => ({ ...f, name: f.name || me.name || "", email: f.email || me.email || "" }));
  }, [session]);

  useEffect(() => {
    if (!date) return;
    const abort = new AbortController();
    setDay((d) => ({ ...d, loading: true, error: "" }));
    const query = new URLSearchParams({ date });
    if (doctorId) query.set("doctorId", doctorId);
    if (serviceId) query.set("serviceId", serviceId);
    fetch(`${endpoint}?${query}`, { signal: abort.signal, cache: "no-store" })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) throw new Error(json?.message || "We could not load the free times.");
        const slots: string[] = json.data.availableSlots;
        setDay({ loading: false, error: "", closed: json.data.closedReason || "", slots });
        setTime((t) => (slots.includes(t) ? t : ""));
      })
      .catch((err) => {
        if (!abort.signal.aborted) setDay({ loading: false, error: err.message, closed: "", slots: [] });
      });
    return () => abort.abort();
  }, [endpoint, date, doctorId, serviceId, refresh]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!time) return setError("Please choose a time.");
    setSending(true);
    setError("");
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, serviceId: serviceId || undefined, doctorId: doctorId || undefined, date, timeSlot: time }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        // Someone else may have taken the time while this form was open.
        if (res.status === 409) setRefresh((n) => n + 1);
        throw new Error(json?.message || "Your appointment was not booked. Please try again.");
      }
      setBooked(json.data.appointment);
      window.scrollTo({ top: 0 });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  if (booked) {
    const confirmed = booked.status === "CONFIRMED";
    return (
      <ClinicPage title={confirmed ? "Your appointment is confirmed" : "Request sent"}>
        <div role="status" className={`max-w-2xl ${card}`}>
          <CheckCircleIcon className="h-12 w-12" style={{ color: primary }} aria-hidden />
          <dl className="mt-5 space-y-3">
            {[
              ["When", `${formatDay(booked.date)} at ${booked.time}`],
              ["For", booked.service],
              ["With", booked.doctorName || (confirmed ? "" : "A doctor the clinic will choose")],
              ["Reference", booked.reference],
            ].map(([k, v]) => v && (
              <div key={k} className="flex gap-4"><dt className="w-24 shrink-0 text-slate-500 dark:text-slate-400">{k}</dt><dd className="font-semibold">{v}</dd></div>
            ))}
          </dl>
          <p className="mt-6 text-slate-600 dark:text-slate-300">
            {confirmed ? "We have sent the details to you." : `${clinicName} will confirm your appointment and let you know.`}
            {clinic.phone && <> To change it, call <a className="font-semibold underline" href={`tel:${clinic.phone}`}>{clinic.phone}</a>.</>}
          </p>
          <div className="mt-6 flex flex-wrap gap-4">
            <Link href={url("/healthcare/profile")} className="rounded-xl px-5 py-3 font-bold text-white" style={{ backgroundColor: primary }}>See my appointments</Link>
            <button type="button" className="font-semibold underline" onClick={() => { setBooked(null); setTime(""); setRefresh((n) => n + 1); }}>Book another</button>
          </div>
        </div>
      </ClinicPage>
    );
  }

  return (
    <ClinicPage
      title="Book an appointment"
      intro={clinic.terms.confirmedAtOnce ? "Choose a time below. Your appointment is confirmed straight away." : "Choose a time below. The clinic confirms each request and lets you know."}
    >
      <form onSubmit={submit} className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <section className={card}>
            <h2 className={step}>What do you need?</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold">
                Service
                {clinic.services.length > 0 ? (
                  <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} className={`mt-1 font-normal ${field}`}>
                    {clinic.services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                ) : (
                  <input readOnly value={clinic.fallbackService || ""} className={`mt-1 font-normal ${field}`} />
                )}
              </label>
              {clinic.doctors.length > 0 && (
                <label className="block text-sm font-semibold">
                  Doctor
                  <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className={`mt-1 font-normal ${field}`}>
                    <option value="">Any available doctor</option>
                    {clinic.doctors.map((d) => <option key={d.id} value={d.id}>{d.name}, {d.specialty}</option>)}
                  </select>
                </label>
              )}
            </div>
            {service?.description && <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{service.description}</p>}
          </section>

          <section className={card}>
            <h2 className={step}>When?</h2>
            <label className="mt-4 block max-w-xs text-sm font-semibold">
              Date
              <input type="date" required min={clinic.today} value={date} onChange={(e) => setDate(e.target.value)} className={`mt-1 font-normal ${field}`} />
            </label>
            <div className="mt-5" aria-live="polite" aria-busy={day.loading}>
              {day.loading && day.slots.length === 0 ? (
                <div className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
              ) : day.error ? (
                <p className="text-red-700 dark:text-red-300">{day.error} <button type="button" className="font-semibold underline" onClick={() => setRefresh((n) => n + 1)}>Try again</button></p>
              ) : day.slots.length === 0 ? (
                <p className="text-slate-600 dark:text-slate-300">{day.closed || "No free times on this day."} Please choose another date{doctorId ? " or doctor" : ""}.</p>
              ) : (
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">Time</legend>
                  <div className={`grid grid-cols-3 gap-2 sm:grid-cols-5 ${day.loading ? "opacity-60" : ""}`}>
                    {day.slots.map((slot) => (
                      <label key={slot} className="cursor-pointer">
                        <input type="radio" name="time" value={slot} checked={time === slot} onChange={() => { setTime(slot); setError(""); }} className="peer sr-only" />
                        <span
                          className="block rounded-xl border border-slate-300 py-2.5 text-center font-semibold tabular-nums text-slate-900 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-600 dark:border-slate-700 dark:text-white"
                          style={time === slot ? { backgroundColor: primary, borderColor: primary, color: "#fff" } : undefined}
                        >
                          {slot}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </div>
          </section>

          <section className={card}>
            <h2 className={step}>Who is coming?</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold sm:col-span-2">Patient&apos;s full name<input required minLength={2} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={`mt-1 font-normal ${field}`} /></label>
              <label className="block text-sm font-semibold">Email<input required type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={`mt-1 font-normal ${field}`} /></label>
              <label className="block text-sm font-semibold">Phone<input required type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={`mt-1 font-normal ${field}`} /></label>
              <label className="block text-sm font-semibold sm:col-span-2">Anything the clinic should know? (optional)<textarea rows={3} maxLength={1000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={`mt-1 font-normal ${field}`} /></label>
            </div>
          </section>
        </div>

        <aside className={`${card} lg:sticky lg:top-28`}>
          <h2 className={step}>Your visit</h2>
          <p className="mt-3 font-semibold">{service?.name || clinic.fallbackService}</p>
          {service && <p className="text-sm text-slate-600 dark:text-slate-300">{service.duration}{service.price > 0 ? `, ${formatMoney(service.price, clinic.currency)}` : ""}</p>}
          <p className="mt-3 text-slate-600 dark:text-slate-300">{time ? `${formatDay(date)} at ${time}` : "Choose a time to continue"}</p>
          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>}
          <button type="submit" disabled={sending || !time} className="mt-5 w-full rounded-xl px-5 py-3.5 font-bold text-white transition hover:brightness-110 disabled:opacity-50" style={{ backgroundColor: primary }}>
            {sending ? "Sending..." : clinic.terms.confirmedAtOnce ? "Book appointment" : "Request appointment"}
          </button>
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">You pay at the clinic. In an emergency, do not wait for an appointment: call your local emergency number.</p>
        </aside>
      </form>
    </ClinicPage>
  );
}
