"use client";

import React, { useEffect, useState } from "react";
import { ArrowPathIcon, WifiIcon, HomeIcon } from "@heroicons/react/24/outline";

export default function GlobalAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [isOffline, setIsOffline] = useState<boolean>(false);

  useEffect(() => {
    console.error("[GlobalAppError]", error);
    const checkOffline = () => {
      const offline =
        typeof navigator !== "undefined" &&
        (!navigator.onLine ||
          error.message?.toLowerCase().includes("failed to fetch") ||
          error.message?.toLowerCase().includes("networkerror") ||
          error.message?.toLowerCase().includes("load failed") ||
          error.message?.toLowerCase().includes("offline"));
      setIsOffline(Boolean(offline));
    };

    checkOffline();

    const handleOnline = () => {
      setIsOffline(false);
      reset();
    };

    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [error, reset]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 selection:bg-amber-500 selection:text-black">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl text-center space-y-6">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 mx-auto flex items-center justify-center">
          {isOffline ? (
            <WifiIcon className="w-8 h-8 animate-pulse text-amber-400" />
          ) : (
            <ArrowPathIcon className="w-8 h-8 text-amber-400" />
          )}
        </div>

        <div className="space-y-2">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase bg-amber-500/10 text-amber-400 border border-amber-500/20">
            {isOffline ? "Offline Mode Active" : "Notice"}
          </span>
          <h1 className="text-2xl font-black text-white tracking-tight">
            {isOffline ? "Internet Connection Lost" : "Temporary Display Issue"}
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            {isOffline
              ? "We couldn't connect to the cloud. You can retry the connection or jump straight to the local offline terminal."
              : "A client-side view transition was interrupted. You can reload this view or access your local terminal."}
          </p>
        </div>

        <div className="space-y-3 pt-2">
          <button
            onClick={() => reset()}
            className="w-full py-3.5 px-6 rounded-xl font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all active:scale-[0.98] shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2"
          >
            <ArrowPathIcon className="w-5 h-5" />
            <span>Retry View</span>
          </button>

          <button
            onClick={() => {
              if (typeof window !== "undefined") {
                window.location.href = "/offline";
              }
            }}
            className="w-full py-3.5 px-6 rounded-xl font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition-all active:scale-[0.98] flex items-center justify-center gap-2"
          >
            <HomeIcon className="w-5 h-5 text-amber-400" />
            <span>Open Offline Terminal</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-500 font-mono">
          {isOffline
            ? "Your local records remain safe and persisted in IndexedDB."
            : `Ref: ${error.digest || error.name || "CLIENT_NAV_INTERRUPTED"}`}
        </p>
      </div>
    </div>
  );
}

