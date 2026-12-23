"use client";

import React, { useState } from "react";
import { useStoreContext } from "@/contexts/StoreContext";

/** Newsletter sign-up. Says "subscribed" only after the server has stored it. */
export default function NewsletterForm({
  source,
  storeSlug,
  buttonColor,
  note = "New articles by email.",
}: {
  source: string;
  storeSlug?: string;
  buttonColor?: string;
  note?: string;
}) {
  const { storeFormData } = useStoreContext();
  const slug = storeSlug || storeFormData?.slug || "";
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    try {
      if (!slug) throw new Error("The page is still loading. Please try again.");
      const res = await fetch(`/api/site/${encodeURIComponent(slug)}/newsletter/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), consentSource: source }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || data.message || "We could not subscribe you.");
      setState("done");
      setMessage(`${email.trim()} is subscribed.`);
      setEmail("");
    } catch (err: any) {
      setState("error");
      setMessage(err?.message || "We could not subscribe you.");
    }
  };

  return (
    <div className="w-full">
      <form onSubmit={submit} className="flex flex-col sm:flex-row gap-2">
        <input
          type="email"
          required
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          aria-label="Email address"
          className="flex-1 min-w-0 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500"
        />
        <button
          type="submit"
          disabled={state === "sending"}
          style={buttonColor ? { backgroundColor: buttonColor } : undefined}
          className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-bold text-sm hover:brightness-110 disabled:opacity-60"
        >
          {state === "sending" ? "Subscribing..." : "Subscribe"}
        </button>
      </form>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{note} Unsubscribe at any time.</p>
      <p role="status" className={`mt-1 text-xs ${state === "error" ? "text-rose-700 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"}`}>
        {state === "done" || state === "error" ? message : ""}
      </p>
    </div>
  );
}
