"use client";

import React from "react";
import Link from "next/link";
import { ClinicPage, useClinic, useClinicUrl } from "@/components/site/healthcare/clinic";
import { goToSignIn } from "@/components/site/healthcare/signIn";

/** One account works across the platform, so signing in happens there and comes back here. */
export default function Page() {
  const { store, primary } = useClinic();
  const url = useClinicUrl();
  return (
    <ClinicPage title="Sign in" intro={`See, move or cancel your appointments with ${store.name || "the clinic"}, and view your prescriptions, results and bills.`}>
      <button type="button" onClick={() => goToSignIn("signin", url("/healthcare/profile"))} className="rounded-xl px-6 py-3 font-bold text-white" style={{ backgroundColor: primary }}>
        Continue to sign in
      </button>
      <p className="mt-6">
        <Link className="font-semibold underline" href={url("/healthcare/signup")}>New here? Create an account</Link>
      </p>
      <p className="mt-3 text-slate-600 dark:text-slate-300">
        You do not need an account to <Link className="font-semibold underline" href={url("/healthcare/booking")}>book an appointment</Link>.
      </p>
    </ClinicPage>
  );
}
