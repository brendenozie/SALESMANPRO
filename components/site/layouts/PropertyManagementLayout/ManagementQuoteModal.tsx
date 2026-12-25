"use client";

import React, { useState } from "react";
import { CheckCircleIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useSession } from "next-auth/react";
import { useStoreContext } from "@/contexts/StoreContext";
import { contactPayload } from "../RealEstateLayout/contactPayload";

export interface QuoteDetails { location: string; propertyType: string; minUnits?: string; maxUnits?: string }

const FIELD = "w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.06] px-4 py-3 text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-emerald-500";

/** A landlord asks for a management proposal. It arrives in the office as an inquiry. */
export default function ManagementQuoteModal({ details, onClose }: { details: QuoteDetails; onClose: () => void }) {
  const store = useStoreContext()?.storeFormData;
  const { data: session } = useSession();
  const [form, setForm] = useState({ name: session?.user?.name || "", email: session?.user?.email || "", phone: "", message: "", website: "" });
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const set = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  const units = [details.minUnits, details.maxUnits].filter(Boolean).join(" to ");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    setError("");
    try {
      const summary = [
        "Property management proposal requested.", details.location && `Location: ${details.location}`, details.propertyType && `Property type: ${details.propertyType}`,
        units && `Units: ${units}`, form.message.trim() && `Message: ${form.message.trim()}`,
      ].filter(Boolean).join("\n");
      const res = await fetch("/api/admin/inquiries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(contactPayload(store as any, { ...form, message: summary })) });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success === false) throw new Error(json?.message || "Your request could not be sent. Please try again.");
      setState("sent");
    } catch (err: any) {
      setError(err.message);
      setState("idle");
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="quote-title" onClick={(e) => e.stopPropagation()} className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 dark:border-white/15 bg-white dark:bg-gray-900 p-6 sm:p-8 text-slate-900 dark:text-white shadow-2xl">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 rounded-full p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"><XMarkIcon className="h-5 w-5" /></button>
        {state === "sent" ? (
          <div className="py-8 text-center">
            <CheckCircleIcon className="mx-auto h-14 w-14 text-emerald-500" />
            <h2 id="quote-title" className="mt-4 text-2xl font-black">Request received</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-gray-300">We will contact you about managing your property.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <h2 id="quote-title" className="text-2xl font-black">Get a management proposal</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-gray-300">{[details.propertyType, details.location, units && `${units} units`].filter(Boolean).join(", ") || "Tell us about your property."}</p>
            </div>
            <input name="name" required value={form.name} onChange={set} placeholder="Your name" aria-label="Your name" className={FIELD} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input name="email" type="email" required value={form.email} onChange={set} placeholder="Email" aria-label="Email" className={FIELD} />
              <input name="phone" type="tel" required value={form.phone} onChange={set} placeholder="Phone" aria-label="Phone" className={FIELD} />
            </div>
            <textarea name="message" rows={3} value={form.message} onChange={set} placeholder="Anything we should know? (optional)" aria-label="Message" className={`${FIELD} resize-none`} />
            <input name="website" value={form.website} onChange={set} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
            {error && <p role="alert" className="text-sm font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
            <button disabled={state === "sending"} className="w-full rounded-2xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 py-3.5 text-sm font-extrabold text-white dark:text-gray-950 transition-colors disabled:opacity-60">{state === "sending" ? "Sending..." : "Request Proposal"}</button>
          </form>
        )}
      </div>
    </div>
  );
}
