"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  XMarkIcon,
  PlusIcon,
  MegaphoneIcon,
  PlayIcon,
  CheckIcon,
  ClockIcon,
  ComputerDesktopIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";
import { broadcastToCFD } from "@/lib/pos/useCustomerFacingDisplay";

export interface QueueTicketRecord {
  id: string;
  ticketNumber: string;
  customerName: string;
  customerPhone: string;
  serviceName: string;
  status: "WAITING" | "CALLED" | "SERVING" | "COMPLETED" | "NO_SHOW";
  estimatedWaitMinutes: number;
  createdAt: string;
}

interface POSWalkInQueuePanelProps {
  companyId?: string;
  storeName?: string;
  inline?: boolean;
  isOpen?: boolean;
  onClose?: () => void;
}

export default function POSWalkInQueuePanel({
  companyId,
  storeName = "Service Desk",
  inline = false,
  isOpen = true,
  onClose,
}: POSWalkInQueuePanelProps) {
  const [tickets, setTickets] = useState<QueueTicketRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [serviceName, setServiceName] = useState("Walk-In Service");
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [error, setError] = useState<string | null>(null);

  const syncToCFD = useCallback(
    (list: QueueTicketRecord[]) => {
      const nowServing = list
        .filter((t) => t.status === "CALLED" || t.status === "SERVING")
        .map((t) => ({
          ticketNumber: t.ticketNumber,
          serviceName: t.serviceName,
          status: t.status,
          estimatedWaitMinutes: t.estimatedWaitMinutes,
        }));
      const waiting = list
        .filter((t) => t.status === "WAITING")
        .map((t) => ({
          ticketNumber: t.ticketNumber,
          serviceName: t.serviceName,
          status: t.status,
          estimatedWaitMinutes: t.estimatedWaitMinutes,
        }));

      broadcastToCFD({
        type: "QUEUE_SYNC",
        companyId,
        storeName,
        terminalId: "POS",
        cashierName: "Staff",
        currencySymbol: "",
        items: [],
        subtotal: 0,
        discount: 0,
        tax: 0,
        total: 0,
        queue: { nowServing, waiting },
        timestamp: Date.now(),
      });
    },
    [companyId, storeName]
  );

  const fetchQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/services/queue", { cache: "no-store" });
      const json = await res.json();
      if (json?.success && Array.isArray(json.data)) {
        setTickets(json.data);
        syncToCFD(json.data);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, [syncToCFD]);

  useEffect(() => {
    if (!isOpen) return;
    fetchQueue();
    const timer = setInterval(fetchQueue, 15000);
    return () => clearInterval(timer);
  }, [isOpen, fetchQueue]);

  const handleCreateWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim()) {
      setError("Name and phone are required");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/services/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          serviceName: serviceName.trim() || "Walk-In Service",
          durationMinutes: Number(durationMinutes) || 30,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        setError(json?.error || "Failed to add walk-in");
        return;
      }
      setCustomerName("");
      setCustomerPhone("");
      setShowAddForm(false);
      await fetchQueue();
    } catch {
      setError("Network error creating walk-in ticket");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusUpdate = async (
    id: string,
    status: "CALLED" | "SERVING" | "COMPLETED" | "NO_SHOW"
  ) => {
    try {
      const res = await fetch("/api/services/queue", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (res.ok) {
        await fetchQueue();
      }
    } catch {
      // ignore
    }
  };

  const openLobbyCFD = () => {
    const url = companyId ? `/pos/cfd?companyId=${encodeURIComponent(companyId)}` : "/pos/cfd";
    const win = window.open(
      url,
      "SalesmanPro_CFD_Window",
      "width=1280,height=800,menubar=no,toolbar=no,location=no,status=no"
    );
    if (win) win.focus();
  };

  if (!isOpen) return null;

  const content = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
            {tickets.filter((t) => t.status === "WAITING").length} waiting &bull;{" "}
            {tickets.filter((t) => t.status === "CALLED" || t.status === "SERVING").length} active
          </span>
          <button
            type="button"
            onClick={fetchQueue}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition"
            title="Refresh Queue"
          >
            <ArrowPathIcon className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openLobbyCFD}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            title="Open Customer Lobby / CFD Queue Display"
          >
            <ComputerDesktopIcon className="w-3.5 h-3.5 text-teal-500" />
            Lobby Display
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 text-xs font-bold transition"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            Walk-In
          </button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleCreateWalkIn}
          className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2.5"
        >
          {error && <p className="text-xs text-rose-500 font-semibold">{error}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Customer Name *"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              required
            />
            <input
              type="text"
              placeholder="Phone (WhatsApp) *"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              required
            />
            <input
              type="text"
              placeholder="Service (e.g. Fade & Beard)"
              value={serviceName}
              onChange={(e) => setServiceName(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            />
            <input
              type="number"
              min={10}
              max={240}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              placeholder="Mins"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 text-xs font-bold disabled:opacity-50"
            >
              {submitting ? "Issuing..." : "Issue Ticket"}
            </button>
          </div>
        </form>
      )}

      <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
        {tickets.length > 0 ? (
          tickets.map((t) => (
            <div
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 text-xs"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-black text-amber-600 dark:text-amber-400">
                    {t.ticketNumber}
                  </span>
                  <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                    {t.customerName}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                      t.status === "CALLED"
                        ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300"
                        : t.status === "SERVING"
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300"
                        : "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300"
                    }`}
                  >
                    {t.status}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                  <span>{t.serviceName}</span>
                  <span>&bull;</span>
                  <span className="inline-flex items-center gap-0.5">
                    <ClockIcon className="w-3 h-3" />~{t.estimatedWaitMinutes}m
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {t.status === "WAITING" && (
                  <button
                    type="button"
                    onClick={() => handleStatusUpdate(t.id, "CALLED")}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px]"
                    title="Call customer & send WhatsApp alert"
                  >
                    <MegaphoneIcon className="w-3 h-3" />
                    Call
                  </button>
                )}
                {(t.status === "WAITING" || t.status === "CALLED") && (
                  <button
                    type="button"
                    onClick={() => handleStatusUpdate(t.id, "SERVING")}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]"
                  >
                    <PlayIcon className="w-3 h-3" />
                    Serve
                  </button>
                )}
                {t.status !== "COMPLETED" && (
                  <button
                    type="button"
                    onClick={() => handleStatusUpdate(t.id, "COMPLETED")}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-bold text-[11px]"
                  >
                    <CheckIcon className="w-3 h-3" />
                    Done
                  </button>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-500 dark:text-slate-400 text-center">
            No active walk-in tickets right now. Click &ldquo;+ Walk-In&rdquo; to issue a ticket.
          </div>
        )}
      </div>
    </div>
  );

  if (inline) return content;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Walk-In Service Queue
          </h3>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          )}
        </div>
        {content}
      </div>
    </div>
  );
}

