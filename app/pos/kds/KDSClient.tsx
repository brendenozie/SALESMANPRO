"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  FireIcon,
  CheckCircleIcon,
  ClockIcon,
  ArrowPathIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
  ArrowsPointingOutIcon,
  ArrowUturnLeftIcon,
  TableCellsIcon,
  UserIcon,
} from "@heroicons/react/24/outline";

export interface KDSTicketItem {
  id: string;
  name: string;
  quantity: number;
  course: string;
  kitchenStatus: string;
  notes?: string;
  options?: { category: string; name: string }[];
  station: "KITCHEN" | "BAR";
}

export interface KDSTicket {
  id: string;
  orderNumber: string;
  tableNumber: string;
  guestCount: number;
  serviceMode: string;
  cashierName: string;
  kitchenStatus: string;
  createdAt: string;
  kitchenSentAt: string;
  notes?: string;
  elapsedMinutes: number;
  urgency: "normal" | "warning" | "critical";
  items: KDSTicketItem[];
}

export default function KDSClient({ companyId, initialStation = "ALL" }: { companyId: string; initialStation?: string }) {
  const [station, setStation] = useState<"ALL" | "KITCHEN" | "BAR" | "EXPO">(initialStation as any);
  const [tickets, setTickets] = useState<KDSTicket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCompleted, setShowCompleted] = useState(false);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [error, setError] = useState("");
  const seenRef = useRef<Set<string> | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());

  // Play audio chime using Web Audio API synthesize
  const playChime = useCallback(() => {
    if (!isAudioEnabled || typeof window === "undefined") return;
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12); // A5

      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } catch { }
  }, [isAudioEnabled]);

  const fetchTickets = useCallback(async () => {
    if (!companyId) return;
    try {
      const res = await fetch(
        `/api/pos/kds?companyId=${companyId}&station=${station}&showCompleted=${showCompleted}`
      );
      const data = await res.json();
      if (data.success && Array.isArray(data.tickets)) {
        // Chime for a ticket not seen before, even when another left at the same time or the board was empty.
        const ids = new Set<string>(data.tickets.map((t: KDSTicket) => t.id));
        if (seenRef.current && data.tickets.some((t: KDSTicket) => !seenRef.current!.has(t.id))) playChime();
        seenRef.current = new Set([...(seenRef.current || []), ...ids]);
        setError("");
        setTickets(data.tickets);
        setLastRefreshed(new Date());
      } else {
        setError(data.message || data.error || "Tickets could not be loaded.");
      }
    } catch (err) {
      setError("No connection. These tickets may be out of date.");
      console.error("[KDS] Fetch error:", err);
    } finally {
      setIsLoading(false);
    }
  }, [companyId, station, showCompleted, playChime]);

  useEffect(() => {
    fetchTickets();
    const interval = setInterval(fetchTickets, 6000);
    return () => clearInterval(interval);
  }, [fetchTickets]);

  const handleUpdateStatus = async (orderId: string, nextStatus: string, itemId?: string) => {
    try {
      setTickets((prev) =>
        prev
          .map((t) => {
            if (t.id !== orderId) return t;
            if (itemId) {
              return {
                ...t,
                items: t.items.map((i) => (i.id === itemId ? { ...i, kitchenStatus: nextStatus } : i)),
              };
            }
            return {
              ...t,
              kitchenStatus: nextStatus,
              items: t.items.map((i) => ({ ...i, kitchenStatus: nextStatus })),
            };
          })
          .filter((t) => showCompleted || t.id !== orderId || nextStatus !== "SERVED" || Boolean(itemId))
      );

      const res = await fetch("/api/pos/kds", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, orderId, itemId, status: nextStatus }),
      });
      const result = await res.json().catch(() => ({}));
      await fetchTickets();
      if (!res.ok || !result.success) setError(result.message || result.error || "That change was not saved.");
    } catch (err) {
      setError("That change was not saved. Check the connection.");
      fetchTickets();
      console.error("[KDS] Update error:", err);
    }
  };

  const toggleFullscreen = () => {
    if (typeof document === "undefined") return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => { });
    } else {
      document.exitFullscreen().catch(() => { });
    }
  };

  return (
    <div className="min-h-screen font-sans select-none">
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col transition-colors duration-200">

        {/* HEADER BAR */}
        <header className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-30 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center text-white shadow-lg shadow-orange-500/25">
                <FireIcon className="w-5 h-5 stroke-[2.2]" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight leading-tight flex items-center gap-2">
                  <span>Salesman</span>
                  <span className="text-orange-500">KDS</span>
                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700/60 hidden sm:inline-block">
                    Live Station
                  </span>
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Active orders: <span className="font-bold text-slate-900 dark:text-white">{tickets.length}</span> • Synced:{" "}
                  {lastRefreshed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                </p>
              </div>
            </div>

            {/* STATION SELECTOR */}
            <div className="hidden lg:flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700/60">
              {(["ALL", "KITCHEN", "BAR", "EXPO"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setStation(s)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${station === s
                      .replace('EXPO', 'EXPO')
                      ? s === station
                        ? "bg-orange-600 text-white shadow-md shadow-orange-600/25"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      : ""
                    }`}
                >
                  {s === "ALL" ? "All Stations" : s === "KITCHEN" ? "Kitchen (Food)" : s === "BAR" ? "Bar (Drinks)" : "Expo / Pass"}
                </button>
              ))}
            </div>
          </div>

          {/* MOBILE STATION SELECTOR DROPDOWN */}
          <div className="flex lg:hidden w-full overflow-x-auto pb-1 gap-1">
            {(["ALL", "KITCHEN", "BAR", "EXPO"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStation(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 transition-all ${station === s
                    ? "bg-orange-600 text-white shadow-md shadow-orange-600/25"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
              >
                {s === "ALL" ? "All" : s === "KITCHEN" ? "Kitchen" : s === "BAR" ? "Bar" : "Expo"}
              </button>
            ))}
          </div>

          {/* CONTROLS */}
          <div className="flex items-center gap-2">
            {/* Recall / Completed Toggle */}
            <button
              onClick={() => setShowCompleted(!showCompleted)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${showCompleted
                  ? "bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white"
                }`}
            >
              <ArrowUturnLeftIcon className="w-4 h-4" />
              <span className="hidden sm:inline">{showCompleted ? "Hide Bumped" : "Recall Recent"}</span>
            </button>

            {/* Audio Chime Toggle */}
            <button
              onClick={() => setIsAudioEnabled(!isAudioEnabled)}
              className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
              title={isAudioEnabled ? "Chime sound enabled" : "Chime sound muted"}
            >
              {isAudioEnabled ? <SpeakerWaveIcon className="w-4 h-4 text-emerald-500" /> : <SpeakerXMarkIcon className="w-4 h-4 text-slate-400" />}
            </button>

            {/* Manual Refresh */}
            <button
              onClick={fetchTickets}
              className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
              title="Refresh active tickets"
            >
              <ArrowPathIcon className={`w-4 h-4 ${isLoading ? "animate-spin text-orange-500" : ""}`} />
            </button>

            {/* Fullscreen Button */}
            <button
              onClick={toggleFullscreen}
              className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition hidden sm:flex"
              title="Toggle Fullscreen"
            >
              <ArrowsPointingOutIcon className="w-4 h-4" />
            </button>
          </div>
        </header>

        {error && <p role="alert" className="bg-rose-600 px-6 py-2 text-sm font-semibold text-white">{error}</p>}

        {/* TICKETS GRID */}
        <main className="flex-1 p-4 sm:p-6 overflow-y-auto">
          {tickets.length === 0 ? (
            <div className="h-full min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
              <div className="w-20 h-20 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500 mb-4 shadow-xl">
                <CheckCircleIcon className="w-10 h-10" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 tracking-tight">All Orders Bumped & Clear!</h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm mt-1">
                No active tickets waiting at this station. New orders from the website and the register appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {tickets.map((ticket) => {
                const isPreparing = ticket.kitchenStatus === "PREPARING";
                const isReady = ticket.kitchenStatus === "READY";
                const isServed = ticket.kitchenStatus === "SERVED";

                const headerBg = isReady
                  ? "bg-emerald-600 text-white"
                  : ticket.urgency === "critical"
                    ? "bg-rose-600 text-white animate-pulse"
                    : ticket.urgency === "warning"
                      ? "bg-amber-600 text-white"
                      : "bg-slate-900 dark:bg-slate-800 text-white";

                const cardBorder = isReady
                  ? "border-emerald-500/80 shadow-emerald-500/10 ring-2 ring-emerald-500/20"
                  : ticket.urgency === "critical"
                    ? "border-rose-500/80 shadow-rose-500/10 ring-2 ring-rose-500/20"
                    : "border-slate-200 dark:border-slate-800";

                return (
                  <div
                    key={ticket.id}
                    className={`bg-white dark:bg-slate-900 rounded-2xl border ${cardBorder} shadow-xl flex flex-col overflow-hidden transition-all duration-200`}
                  >
                    {/* CARD HEADER */}
                    <div className={`${headerBg} p-4 flex items-center justify-between transition-colors`}>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-lg" title={ticket.orderNumber}>#{ticket.orderNumber.split("-").pop()}</span>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-black/20 tracking-wider backdrop-blur-sm">
                            {ticket.serviceMode.replace("_", " ")}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-medium opacity-90 mt-1">
                          <span className="flex items-center gap-1"><TableCellsIcon className="w-3.5 h-3.5" /> {/^(Delivery|Takeaway|Counter)$/.test(ticket.tableNumber) ? ticket.tableNumber : `Table ${ticket.tableNumber}`}</span>
                          <span>•</span>
                          <span className="flex items-center gap-1"><UserIcon className="w-3.5 h-3.5" /> {ticket.guestCount} Guests</span>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="flex items-center gap-1 font-mono font-black text-base justify-end">
                          <ClockIcon className="w-4 h-4" />
                          <span>{ticket.elapsedMinutes}m</span>
                        </div>
                        <span className="text-[10px] uppercase font-extrabold tracking-wider opacity-80 block mt-0.5">
                          {isReady ? "READY" : isPreparing ? "COOKING" : "NEW TICKET"}
                        </span>
                      </div>
                    </div>

                    {/* ITEMS LIST */}
                    <div className="p-4 flex-1 space-y-2.5 overflow-y-auto max-h-[340px]">
                      {ticket.notes && <p className="rounded-lg bg-amber-100 p-2 text-sm font-semibold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">{ticket.notes}</p>}
                      {ticket.items.map((item) => {
                        const itemReady = item.kitchenStatus === "READY";
                        const itemCooking = item.kitchenStatus === "PREPARING";

                        return (
                          <div
                            key={item.id}
                            onClick={() => {
                              if (isServed) return;
                              const next = item.kitchenStatus === "SENT" ? "PREPARING" : item.kitchenStatus === "PREPARING" ? "READY" : "PREPARING";
                              handleUpdateStatus(ticket.id, next, item.id);
                            }}
                            className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${itemReady
                                ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60 line-through opacity-70 text-slate-500 dark:text-slate-400"
                                : itemCooking
                                  ? "bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/60 text-slate-900 dark:text-slate-100"
                                  : "bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-900 dark:text-slate-100"
                              }`}
                          >
                            <span className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-mono font-bold text-xs text-orange-600 dark:text-orange-400 shrink-0 shadow-sm">
                              {item.quantity}x
                            </span>

                            <div className="flex-1 min-w-0">
                              <p className="font-bold text-sm leading-snug">{item.name}</p>
                              {item.options && item.options.length > 0 && (
                                <p className="text-xs text-orange-600 dark:text-orange-300 font-medium mt-0.5">
                                  {item.options.map((o) => o.name).join(" • ")}
                                </p>
                              )}
                              {item.notes && (
                                <p className="text-xs text-amber-700 dark:text-amber-400 italic bg-amber-100/60 dark:bg-amber-950/40 px-2 py-0.5 rounded mt-1 border border-amber-200 dark:border-amber-900/40 font-medium">
                                  Note: {item.notes}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* BUMP ACTIONS */}
                    <div className="p-3 bg-slate-50 dark:bg-slate-950/70 border-t border-slate-200 dark:border-slate-800 flex gap-2">
                      {!isPreparing && !isReady && !isServed && (
                        <button
                          onClick={() => handleUpdateStatus(ticket.id, "PREPARING")}
                          className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs uppercase tracking-wider transition-all active:scale-[0.98] shadow-md shadow-amber-500/25"
                        >
                          Start Cooking
                        </button>
                      )}

                      {isPreparing && (
                        <button
                          onClick={() => handleUpdateStatus(ticket.id, "READY")}
                          className="flex-1 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs uppercase tracking-wider transition-all active:scale-[0.98] shadow-md shadow-teal-600/25"
                        >
                          Mark Ready
                        </button>
                      )}

                      {(isReady || isPreparing) && (
                        <button
                          onClick={() => handleUpdateStatus(ticket.id, "SERVED")}
                          className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs uppercase tracking-wider transition-all active:scale-[0.98] shadow-md shadow-emerald-600/25"
                        >
                          Bump / Served
                        </button>
                      )}

                      {isServed && (
                        <button
                          onClick={() => handleUpdateStatus(ticket.id, "PREPARING")}
                          className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition"
                        >
                          Recall Order
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}