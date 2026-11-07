"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  WifiIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/outline";
import { ucdr } from "@/lib/offline/unifiedClientDataRepository";

export default function GlobalOfflineBanner() {
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [wasOffline, setWasOffline] = useState<boolean>(false);
  const [justReconnected, setJustReconnected] = useState<boolean>(false);
  const [pendingCount, setPendingCount] = useState<number>(0);

  useEffect(() => {
    if (typeof window === "undefined") return;

    setIsOnline(navigator.onLine);

    const updatePending = async () => {
      try {
        const ops = await ucdr.getPendingOperations();
        setPendingCount(ops.length);
      } catch {
        // non-blocking
      }
    };

    updatePending();
    const interval = setInterval(updatePending, 10000);

    const handleOnline = () => {
      setIsOnline(true);
      if (wasOffline) {
        setJustReconnected(true);
        setTimeout(() => setJustReconnected(false), 4000);
      }
      updatePending();
    };

    const handleOffline = () => {
      setIsOnline(false);
      setWasOffline(true);
      setJustReconnected(false);
      updatePending();
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      clearInterval(interval);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [wasOffline]);

  // Don't render anything if online and not just reconnected
  if (isOnline && !justReconnected) return null;

  if (justReconnected) {
    return (
      <aside
        aria-label="Network status banner"
        className="bg-emerald-600 text-white text-xs font-semibold px-4 py-2 flex items-center justify-between sticky top-0 z-50 shadow-md transition-all duration-300"
      >
        <div className="flex items-center gap-2 max-w-7xl mx-auto w-full">
          <CheckCircleIcon className="w-4 h-4 shrink-0 text-white" />
          <span>
            Connection restored! Synchronizing locally cached changes to cloud...
          </span>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Offline status banner"
      className="bg-amber-600 text-white text-xs font-medium px-4 py-2 sticky top-0 z-50 shadow-md flex items-center justify-between"
    >
      <div className="flex items-center gap-2 max-w-7xl mx-auto w-full justify-between">
        <div className="flex items-center gap-2">
          <ExclamationTriangleIcon className="w-4 h-4 shrink-0 text-amber-200" />
          <span>
            <strong className="font-bold">Offline Mode:</strong> Network disconnected. Local persistence is active.
          </span>
          {pendingCount > 0 && (
            <span className="ml-2 px-2 py-0.5 rounded-full bg-black/20 text-white text-[11px] font-bold">
              {pendingCount} changes queued
            </span>
          )}
        </div>

        <Link
          href="/offline"
          className="underline hover:text-amber-200 font-bold shrink-0 text-xs ml-4"
        >
          Open Offline Workspace →
        </Link>
      </div>
    </aside>
  );
}

