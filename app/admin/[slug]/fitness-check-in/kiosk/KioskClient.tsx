"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { CheckCircleIcon, QrCodeIcon, XCircleIcon, BackspaceIcon } from "@heroicons/react/24/solid";

interface Props {
  companyId: string;
  companyName: string;
  slug: string;
  locations: { id: string; name: string }[];
}

export default function KioskClient({ companyId, companyName, slug, locations }: Props) {
  const [code, setCode] = useState("");
  const [locationId, setLocationId] = useState(locations[0]?.id || "");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    success: boolean;
    status: string;
    message: string;
    memberName?: string;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // The admin frame animates its pages, which traps anything full-screen inside it. People at the door must not reach the menu.
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  useEffect(() => setFrame(document.body), []);

  useEffect(() => {
    inputRef.current?.focus();
  }, [result, frame]);

  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => setResult(null), 4000);
    return () => clearTimeout(t);
  }, [result]);

  const submitPin = async (pinValue: string) => {
    if (!pinValue.trim() || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/fitness/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          locationId: locationId || undefined,
          method: "KIOSK",
          loginCode: pinValue.trim(),
        }),
      });
      const json = await res.json();
      setResult({
        success: Boolean(json.success),
        status: json.data?.status || (json.success ? "SUCCESS" : "DENIED"),
        message: json.message || (json.success ? "Welcome! Access Granted." : "Access Denied."),
        memberName: json.data?.checkIn?.consumer?.user?.name,
      });
      setCode("");
    } catch {
      setResult({ success: false, status: "OFFLINE", message: "We could not check your code. Please ask at the desk." });
    } finally {
      setBusy(false);
    }
  };

  const handleKey = (digit: string) => {
    if (code.length >= 12) return;
    const next = code + digit;
    setCode(next);
    if (next.length === 6) {
      submitPin(next);
    }
  };

  if (!frame) return null;
  return createPortal(
    <div className="fixed inset-0 z-[2000] overflow-y-auto bg-slate-50 text-slate-900 dark:bg-zinc-950 dark:text-white flex flex-col justify-between p-6 md:p-10 select-none">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <QrCodeIcon className="w-8 h-8 text-emerald-400" />
          <div>
            <h1 className="text-xl font-extrabold">{companyName} — Self Check-In Kiosk</h1>
            <p className="text-xs text-slate-600 dark:text-zinc-400">Scan your member QR code or enter your 6-digit pass code</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {locations.length > 0 && (
            <select
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white border border-slate-300 dark:bg-zinc-900 dark:border-zinc-800 text-xs"
            >
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          )}
          <Link
            href={`/admin/${slug}/fitness-check-in`}
            className="px-3 py-2 rounded-xl bg-white border border-slate-300 dark:bg-zinc-900 dark:border-zinc-800 text-xs text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white"
          >
            Exit Kiosk
          </Link>
        </div>
      </div>

      <div className="max-w-md w-full mx-auto my-auto space-y-6">
        {result ? (
          <div
            className={`rounded-3xl p-8 text-center border-2 space-y-3 ${
              result.success
                ? "bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-300"
                : "bg-rose-500/15 border-rose-500 text-rose-800 dark:text-rose-300"
            }`}
          >
            {result.success ? (
              <CheckCircleIcon className="w-20 h-20 mx-auto text-emerald-400" />
            ) : (
              <XCircleIcon className="w-20 h-20 mx-auto text-rose-400" />
            )}
            <h2 className="text-3xl font-black">
              {result.success ? "WELCOME IN" : "ACCESS DENIED"}
            </h2>
            {result.memberName && <p className="text-xl font-bold">{result.memberName}</p>}
            <p className="text-sm opacity-90">{result.message}</p>
          </div>
        ) : (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitPin(code);
              }}
            >
              <input
                ref={inputRef}
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Enter 6-digit code or scan QR"
                className="w-full text-center text-3xl font-mono tracking-[0.25em] py-4 px-4 rounded-2xl bg-white border-2 border-slate-300 dark:bg-zinc-900 dark:border-zinc-800 focus:border-emerald-500 outline-none"
              />
            </form>

            <div className="grid grid-cols-3 gap-3">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleKey(d)}
                  className="py-5 rounded-2xl bg-white hover:bg-slate-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 active:scale-95 text-2xl font-bold border border-slate-300 dark:border-zinc-800 transition"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCode("")}
                className="py-5 rounded-2xl bg-white hover:bg-slate-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-sm font-bold text-slate-600 dark:text-zinc-400 border border-slate-300 dark:border-zinc-800"
              >
                CLEAR
              </button>
              <button
                type="button"
                onClick={() => handleKey("0")}
                className="py-5 rounded-2xl bg-white hover:bg-slate-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 active:scale-95 text-2xl font-bold border border-slate-300 dark:border-zinc-800 transition"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setCode((prev) => prev.slice(0, -1))}
                className="py-5 rounded-2xl bg-white hover:bg-slate-100 dark:bg-zinc-900 dark:hover:bg-zinc-800 flex items-center justify-center border border-slate-300 dark:border-zinc-800"
              >
                <BackspaceIcon className="w-6 h-6 text-slate-600 dark:text-zinc-400" />
              </button>
            </div>

            <button
              type="button"
              disabled={busy || !code.trim()}
              onClick={() => submitPin(code)}
              className="w-full py-4 rounded-2xl bg-emerald-700 text-white hover:bg-emerald-600 disabled:opacity-40 text-lg font-extrabold tracking-wide transition"
            >
              {busy ? "VERIFYING..." : "CHECK IN"}
            </button>
          </>
        )}
      </div>

      <div className="text-center text-xs text-slate-500 dark:text-zinc-500">
        Powered by SalesmanPro Gym Access Control
      </div>
    </div>,
    frame,
  );
}
