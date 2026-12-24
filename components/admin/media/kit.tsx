"use client";

import React, { useEffect, useRef } from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";

/** What the media admin screens share. */

export const field =
  "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white";
export const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60";
export const plainButton =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";
export const dangerButton =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60";
export const panel = "rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900";

/** Calls an admin API and returns its data, or throws what the server said went wrong. */
export async function adminRequest<T = any>(companyId: string, path: string, method = "GET", body?: unknown): Promise<T> {
  const url = `/api/admin/${path}${path.includes("?") ? "&" : "?"}companyId=${encodeURIComponent(companyId)}`;
  const res = await fetch(url, {
    method,
    credentials: "include",
    cache: "no-store",
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  }).catch(() => null);
  if (!res) throw new Error("You seem to be offline. Check your connection and try again.");
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.success === false) {
    if (res.status === 401) throw new Error("Your session has ended. Sign in again.");
    throw new Error(typeof json?.message === "string" && json.message ? json.message : typeof json?.error === "string" ? json.error : "Something went wrong. Please try again.");
  }
  return json?.data as T;
}

export function Screen({ title, intro, actions, children }: { title: string; intro: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:p-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold">{title}</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{intro}</p>
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
        {children}
      </div>
    </div>
  );
}

export function State({ loading, error, empty, onRetry, children }: { loading: boolean; error: string; empty?: React.ReactNode; onRetry: () => void; children: React.ReactNode }) {
  if (error) {
    return (
      <div role="alert" className={`${panel} p-8 text-center`}>
        <p>{error}</p>
        <button type="button" onClick={onRetry} className={`${plainButton} mt-4`}>Try again</button>
      </div>
    );
  }
  if (loading) return <div role="status" className={`${panel} animate-pulse p-8 text-center text-slate-500`}>Loading...</div>;
  if (empty) return <div className={`${panel} p-10 text-center text-slate-600 dark:text-slate-400`}>{empty}</div>;
  return <>{children}</>;
}

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus();
    };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className={`${panel} max-h-[92vh] w-full overflow-y-auto p-6 shadow-xl focus:outline-none ${wide ? "max-w-3xl" : "max-w-lg"}`}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDelete({ what, detail, busy, onCancel, onConfirm }: { what: string; detail: string; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <Dialog title={`Delete ${what}?`} onClose={onCancel}>
      <p className="text-sm text-slate-600 dark:text-slate-400">{detail} This cannot be undone.</p>
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={plainButton}>Keep it</button>
        <button type="button" onClick={onConfirm} disabled={busy} className={dangerButton}>{busy ? "Deleting..." : "Delete"}</button>
      </div>
    </Dialog>
  );
}

export interface PriceValue {
  isPremium: boolean;
  price: string;
}
export const toPrice = (v: PriceValue) => ({ isPremium: v.isPremium, price: v.isPremium ? Number(v.price) || 0 : 0 });

/** Free, or paid once. Members open paid items without buying them. */
export function PriceFields({ value, onChange, currency }: { value: PriceValue; onChange: (v: PriceValue) => void; currency: string }) {
  return (
    <fieldset className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
      <legend className="px-1 text-sm font-medium">Who can open it</legend>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2"><input type="radio" checked={!value.isPremium} onChange={() => onChange({ ...value, isPremium: false })} /> Everyone, free</label>
        <label className="flex items-center gap-2"><input type="radio" checked={value.isPremium} onChange={() => onChange({ ...value, isPremium: true })} /> Buyers and members</label>
      </div>
      {value.isPremium && (
        <label className="mt-3 block text-sm font-medium">
          Price ({currency})
          <input type="number" min="1" step="any" required value={value.price} onChange={(e) => onChange({ ...value, price: e.target.value })} className={field} />
        </label>
      )}
    </fieldset>
  );
}

export function Badge({ tone, children }: { tone: "green" | "amber" | "slate" | "rose"; children: React.ReactNode }) {
  const tones = {
    green: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    amber: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
    slate: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    rose: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
  };
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

export const errorText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong. Please try again.");
