"use client";

import React, { useState } from "react";
import { useSession } from "next-auth/react";
import { firstMethod, PayFields, type Method } from "@/components/site/fitness/Pay";
import { ERROR, formatMoney, goToSignIn, MUTED, PRIMARY, send, useGym } from "@/components/site/fitness/ui";

/** Buys one programme through the platform's course checkout, which prices it on the server and opens it once paid. */
export default function CourseCheckoutView({ slug, companyId, course, onOpened }: { slug: string; companyId: string; course: { id: string; price: number; currency: string }; onOpened: () => void }) {
  const { status } = useSession();
  const { gym } = useGym(slug);
  const [chosen, setChosen] = useState<Method | null>(null);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const free = course.price <= 0;
  const method = chosen || firstMethod(gym?.methods);
  if (status !== "authenticated") return <div className="space-y-3"><p>Sign in first, so the programme is kept in your account.</p><button type="button" onClick={() => goToSignIn()} className={`${PRIMARY} w-full`}>Sign in</button></div>;
  if (sent) return <div role="status" className="space-y-3"><p className="font-bold">{sent}</p><button type="button" onClick={onOpened} className={`${PRIMARY} w-full`}>I have paid, open it</button></div>;
  if (!gym) return <p role="status">One moment…</p>;
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setError("");
      try {
        const r = await send("/api/lms/checkout", { courseId: course.id, companyId, paymentOption: free ? "benefit_grant" : method === "PAYSTACK" ? "paystack" : "mpesa", phone: phone || undefined, callbackOrigin: window.location.origin });
        if (r.data?.authorizationUrl) window.location.href = r.data.authorizationUrl;
        else if (r.data?.completed) onOpened();
        else setSent("Check your phone and enter your M-Pesa PIN. The lessons open once the payment is confirmed.");
      } catch (err: any) {
        if (err.status === 401) return goToSignIn();
        setError(err.message);
      } finally { setBusy(false); }
    }}>
      {!free && <PayFields methods={gym.methods} method={method} setMethod={setChosen} phone={phone} setPhone={setPhone} />}
      {error && <p role="alert" className={ERROR}>{error}</p>}
      <button type="submit" disabled={busy || (!free && !method)} className={`${PRIMARY} w-full`}>{busy ? "One moment…" : free ? "Open it" : `Pay ${formatMoney(course.currency, course.price)}`}</button>
      {!free && <p className={`text-sm ${MUTED}`}>You pay the price shown. Nothing is added.</p>}
    </form>
  );
}
