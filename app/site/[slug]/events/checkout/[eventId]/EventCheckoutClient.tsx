"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ArrowLeftIcon, CalendarIcon, ExclamationTriangleIcon, MapPinIcon, MinusIcon, PlusIcon } from "@heroicons/react/24/outline";
import { eventPeriod, money } from "@/lib/events/format";

interface Ticket {
  id: string; name: string; description: string | null; price: number; currency: string; left: number; min: number; max: number;
}
interface Props {
  slug: string;
  event: { id: string; title: string; startDateTime: string; endDateTime: string | null; location: string | null; terms: string | null; refundPolicy: string | null };
  tickets: Ticket[];
  paymentMethods: { id: string; label: string }[];
}
interface Promo { code: string; name: string; discountType: string; discountValue: number }

const STEPS = ["Tickets", "Your details", "Payment"] as const;
const FIELD = "w-full px-4 py-3 rounded-xl border bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500";
const CARD = "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl";

export default function EventCheckoutClient({ slug, event, tickets, paymentMethods }: Props) {
  const router = useRouter();
  const { data: session } = useSession();
  const [step, setStep] = useState(0);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [names, setNames] = useState<Record<string, string[]>>({});
  const [buyer, setBuyer] = useState({ name: "", email: "", phone: "" });
  const [method, setMethod] = useState(paymentMethods[0]?.id || "");
  const [mpesaPhone, setMpesaPhone] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<Promo | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  /** The same order sent twice (double tap, lost connection) must stay one order. */
  const attempt = useRef<{ key: string; body: string } | null>(null);

  useEffect(() => {
    const user = session?.user as { name?: string; email?: string; phone?: string } | undefined;
    if (!user) return;
    setBuyer((b) => ({ name: b.name || user.name || "", email: b.email || user.email || "", phone: b.phone || user.phone || "" }));
    setMpesaPhone((p) => p || user.phone || "");
  }, [session]);

  const chosen = useMemo(() => tickets.filter((t) => quantities[t.id] > 0), [tickets, quantities]);
  const currency = chosen[0]?.currency || tickets[0]?.currency || "KES";
  const subtotal = chosen.reduce((sum, t) => sum + t.price * quantities[t.id], 0);
  const discount = !appliedPromo
    ? 0
    : Math.min(subtotal, appliedPromo.discountType === "PERCENTAGE" ? Math.round(subtotal * appliedPromo.discountValue) / 100 : appliedPromo.discountValue);
  const total = Math.max(0, Math.round((subtotal - discount) * 100) / 100);

  const setQuantity = (ticket: Ticket, wanted: number) => {
    // Going below the smallest order means not taking the ticket at all.
    const current = quantities[ticket.id] || 0;
    const next = wanted > ticket.max ? ticket.max : wanted < ticket.min ? (wanted > current ? ticket.min : 0) : wanted;
    setQuantities((q) => ({ ...q, [ticket.id]: next }));
    setErrors({});
  };

  const check = (which: number) => {
    const found: Record<string, string> = {};
    if (which === 0) {
      if (chosen.length === 0) found.tickets = "Choose at least one ticket.";
      if (new Set(chosen.map((t) => t.currency)).size > 1) found.tickets = "Tickets in different currencies must be ordered separately.";
    }
    if (which === 1) {
      if (!buyer.name.trim()) found.name = "Enter your name.";
      if (!/^\S+@\S+\.\S+$/.test(buyer.email.trim())) found.email = "Enter a valid email address. We send your tickets there.";
      if (buyer.phone.trim() && buyer.phone.replace(/\D/g, "").length < 9) found.phone = "Enter a valid phone number, or leave it empty.";
    }
    if (which === 2) {
      if (total > 0 && !method) found.method = "Choose how to pay.";
      if (total > 0 && method === "mpesa" && !/^(?:\+?254|0)?[17]\d{8}$/.test(mpesaPhone.replace(/[\s-]/g, ""))) found.mpesa = "Enter an M-Pesa number, such as 0712 345 678.";
      if ((event.terms || event.refundPolicy) && !accepted) found.terms = "Please accept the terms to continue.";
    }
    setErrors(found);
    return Object.keys(found).length === 0;
  };

  const go = (to: number) => {
    setError(null);
    setStep(to);
    top.current?.scrollIntoView({ behavior: "smooth" });
  };

  const applyPromo = async () => {
    setPromoError(null);
    try {
      const res = await fetch("/api/events/validate-promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: event.id, promoCode: promoInput.trim(), subtotal, buyerEmail: buyer.email || undefined }),
      });
      const json = await res.json();
      if (!res.ok || !json?.data?.valid) throw new Error(json?.message || "This code is not valid.");
      setAppliedPromo(json.data);
      setPromoInput("");
    } catch (err: any) {
      setPromoError(err.message || "The code could not be checked. Please try again.");
    }
  };

  const submit = async () => {
    if (!check(2) || loading) return;
    setLoading(true);
    setError(null);
    const body = JSON.stringify({
      eventId: event.id,
      buyer: { name: buyer.name.trim(), email: buyer.email.trim(), phone: buyer.phone.trim() || undefined },
      tickets: chosen.map((t) => ({
        ticketId: t.id,
        quantity: quantities[t.id],
        attendees: Array.from({ length: quantities[t.id] }, (_, i) => ({ fullName: names[t.id]?.[i]?.trim() || undefined })),
      })),
      promoCode: appliedPromo?.code || undefined,
      paymentMethod: total > 0 ? method : "free",
      paymentData: method === "mpesa" ? { mpesaPhone: mpesaPhone.trim() } : undefined,
    });
    if (attempt.current?.body !== body) attempt.current = { key: crypto.randomUUID?.() || `evt-${Date.now()}-${Math.random()}`, body };
    try {
      const res = await fetch("/api/events/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": attempt.current.key },
        body,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        attempt.current = null; // refused for good, so the next try is a new order
        throw new Error(json?.message || "Your order could not be placed. Please try again.");
      }
      if (json.data.authorizationUrl) window.location.assign(json.data.authorizationUrl);
      else router.push(`/site/${slug}/events/trackorder?token=${encodeURIComponent(json.data.orderToken)}`);
      // Stays "loading" until the next page opens.
    } catch (err: any) {
      setError(err instanceof TypeError ? "The connection was lost. Try again: you will not be charged twice." : err.message);
      setLoading(false);
      top.current?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const problem = (key: string) => errors[key] && <p id={`${key}-error`} role="alert" className="mt-1 text-sm font-medium text-rose-600 dark:text-rose-400">{errors[key]}</p>;
  const field = (key: "name" | "email" | "phone", label: string, extra: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div>
      <label htmlFor={key} className="block text-sm font-semibold mb-1.5">{label}</label>
      <input
        id={key} value={buyer[key]} onChange={(e) => setBuyer({ ...buyer, [key]: e.target.value })}
        aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${key}-error` : undefined}
        className={`${FIELD} ${errors[key] ? "border-rose-400" : "border-slate-300 dark:border-slate-700"}`} {...extra}
      />
      {problem(key)}
    </div>
  );

  return (
    <main ref={top} className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pt-24 pb-16 px-4 scroll-mt-20">
      <div className="max-w-5xl mx-auto space-y-6">
        <header>
          <Link href={`/site/${slug}/events/products/${event.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 dark:text-slate-400 hover:underline">
            <ArrowLeftIcon className="w-4 h-4" /> Back to the event
          </Link>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight mt-2">{event.title}</h1>
          <div className="flex flex-wrap gap-x-5 gap-y-1 mt-2 text-sm text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-1.5"><CalendarIcon className="w-4 h-4" />{eventPeriod(event.startDateTime, event.endDateTime)}</span>
            {event.location && <span className="flex items-center gap-1.5"><MapPinIcon className="w-4 h-4" />{event.location}</span>}
          </div>
        </header>

        <ol className="flex gap-2 text-sm" aria-label="Steps">
          {STEPS.map((label, i) => (
            <li key={label} aria-current={i === step ? "step" : undefined} className={`flex-1 pt-2 border-t-4 font-semibold ${i <= step ? "border-indigo-600 text-indigo-700 dark:text-indigo-300" : "border-slate-200 dark:border-slate-800 text-slate-400"}`}>
              {i + 1}. {label}
            </li>
          ))}
        </ol>

        {error && (
          <div role="alert" className="flex gap-3 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-sm font-medium">
            <ExclamationTriangleIcon className="w-5 h-5 shrink-0" /> {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className={`lg:col-span-7 ${CARD} p-5 sm:p-7 space-y-6`}>
            {step === 0 && (
              <section className="space-y-4">
                <h2 className="text-lg font-bold">Choose your tickets</h2>
                {tickets.map((t) => {
                  const quantity = quantities[t.id] || 0;
                  return (
                    <div key={t.id} className={`p-4 rounded-xl border ${quantity > 0 ? "border-indigo-500" : "border-slate-200 dark:border-slate-800"}`}>
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="font-semibold">{t.name}</p>
                          <p className="font-bold">{money(t.price, t.currency)}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button type="button" aria-label={`Fewer ${t.name}`} disabled={quantity === 0} onClick={() => setQuantity(t, quantity - 1)} className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40">
                            <MinusIcon className="w-4 h-4" />
                          </button>
                          <span className="w-9 text-center font-bold tabular-nums" aria-live="polite">{quantity}</span>
                          <button type="button" aria-label={`More ${t.name}`} disabled={quantity >= t.max} onClick={() => setQuantity(t, quantity + 1)} className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40">
                            <PlusIcon className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      {t.description && <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t.description}</p>}
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        {[t.left <= 15 && `Only ${t.left} left`, t.min > 1 && `At least ${t.min} per order`, t.max < t.left && `Up to ${t.max} per order`].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  );
                })}
                {problem("tickets")}
              </section>
            )}

            {step === 1 && (
              <section className="space-y-5">
                <h2 className="text-lg font-bold">Your details</h2>
                {field("name", "Full name", { autoComplete: "name" })}
                {field("email", "Email", { type: "email", autoComplete: "email", inputMode: "email" })}
                {field("phone", "Phone (optional)", { type: "tel", autoComplete: "tel" })}
                {chosen.some((t) => quantities[t.id] > 1 || chosen.length > 1) && (
                  <fieldset className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                    <legend className="text-sm font-semibold pt-4">Who is coming?</legend>
                    <p className="text-sm text-slate-500 dark:text-slate-400">Leave a name empty to put the ticket in your own.</p>
                    {chosen.flatMap((t) =>
                      Array.from({ length: quantities[t.id] }, (_, i) => (
                        <input
                          key={`${t.id}-${i}`} aria-label={`Name on ${t.name} ticket ${i + 1}`} placeholder={`${t.name}, ticket ${i + 1}`}
                          value={names[t.id]?.[i] || ""}
                          onChange={(e) => setNames((all) => {
                            const row = [...(all[t.id] || [])];
                            row[i] = e.target.value;
                            return { ...all, [t.id]: row };
                          })}
                          className={`${FIELD} border-slate-300 dark:border-slate-700`}
                        />
                      )),
                    )}
                  </fieldset>
                )}
              </section>
            )}

            {step === 2 && (
              <section className="space-y-5">
                <h2 className="text-lg font-bold">{total > 0 ? "How would you like to pay?" : "Nothing to pay"}</h2>
                {total > 0 ? (
                  <div role="radiogroup" aria-label="Payment method" className="space-y-2">
                    {paymentMethods.map((m) => (
                      <label key={m.id} className={`flex items-center gap-3 p-4 rounded-xl border cursor-pointer font-semibold ${method === m.id ? "border-indigo-500" : "border-slate-200 dark:border-slate-800"}`}>
                        <input type="radio" name="method" value={m.id} checked={method === m.id} onChange={() => setMethod(m.id)} />
                        {m.id === "ghuba" ? "Card or M-Pesa" : m.label}
                      </label>
                    ))}
                    {problem("method")}
                    {method === "mpesa" && (
                      <div className="pt-2">
                        <label htmlFor="mpesa" className="block text-sm font-semibold mb-1.5">M-Pesa number</label>
                        <input id="mpesa" type="tel" value={mpesaPhone} onChange={(e) => setMpesaPhone(e.target.value)} placeholder="0712 345 678" className={`${FIELD} ${errors.mpesa ? "border-rose-400" : "border-slate-300 dark:border-slate-700"}`} />
                        {problem("mpesa")}
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">We will send a request to this phone. Enter your PIN there to pay.</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-slate-600 dark:text-slate-300">Confirm and your tickets are ready.</p>
                )}
                <p className="text-sm text-slate-600 dark:text-slate-300">Tickets go to <strong>{buyer.email}</strong>.</p>
                {(event.terms || event.refundPolicy) && (
                  <div className="text-sm space-y-3">
                    {[["Terms", event.terms], ["Refunds and cancellation", event.refundPolicy]].map(([title, text]) => text && (
                      <details key={title} className="border border-slate-200 dark:border-slate-800 rounded-xl p-3">
                        <summary className="font-semibold cursor-pointer">{title}</summary>
                        <p className="mt-2 whitespace-pre-line text-slate-600 dark:text-slate-300">{text}</p>
                      </details>
                    ))}
                    <label className="flex gap-2 items-start">
                      <input type="checkbox" className="mt-1" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
                      I accept the terms and refund policy of this event.
                    </label>
                    {problem("terms")}
                  </div>
                )}
              </section>
            )}

            <footer className="flex justify-between gap-3 pt-5 border-t border-slate-200 dark:border-slate-800">
              {step > 0 ? (
                <button type="button" disabled={loading} onClick={() => go(step - 1)} className="px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold text-sm disabled:opacity-50">Back</button>
              ) : <span />}
              {step < 2 ? (
                <button type="button" onClick={() => check(step) && go(step + 1)} className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm">Continue</button>
              ) : (
                <button type="button" disabled={loading} onClick={submit} className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm disabled:opacity-60">
                  {loading ? "One moment..." : total > 0 ? `Pay ${money(total, currency)}` : "Confirm registration"}
                </button>
              )}
            </footer>
          </div>

          <aside className={`lg:col-span-5 lg:sticky lg:top-28 ${CARD} p-5 sm:p-6 space-y-4 text-sm`}>
            <h2 className="text-base font-bold">Your order</h2>
            {chosen.length === 0 && <p className="text-slate-500 dark:text-slate-400">No tickets chosen yet.</p>}
            {chosen.map((t) => (
              <div key={t.id} className="flex justify-between gap-3">
                <span>{quantities[t.id]} x {t.name}</span>
                <span className="font-semibold">{money(t.price * quantities[t.id], t.currency)}</span>
              </div>
            ))}
            {subtotal > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                {appliedPromo ? (
                  <div className="flex justify-between gap-3 text-emerald-700 dark:text-emerald-400 font-semibold">
                    <span>{appliedPromo.code} <button type="button" onClick={() => setAppliedPromo(null)} className="ml-2 font-normal underline">Remove</button></span>
                    <span>- {money(discount, currency)}</span>
                  </div>
                ) : (
                  <form onSubmit={(e) => { e.preventDefault(); if (promoInput.trim()) applyPromo(); }} className="flex gap-2">
                    <input aria-label="Promo code" value={promoInput} onChange={(e) => { setPromoInput(e.target.value); setPromoError(null); }} placeholder="Promo code" className={`${FIELD} py-2 border-slate-300 dark:border-slate-700`} />
                    <button type="submit" disabled={!promoInput.trim()} className="px-4 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold disabled:opacity-40">Apply</button>
                  </form>
                )}
                {promoError && <p role="alert" className="mt-2 text-rose-600 dark:text-rose-400">{promoError}</p>}
              </div>
            )}
            {chosen.length > 0 && (
              <div className="flex justify-between items-baseline pt-4 border-t border-slate-200 dark:border-slate-800">
                <span className="font-bold">Total</span>
                <span className="text-xl font-extrabold">{money(total, currency)}</span>
              </div>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}
