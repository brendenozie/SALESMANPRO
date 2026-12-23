"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import CartLines from "@/components/site/restaurant/CartLines";
import { lineOptions, money, useRestaurantInfo, type MealMode } from "@/components/site/restaurant/useRestaurant";
import { useStateContext } from "@/contexts/ContextProvider";
import { useStoreContext } from "@/contexts/StoreContext";

const MapPicker = dynamic(() => import("@/components/shippingAddress"), { ssr: false });

const MODES: Record<MealMode, { title: string; hint: string }> = {
  DELIVERY: { title: "Delivery", hint: "Brought to you" },
  TAKEAWAY: { title: "Takeaway", hint: "Collect it yourself" },
  DINE_IN: { title: "Dine in", hint: "Served at your table" },
};
const ONLINE: Record<string, { option: string; label: string }> = {
  mpesa: { option: "mpesa", label: "M-Pesa" },
  card: { option: "card", label: "Card" },
  paypal: { option: "paypal", label: "PayPal" },
};
const input = "w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-base outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/30 dark:border-zinc-700 dark:bg-zinc-950";
const card = "rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900";

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      {children}
      {error && <p role="alert" className="mt-1 text-sm text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  );
}

export default function RestaurantCheckoutPage() {
  const { data: session } = useSession();
  const { storeFormData } = useStoreContext() as any;
  const { cart, clearCart } = useStateContext() as any;
  const info = useRestaurantInfo();
  const tableFromLink = useSearchParams()?.get("table") || "";
  const companyId = info?.companyId || storeFormData?.id;
  const currency = info?.currency || "KES";

  const [form, setForm] = useState({
    name: "", email: "", phone: "", mode: (tableFromLink ? "DINE_IN" : "DELIVERY") as MealMode, table: tableFromLink, pickupTime: "",
    address: "", lat: 0, lng: 0, zone: "", directions: "", notes: "", speed: "Standard", promo: "", pay: "", mpesaPhone: "",
  });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const [showMap, setShowMap] = useState(false);
  const [online, setOnline] = useState<string[]>([]);
  const [quote, setQuote] = useState<any>(null);
  const [quoteError, setQuoteError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");
  const [placed, setPlaced] = useState<{ trackingNumber: string; note: string; paid: boolean } | null>(null);
  const [ready, setReady] = useState(false);
  // One key per attempt at this order, so a double tap or a retry can never place it twice.
  const orderKey = useRef("");
  const inFlight = useRef(false);

  useEffect(() => {
    setReady(true);
    try {
      setForm((f) => ({ ...f, table: f.table || sessionStorage.getItem("restaurant_table") || "", mode: f.table || sessionStorage.getItem("restaurant_table") ? "DINE_IN" : f.mode }));
    } catch {}
  }, []);
  useEffect(() => {
    const u = session?.user as any;
    if (u) setForm((f) => ({ ...f, name: f.name || u.name || "", email: f.email || u.email || "", phone: f.phone || u.phone || "" }));
  }, [session?.user]);
  useEffect(() => {
    if (!companyId) return;
    fetch(`/api/shop/payment-methods?storeId=${companyId}`)
      .then((r) => r.json())
      .then((j) => setOnline((j?.availableMethods || []).map((m: any) => m.id).filter((id: string) => ONLINE[id])))
      .catch(() => null);
  }, [companyId]);
  useEffect(() => {
    if (info && !info.modes.includes(form.mode) && info.modes[0]) set({ mode: info.modes[0] });
  }, [info, form.mode]);

  const payChoices = useMemo(() => {
    const later = form.mode === "DELIVERY" ? { option: "cod", label: "Cash to the rider" } : { option: "pickupatshop", label: "Pay at the restaurant" };
    return [...online.map((id) => ONLINE[id]), ...(info?.payLater === false ? [] : [later])];
  }, [online, form.mode, info?.payLater]);
  useEffect(() => {
    if (payChoices.length && !payChoices.some((p) => p.option === form.pay)) set({ pay: payChoices[0].option });
  }, [payChoices, form.pay]);

  const items = useMemo(() => cart.map((i: any) => ({ marketplaceListingId: i.id, quantity: i.quantity, selectedOptions: lineOptions(i) })), [cart]);
  const shippingMethod = form.mode === "DELIVERY" ? form.speed : "pickup";
  const request = JSON.stringify({ companyId, items, promoCode: form.promo.trim() || undefined, shippingMethod, serviceMode: form.mode, deliveryZone: form.zone || undefined });

  // The server's own total, so the customer sees exactly what will be charged.
  useEffect(() => {
    if (!companyId || items.length === 0) return;
    let live = true;
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/shop/pricing", { method: "POST", headers: { "Content-Type": "application/json" }, body: request });
        const json = await res.json();
        if (!live) return;
        if (!res.ok || !json?.success) throw new Error(typeof json?.error === "string" ? json.error : json?.error?.message || json?.message || "We could not work out the total.");
        setQuote(json.data);
        setQuoteError("");
      } catch (e: any) {
        if (live) { setQuote(null); setQuoteError(e.message); }
      }
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [request, companyId, items.length]);
  // A changed order is a new order.
  useEffect(() => { orderKey.current = ""; }, [request, form.pay, form.address, form.table, form.phone]);

  const belowMinimum = form.mode === "DELIVERY" && info && quote && quote.subtotal - quote.totalDiscount < info.minDeliveryOrder;

  const validate = () => {
    const e: Record<string, string> = {};
    if (form.name.trim().length < 2) e.name = "Enter your name.";
    if (form.phone.replace(/\D/g, "").length < 9) e.phone = "Enter a phone number we can reach you on.";
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) e.email = "Check this email address.";
    if (form.pay === "card" && !form.email) e.email = "Card payments need an email address for the receipt.";
    if (form.mode === "DELIVERY" && form.address.trim().length < 5) e.address = "Enter where we should bring it.";
    if (form.mode === "DELIVERY" && info?.deliveryZones.length && !form.zone) e.zone = "Choose your area.";
    if (form.mode === "DINE_IN" && !form.table.trim()) e.table = "Enter the number on your table.";
    if (form.pay === "mpesa" && (form.mpesaPhone || form.phone).replace(/\D/g, "").length < 9) e.mpesaPhone = "Enter your M-Pesa number.";
    if (!form.pay) e.pay = "Choose how to pay.";
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) document.getElementById(`f-${first}`)?.focus();
    return !first;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (inFlight.current || !validate()) return;
    inFlight.current = true;
    setSending(true);
    setProblem("");
    orderKey.current ||= crypto.randomUUID();
    try {
      const res = await fetch("/api/shop/orders", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...JSON.parse(request),
          idempotencyKey: orderKey.current,
          consumerId: (session?.user as any)?.id,
          name: form.name.trim(), email: form.email.trim() || undefined, phone: form.phone.trim(),
          tableNumber: form.mode === "DINE_IN" ? form.table.trim() : undefined,
          deliveryTimeSlot: form.mode === "TAKEAWAY" ? form.pickupTime || undefined : undefined,
          shippingAddress: form.mode === "DELIVERY" ? { display_name: [form.address.trim(), form.zone].filter(Boolean).join(", "), lat: form.lat || undefined, lng: form.lng || undefined } : undefined,
          deliveryInstructions: form.mode === "DELIVERY" ? form.directions.trim() || undefined : undefined,
          notes: form.notes.trim() || undefined,
          paymentOption: form.pay,
          mpesaPhone: form.pay === "mpesa" ? form.mpesaPhone || form.phone : undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(typeof json.error === "string" ? json.error : json.message || "We could not place your order. Please try again.");
      const { trackingNumber, authorizationUrl, approveLink } = json.data;
      const payUrl = authorizationUrl || approveLink;
      if (payUrl) { window.location.href = payUrl; return; }
      let paid = false;
      let note = form.mode === "DELIVERY" ? "Please have cash ready for the rider." : form.mode === "TAKEAWAY" ? "Pay when you collect it." : "Pay at the restaurant when you are done.";
      if (form.pay === "mpesa") {
        setProblem("");
        setPlaced({ trackingNumber, paid: false, note: "Check your phone and enter your M-Pesa PIN. Waiting for confirmation..." });
        for (let i = 0; i < 20 && !paid; i++) {
          await new Promise((r) => setTimeout(r, 3000));
          const s = await fetch(`/api/shop/orders/status?trackingNumber=${encodeURIComponent(trackingNumber)}`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
          if (s?.isPaid) paid = true;
          else if (s?.isFailed || s?.isCancelled) { setPlaced(null); throw new Error("The M-Pesa payment did not go through. You can try again."); }
        }
        note = paid ? "Payment received. The kitchen has your order." : "We have not seen your payment yet. Your order goes to the kitchen as soon as it arrives.";
      }
      clearCart(false);
      setPlaced({ trackingNumber, note, paid });
      window.scrollTo({ top: 0 });
    } catch (e: any) {
      // The key is kept: trying again continues this order instead of placing a second one.
      setProblem(e.message);
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  if (placed) {
    return (
      <main className="min-h-screen bg-zinc-50 px-4 pb-20 pt-32 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        <div className={`${card} mx-auto max-w-lg text-center`} role="status">
          <h1 className="text-2xl font-bold">{form.pay === "mpesa" && !placed.paid ? "Almost there" : "Order received"}</h1>
          <p className="mt-2 text-zinc-600 dark:text-zinc-300">{placed.note}</p>
          <p className="mt-5 text-sm text-zinc-500 dark:text-zinc-400">Your order number</p>
          <p className="font-mono text-lg font-semibold">{placed.trackingNumber}</p>
          <Link href={`/restaurent/trackorder?trackingNumber=${encodeURIComponent(placed.trackingNumber)}`} className="mt-6 block rounded-xl bg-orange-600 px-6 py-3 font-semibold text-white hover:bg-orange-700">Follow your order</Link>
          <Link href="/restaurent/products" className="mt-3 block rounded-xl border border-zinc-300 px-6 py-3 font-semibold dark:border-zinc-700">Back to the menu</Link>
        </div>
      </main>
    );
  }
  if (ready && cart.length === 0) {
    return (
      <main className="min-h-screen bg-zinc-50 px-4 pt-32 text-center text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
        <h1 className="text-2xl font-bold">Your order is empty</h1>
        <Link href="/restaurent/products" className="mt-5 inline-block rounded-xl bg-orange-600 px-6 py-3 font-semibold text-white">See the menu</Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-50 px-4 pb-24 pt-32 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <form onSubmit={submit} noValidate className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <h1 className="text-3xl font-bold">Checkout</h1>
          {info && !info.open && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">{info.reason}</p>}

          <section className={card}>
            <h2 className="mb-4 font-semibold">How would you like it?</h2>
            <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="How would you like it?">
              {(info?.modes || (["DELIVERY", "TAKEAWAY", "DINE_IN"] as MealMode[])).map((m) => (
                <button key={m} type="button" role="radio" aria-checked={form.mode === m} onClick={() => set({ mode: m })} className={`rounded-xl border p-3 text-left ${form.mode === m ? "border-orange-600 bg-orange-50 dark:bg-orange-950/40" : "border-zinc-300 dark:border-zinc-700"}`}>
                  <span className="block font-semibold">{MODES[m].title}</span>
                  <span className="text-sm text-zinc-500 dark:text-zinc-400">{MODES[m].hint}</span>
                </button>
              ))}
            </div>
            <div className="mt-5 space-y-4">
              {form.mode === "DELIVERY" && (
                <>
                  {!!info?.deliveryZones.length && (
                    <Field id="f-zone" label="Your area" error={errors.zone}>
                      <select id="f-zone" className={input} value={form.zone} onChange={(e) => set({ zone: e.target.value })}>
                        <option value="">Choose your area</option>
                        {info.deliveryZones.map((z) => <option key={z.name} value={z.name}>{z.name} ({z.fee ? money(z.fee, currency) : "free delivery"})</option>)}
                      </select>
                    </Field>
                  )}
                  <Field id="f-address" label="Delivery address" error={errors.address}>
                    <input id="f-address" className={input} value={form.address} autoComplete="street-address" placeholder="Building, street, estate" onChange={(e) => set({ address: e.target.value })} />
                  </Field>
                  <button type="button" className="text-sm font-medium text-orange-700 underline dark:text-orange-400" onClick={() => setShowMap((v) => !v)}>{showMap ? "Hide the map" : "Find it on a map"}</button>
                  {showMap && <MapPicker onAddressSelect={(address: string, c: any) => set({ address, lat: c.lat, lng: c.lng })} />}
                  <Field id="f-directions" label="Directions for the rider (optional)">
                    <input id="f-directions" className={input} value={form.directions} maxLength={500} placeholder="Gate code, floor, landmark" onChange={(e) => set({ directions: e.target.value })} />
                  </Field>
                  {info?.expressDelivery && (
                    <Field id="f-speed" label="Delivery speed">
                      <select id="f-speed" className={input} value={form.speed} onChange={(e) => set({ speed: e.target.value })}><option value="Standard">Standard</option><option value="Express">Express</option></select>
                    </Field>
                  )}
                </>
              )}
              {form.mode === "TAKEAWAY" && (
                <>
                  {(info?.address || info?.pickupInstructions) && <p className="text-sm text-zinc-600 dark:text-zinc-300">Collect from {info.address || "the restaurant"}. {info.pickupInstructions}</p>}
                  <Field id="f-pickup" label="When will you collect it? (optional)">
                    <input id="f-pickup" type="time" className={input} value={form.pickupTime} onChange={(e) => set({ pickupTime: e.target.value })} />
                  </Field>
                </>
              )}
              {form.mode === "DINE_IN" && (
                <Field id="f-table" label="Table number" error={errors.table}>
                  <input id="f-table" className={input} value={form.table} placeholder="The number on your table" onChange={(e) => set({ table: e.target.value })} />
                </Field>
              )}
              <Field id="f-notes" label="Note for the kitchen (optional)">
                <textarea id="f-notes" rows={2} maxLength={1000} className={input} value={form.notes} placeholder="Allergies, no onions, extra spicy" onChange={(e) => set({ notes: e.target.value })} />
              </Field>
            </div>
          </section>

          <section className={card}>
            <h2 className="mb-4 font-semibold">Your details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="f-name" label="Name" error={errors.name}><input id="f-name" className={input} autoComplete="name" value={form.name} onChange={(e) => set({ name: e.target.value })} /></Field>
              <Field id="f-phone" label="Phone" error={errors.phone}><input id="f-phone" type="tel" className={input} autoComplete="tel" placeholder="0712 345 678" value={form.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
              <div className="sm:col-span-2"><Field id="f-email" label="Email (optional, for updates)" error={errors.email}><input id="f-email" type="email" className={input} autoComplete="email" value={form.email} onChange={(e) => set({ email: e.target.value })} /></Field></div>
            </div>
          </section>

          <section className={card}>
            <h2 className="mb-4 font-semibold">Payment</h2>
            <div className="space-y-2" id="f-pay" tabIndex={-1}>
              {payChoices.map((p) => (
                <label key={p.option} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${form.pay === p.option ? "border-orange-600 bg-orange-50 dark:bg-orange-950/40" : "border-zinc-300 dark:border-zinc-700"}`}>
                  <input type="radio" name="pay" className="accent-orange-600" checked={form.pay === p.option} onChange={() => set({ pay: p.option })} />
                  <span className="font-medium">{p.label}</span>
                </label>
              ))}
              {payChoices.length === 0 && <p className="text-sm text-zinc-500">This restaurant has not set up online payment yet. Please contact them.</p>}
              {errors.pay && <p role="alert" className="text-sm text-rose-600">{errors.pay}</p>}
            </div>
            {form.pay === "mpesa" && (
              <div className="mt-4"><Field id="f-mpesaPhone" label="M-Pesa number" error={errors.mpesaPhone}><input id="f-mpesaPhone" type="tel" className={input} value={form.mpesaPhone} placeholder={form.phone || "0712 345 678"} onChange={(e) => set({ mpesaPhone: e.target.value })} /></Field></div>
            )}
            {form.pay === "card" && <p className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">You enter your card details on the payment provider&apos;s secure page.</p>}
          </section>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className={card}>
            <h2 className="font-semibold">Your order</h2>
            <CartLines currency={currency} />
            <Field id="f-promo" label="Promo code (optional)"><input id="f-promo" className={input} value={form.promo} onChange={(e) => set({ promo: e.target.value })} /></Field>
            <dl className="mt-4 space-y-1.5 border-t border-zinc-200 pt-4 text-sm dark:border-zinc-800">
              <div className="flex justify-between"><dt>Food</dt><dd className="tabular-nums">{quote ? money(quote.subtotal, currency) : "..."}</dd></div>
              {quote?.totalDiscount > 0 && <div className="flex justify-between text-emerald-700 dark:text-emerald-400"><dt>Discount</dt><dd className="tabular-nums">-{money(quote.totalDiscount, currency)}</dd></div>}
              {form.promo.trim() && quote && !(quote.promoDiscount > 0) && <p className="text-rose-600 dark:text-rose-400">That code does not apply to this order.</p>}
              {quote?.tax > 0 && <div className="flex justify-between"><dt>Tax</dt><dd className="tabular-nums">{money(quote.tax, currency)}</dd></div>}
              {form.mode === "DELIVERY" && quote && <div className="flex justify-between"><dt>Delivery</dt><dd className="tabular-nums">{info?.deliveryZones.length && !form.zone ? "Choose your area" : quote.shipping > 0 ? money(quote.shipping, currency) : "Free"}</dd></div>}
              <div className="flex justify-between pt-2 text-lg font-bold"><dt>Total</dt><dd className="tabular-nums">{quote ? money(quote.total, currency) : "..."}</dd></div>
            </dl>
            {info?.prepMinutes && <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">Usually ready in about {info.prepMinutes} minutes.</p>}
            {belowMinimum && <p role="status" className="mt-3 text-sm text-amber-700 dark:text-amber-300">The smallest delivery order is {money(info!.minDeliveryOrder, currency)}.</p>}
            {(problem || quoteError) && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">{problem || quoteError}</p>}
            <button type="submit" disabled={sending || !quote || info?.open === false || Boolean(belowMinimum)} className="mt-4 w-full rounded-xl bg-orange-600 px-6 py-3.5 font-semibold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50">
              {sending ? "Placing your order..." : quote ? `Place order (${money(quote.total, currency)})` : "Place order"}
            </button>
          </div>
        </aside>
      </form>
    </main>
  );
}
