"use client";

import React, { useState } from "react";
import { useStoreContext } from "@/contexts/StoreContext";

const input = "w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-base outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/30 dark:border-zinc-700 dark:bg-zinc-950";

export default function BookTablePage() {
  const { storeFormData } = useStoreContext() as any;
  const [form, setForm] = useState({ name: "", phone: "", email: "", guests: "2", date: "", time: "", request: "" });
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  const bind = (key: keyof typeof form) => ({ id: `r-${key}`, value: form[key], className: input, onChange: (e: any) => setForm((f) => ({ ...f, [key]: e.target.value })) });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === "sending") return;
    setState("sending");
    setError("");
    try {
      const res = await fetch("/api/shop/restaurant/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: storeFormData?.slug, customerName: form.name, customerPhone: form.phone, customerEmail: form.email || undefined,
          partySize: Number(form.guests), startTime: new Date(`${form.date}T${form.time}`).toISOString(), specialRequests: form.request || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.error || "We could not send your request. Please try again.");
      setState("done");
    } catch (err: any) {
      setError(err.message);
      setState("idle");
    }
  };

  return (
    <main className="min-h-screen bg-zinc-50 px-4 pb-24 pt-36 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <div className="mx-auto max-w-xl rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        {state === "done" ? (
          <div role="status" className="py-6 text-center">
            <h1 className="text-2xl font-bold">Request sent</h1>
            <p className="mt-2 text-zinc-600 dark:text-zinc-300">{storeFormData?.name || "The restaurant"} will confirm your table for {form.guests} on {new Date(`${form.date}T${form.time}`).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <h1 className="text-2xl font-bold">Book a table</h1>
            <div className="grid gap-4 sm:grid-cols-3">
              <label htmlFor="r-date" className="text-sm font-medium">Date<input {...bind("date")} type="date" required min={new Date().toLocaleDateString("en-CA")} /></label>
              <label htmlFor="r-time" className="text-sm font-medium">Time<input {...bind("time")} type="time" required /></label>
              <label htmlFor="r-guests" className="text-sm font-medium">Guests<input {...bind("guests")} type="number" min={1} max={100} required /></label>
            </div>
            <label htmlFor="r-name" className="block text-sm font-medium">Name<input {...bind("name")} required minLength={2} autoComplete="name" /></label>
            <label htmlFor="r-phone" className="block text-sm font-medium">Phone<input {...bind("phone")} type="tel" required autoComplete="tel" /></label>
            <label htmlFor="r-email" className="block text-sm font-medium">Email (optional)<input {...bind("email")} type="email" autoComplete="email" /></label>
            <label htmlFor="r-request" className="block text-sm font-medium">Anything we should know? (optional)<textarea {...bind("request")} rows={3} maxLength={500} /></label>
            {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">{error}</p>}
            <button type="submit" disabled={state === "sending"} className="w-full rounded-xl bg-orange-600 px-6 py-3.5 font-semibold text-white hover:bg-orange-700 disabled:opacity-60">{state === "sending" ? "Sending..." : "Request a table"}</button>
          </form>
        )}
      </div>
    </main>
  );
}
