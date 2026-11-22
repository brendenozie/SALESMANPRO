"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

const COPY: Record<string, { title: string; body: string }> = {
  forbidden: {
    title: "You don't have access to this area",
    body: "Your account is signed in, but it is not authorized for this SalesmanPro resource.",
  },
  super_admin_required: {
    title: "Super Admin authorization required",
    body: "This platform control center is strictly restricted to authorized Super Administrators.",
  },
  route_disabled: {
    title: "This page is currently unavailable",
    body: "Access to this route has been temporarily disabled by platform administration.",
  },
  development_access_denied: {
    title: "Feature in controlled testing",
    body: "This capability is currently in controlled development or testing and is not enabled for your store.",
  },
  feature_unavailable: {
    title: "Feature unavailable",
    body: "This feature is currently not enabled for your workspace or subscription tier.",
  },
  tenant_not_eligible: {
    title: "Store not eligible",
    body: "Your store is not currently authorized to access this restricted capability.",
  },
  dependency_unavailable: {
    title: "Required service dependency unavailable",
    body: "A prerequisite platform module required by this page is currently unavailable.",
  },
  subscription_required: {
    title: "Subscription upgrade required",
    body: "Your current subscription plan does not include access to this capability.",
  },
  access_expired: {
    title: "Testing access expired",
    body: "Temporary testing access for this feature has expired. Contact an administrator to extend access.",
  },
  policy_unavailable: {
    title: "Access verification temporarily unavailable",
    body: "We could not verify access policies right now. Please try again in a few moments.",
  },
  invalid_callback: {
    title: "Invalid return address",
    body: "The sign-in destination was not recognized. Start again from the site you were using.",
  },
  invalid_redirect: {
    title: "Sign-in could not be completed",
    body: "The authentication redirect was rejected. Please try again from the original site.",
  },
  unverified: {
    title: "Email not verified",
    body: "Confirm your email address before accessing this area.",
  },
};

function UnauthorizedInner() {
  const params = useSearchParams();
  const reason = params.get("reason") || "forbidden";
  const copy = COPY[reason] || COPY.forbidden;

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4">
      <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-lg p-8 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{copy.title}</h1>
        <p className="text-slate-600 dark:text-slate-400">{copy.body}</p>
        <a
          href="/"
          className="inline-flex justify-center w-full py-3 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold"
        >
          Go back
        </a>
      </div>
    </div>
  );
}

export default function UnauthorizedPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <UnauthorizedInner />
    </Suspense>
  );
}
