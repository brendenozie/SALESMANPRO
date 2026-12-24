"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { CheckIcon } from "@heroicons/react/24/solid";
import { goToSignIn } from "@/components/site/healthcare/signIn";
import { formatDate, formatPrice, useMediaHref, usePrimaryColor } from "@/components/site/layouts/MediaLayout/shared";
import { waitForPayment } from "../waitForPayment";

interface Plan {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  durationDays: number;
  features: string[];
}
interface PlansResponse {
  plans: Plan[];
  currency: string;
  activeSubscription: { active: boolean; planName?: string; expiresAt?: string };
  paymentStatus: string | null;
  lastPaymentId: string | null;
}

export default function MembershipsPage() {
  const { slug } = useParams() as { slug: string };
  const wanted = useSearchParams()?.get("plan");
  const { status: signIn } = useSession();
  const href = useMediaHref(slug);
  const primary = usePrimaryColor();

  const [data, setData] = useState<PlansResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<Plan | null>(null);
  const [phone, setPhone] = useState("");
  const [state, setState] = useState({ busy: false, message: "", error: "" });
  const mounted = useRef(true);
  const form = useRef<HTMLFormElement>(null);

  const load = useCallback(async (): Promise<PlansResponse> => {
    const res = await fetch(`/api/site/${encodeURIComponent(slug)}/media/subscriptions`);
    if (!res.ok) throw new Error("Could not load the plans.");
    const json = await res.json();
    if (mounted.current) {
      setData(json);
      setFailed(false);
    }
    return json;
  }, [slug]);

  useEffect(() => {
    mounted.current = true;
    if (signIn !== "loading") {
      load()
        .then((d) => wanted && setChosen((c) => c || d.plans.find((p) => p.id === wanted) || null))
        .catch(() => setFailed(true));
    }
    return () => {
      mounted.current = false;
    };
  }, [load, signIn, wanted]);

  const choose = (plan: Plan) => {
    if (signIn !== "authenticated") return goToSignIn("signin", `${window.location.pathname}?plan=${plan.id}`);
    setState({ busy: false, message: "", error: "" });
    setChosen(plan);
    setTimeout(() => form.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  };

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chosen) return;
    if (signIn !== "authenticated") return choose(chosen);
    setState({ busy: true, message: "", error: "" });
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/media/subscriptions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: chosen.id, phoneNumber: phone.trim() || undefined, paymentMethod: "MPESA" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || json.message || "The payment could not be started.");
      if (!json.active) {
        setState({ busy: true, message: "Check your phone and enter your M-Pesa PIN.", error: "" });
        // Someone renewing is a member already, so follow this payment and not the membership.
        const outcome = await waitForPayment(async () => {
          const now = await load();
          if (now.lastPaymentId !== json.subscriptionId) return "WAITING";
          return now.paymentStatus === "COMPLETED" ? "PAID" : now.paymentStatus === "FAILED" ? "FAILED" : "WAITING";
        }, () => mounted.current);
        if (outcome === "FAILED") throw new Error("The payment was cancelled or did not go through. You have not been charged.");
        if (outcome === "WAITING") {
          setState({ busy: false, message: "We have not heard from M-Pesa yet. If you have paid, your membership starts as soon as they confirm. There is no need to pay again.", error: "" });
          return;
        }
      }
      await load();
      setChosen(null);
      setState({ busy: false, message: "Your membership is active. Enjoy.", error: "" });
    } catch (err: any) {
      if (mounted.current) setState({ busy: false, message: "", error: err.message || "The payment could not be started." });
    }
  };

  const member = data?.activeSubscription;
  const currency = data?.currency || "KES";
  return (
    <main className="min-h-screen bg-white pb-16 pt-28 text-slate-900 dark:bg-slate-950 dark:text-white">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold tracking-tight">Memberships</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">One membership opens everything we charge for, for as long as it lasts. It does not renew by itself.</p>

        {member?.active && (
          <div className="mt-6 flex flex-col gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-5 dark:border-emerald-800 dark:bg-emerald-950/40 sm:flex-row sm:items-center sm:justify-between">
            <p>
              <strong>{member.planName}</strong> is active{member.expiresAt ? ` until ${formatDate(member.expiresAt)}` : ""}. Renewing early adds to the time you have left.
            </p>
            <a href={href("/media/products")} className="shrink-0 font-semibold underline">Browse</a>
          </div>
        )}
        {state.message && !chosen && <p role="status" className="mt-6 rounded-lg bg-slate-100 px-4 py-3 dark:bg-slate-900">{state.message}</p>}

        {failed ? (
          <p role="alert" className="mt-8">
            We could not load the plans.{" "}
            <button type="button" className="font-semibold underline" onClick={() => load().catch(() => setFailed(true))}>Try again</button>
          </p>
        ) : !data ? (
          <p role="status" className="mt-8 text-slate-500 dark:text-slate-400">Loading plans...</p>
        ) : data.plans.length === 0 ? (
          <p className="mt-8 rounded-xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
            There are no memberships at the moment. <a href={href("/media/products")} className="font-semibold underline">Browse everything</a>
          </p>
        ) : (
          <ul className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {data.plans.map((plan) => (
              <li key={plan.id} className={`flex flex-col rounded-xl border p-6 ${chosen?.id === plan.id ? "border-indigo-500 ring-1 ring-indigo-500" : "border-slate-200 dark:border-slate-800"} bg-white dark:bg-slate-900`}>
                <h2 className="text-lg font-semibold">{plan.name}</h2>
                {plan.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{plan.description}</p>}
                <p className="mt-4 text-3xl font-bold">
                  {plan.price > 0 ? formatPrice(currency, plan.price) : "Free"}
                  <span className="text-sm font-normal text-slate-500 dark:text-slate-400"> for {plan.durationDays} days</span>
                </p>
                <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-700 dark:text-slate-300">
                  {(plan.features || []).map((f) => (
                    <li key={f} className="flex gap-2"><CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />{f}</li>
                  ))}
                </ul>
                <button type="button" onClick={() => choose(plan)} disabled={state.busy} className="mt-6 rounded-lg px-4 py-2.5 font-semibold text-white hover:brightness-110 disabled:opacity-60" style={{ backgroundColor: primary }}>
                  {member?.active && plan.price > 0 ? "Renew" : "Join"}
                </button>
              </li>
            ))}
          </ul>
        )}

        {chosen && (
          <form ref={form} onSubmit={join} className="mt-10 max-w-md space-y-4 rounded-xl border border-slate-200 p-6 dark:border-slate-800">
            <h2 className="text-lg font-semibold">
              {chosen.name}: {chosen.price > 0 ? formatPrice(currency, chosen.price) : "free"} for {chosen.durationDays} days
            </h2>
            {chosen.price > 0 && (
              <label className="block text-sm font-medium">
                M-Pesa phone number
                <input type="tel" required autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0712 345 678" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </label>
            )}
            {state.message && <p role="status" className="text-sm">{state.message}</p>}
            {state.error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-400">{state.error}</p>}
            <div className="flex gap-3">
              <button type="submit" disabled={state.busy} className="rounded-lg px-5 py-2.5 font-semibold text-white disabled:opacity-60" style={{ backgroundColor: primary }}>
                {state.busy ? "Waiting for M-Pesa..." : signIn !== "authenticated" ? "Sign in to join" : chosen.price > 0 ? "Pay with M-Pesa" : "Start membership"}
              </button>
              {!state.busy && <button type="button" onClick={() => setChosen(null)} className="px-3 font-medium text-slate-600 dark:text-slate-400">Cancel</button>}
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
