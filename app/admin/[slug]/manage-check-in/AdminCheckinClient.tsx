"use client";

import { eventDate } from "@/lib/events/format";
import React, { useState, useEffect, useRef, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import {
  QrCodeIcon,
  CameraIcon,
  CalendarIcon,
  MagnifyingGlassIcon,
  CheckCircleIcon,
  XCircleIcon,
  UsersIcon,
  ExclamationCircleIcon,
  ArrowPathIcon
} from "@heroicons/react/24/outline";
import POSOperatorModal from "@/components/pos/POSOperatorModal";
import POSSessionHeader from "@/components/pos/POSSessionHeader";
import POSCameraBarcodeScannerModal from "@/components/pos/POSCameraBarcodeScannerModal";
import EventTeamPanel from "@/components/admin/events/EventTeamPanel";
import type { POSOperatorInfo, POSSessionInfo } from "@/types/pos";

type Event = {
  id: string;
  title: string;
  startDateTime: string;
};

type Attendee = {
  id: string;
  name: string;
  email: string;
  ticketType: string;
  checkedIn: boolean;
};

type Message = {
  type: "success" | "error";
  text: string;
};

interface Props {
  adminSlug: string;
  initialEvents: Event[];
}

export default function AdminCheckinClient({ adminSlug, initialEvents }: Props) {
  const [events] = useState<Event[]>(initialEvents);
  // Notifications to staff link straight to their event.
  const linkedEvent = useSearchParams()?.get("eventId") || "";
  const [selectedEventId, setSelectedEventId] = useState(initialEvents.some((e) => e.id === linkedEvent) ? linkedEvent : "");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [message, setMessage] = useState<Message | null>(null);
  const [isLoadingAttendees, setIsLoadingAttendees] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // POS Session & Operator Attribution
  const [operator, setOperator] = useState<POSOperatorInfo | null>(null);
  const [posSession, setPosSession] = useState<POSSessionInfo | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);

  useEffect(() => {
    async function checkSession() {
      try {
        const res = await fetch(`/api/pos/session?companyId=${encodeURIComponent(adminSlug)}&terminalId=GATE01`);
        const data = await res.json();
        const sessionData = data.data || data.session;
        if (res.ok && sessionData) {
          if (sessionData.operator) {
            setOperator(sessionData.operator);
          }
          setPosSession({
            id: sessionData.id,
            terminalId: sessionData.terminalId,
            status: sessionData.status,
            openedAt: sessionData.openedAt,
          });
        }
      } catch (err) {}
    }
    checkSession();
  }, [adminSlug]);

  const messageTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Runtime context statistics generation
  const activeStats = useMemo(() => {
    if (!selectedEventId) return { total: 0, checkedIn: 0, missing: 0 };
    const total = attendees.length;
    const checkedIn = attendees.filter((a) => a.checkedIn).length;
    return {
      total,
      checkedIn,
      missing: total - checkedIn,
    };
  }, [attendees, selectedEventId]);

  // Fetch attendees based on chosen context
  const fetchAttendeesForEvent = async (quietly = false) => {
    if (!selectedEventId) {
      setAttendees([]);
      return;
    }
    if (!quietly) setIsLoadingAttendees(true);
    setError(null);
    try {
      const query = new URLSearchParams({ search: searchTerm }).toString();
      const response = await fetch(
        `/api/admin/events/${selectedEventId}/check-in-attendees?${query}`
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP Code: ${response.status}`);
      }

      const data: Attendee[] = await response.json();
      setAttendees(data);
    } catch (err: any) {
      setError(err.message || "The attendee list could not be loaded.");
    } finally {
      setIsLoadingAttendees(false);
    }
  };

  // Other gates are admitting people too, so the list keeps itself up to date.
  useEffect(() => {
    if (!selectedEventId) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") fetchAttendeesForEvent(true);
    }, 15_000);
    return () => clearInterval(timer);
  }, [selectedEventId, searchTerm]);

  // Debounced input watcher logic
  useEffect(() => {
    const handler = setTimeout(() => {
      if (selectedEventId && adminSlug) {
        fetchAttendeesForEvent();
      } else {
        setAttendees([]);
      }
    }, 250);

    return () => clearTimeout(handler);
  }, [selectedEventId, adminSlug, searchTerm]);

  // Alert dismiss handler
  useEffect(() => {
    if (message) {
      if (messageTimeoutRef.current) clearTimeout(messageTimeoutRef.current);
      messageTimeoutRef.current = setTimeout(() => setMessage(null), 4000);
    }
    return () => {
      if (messageTimeoutRef.current) clearTimeout(messageTimeoutRef.current);
    };
  }, [message]);

  // Action status mapping transaction handler
  const handleToggleCheckIn = async (registrationId: string, currentCheckedInStatus: boolean) => {
    setUpdatingId(registrationId);
    setError(null);
    try {
      const newStatus = currentCheckedInStatus ? "REGISTERED" : "ATTENDED";
      const response = await fetch(`/api/admin/check-in/${registrationId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "The check-in could not be saved.");
      }

      const result = await response.json();
      
      setMessage({
        type: result.attendee.checkedIn ? "success" : "error",
        text: result.message,
      });

      // Synchronize client-state array changes immediately
      setAttendees((prev) =>
        prev.map((att) =>
          att.id === registrationId ? { ...att, checkedIn: result.attendee.checkedIn } : att
        )
      );
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "The check-in could not be saved." });
    } finally {
      setUpdatingId(null);
    }
  };

  const [scanCode, setScanCode] = useState("");
  const [isScanning, setIsScanning] = useState(false);

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    checkInCode(scanCode);
  };

  const checkInCode = async (scanned: string) => {
    const code = scanned.trim();
    if (!code || isScanning) return;
    // Cleared whatever the answer: a hand scanner would otherwise add the next code to this one.
    setScanCode("");

    setIsScanning(true);
    try {
      const res = await fetch("/api/admin/check-in/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          eventId: selectedEventId || undefined,
          companyId: adminSlug,
          autoCheckIn: true,
          operatorName: operator?.name || undefined,
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        setMessage({
          type: "error",
          text: result.message || "Invalid ticket code or check-in error.",
        });
      } else {
        setMessage({
          type: "success",
          text: result.message || "Ticket checked in successfully!",
        });
        if (result.data?.attendee?.id) {
          setAttendees((prev) =>
            prev.map((a) =>
              a.id === result.data.attendee.id ? { ...a, checkedIn: true } : a
            )
          );
        }
        fetchAttendeesForEvent(true);
      }
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "Scan verification error." });
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans relative overflow-hidden flex flex-col">
      {/* POS SESSION OPERATOR HEADER */}
      <POSSessionHeader
        operator={operator}
        posSession={posSession}
        companyName="Gate Check-In"
        onLockTerminal={() => setShowAuthModal(true)}
        onEndSession={() => {
          setOperator(null);
          setPosSession(null);
        }}
      />

      <div className="p-4 sm:p-8 lg:p-10 relative overflow-hidden flex-1">
      <div className="max-w-7xl mx-auto relative z-10 space-y-6">
        
        {/* Dynamic Title Structure */}
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
            Entrance <span className="text-indigo-600 dark:text-indigo-400">Gate Check-In</span>
          </h1>
          <p className="mt-1 text-slate-500 dark:text-slate-400 text-sm">
            Live pass matching, QR ticket scanning, and entry log verification.
          </p>
        </div>

        {/* Instant QR / Ticket Barcode Scanner */}
        <div className="bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-500/30 p-4 sm:p-5 rounded-2xl shadow-sm">
          <form onSubmit={handleScanSubmit} className="flex flex-col sm:flex-row gap-3 items-center">
            <div className="relative flex-grow w-full">
              <input
                type="text"
                value={scanCode}
                onChange={(e) => setScanCode(e.target.value)}
                placeholder="Scan QR Code or Type Ticket Pass Code..."
                className="w-full pl-11 pr-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-indigo-500/40 text-slate-900 dark:text-white font-mono text-sm focus:outline-none focus:border-indigo-500 placeholder:text-slate-400 transition"
                autoFocus
              />
              <QrCodeIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </div>
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="w-full sm:w-auto px-5 py-3 border border-slate-200 dark:border-slate-700 font-semibold rounded-xl flex items-center justify-center gap-2 whitespace-nowrap text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <CameraIcon className="w-5 h-5" /> Use camera
            </button>
            <button
              type="submit"
              disabled={isScanning || !scanCode.trim()}
              className="w-full sm:w-auto px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold rounded-xl transition shadow-sm flex items-center justify-center gap-2 whitespace-nowrap text-sm"
            >
              {isScanning ? (
                <>
                  <ArrowPathIcon className="w-5 h-5 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  <CheckCircleIcon className="w-5 h-5" />
                  Scan &amp; Check In
                </>
              )}
            </button>
          </form>
        </div>

        {/* Global Dynamic Message/Alert Bar */}
        {message && (
          <div
            role="status"
            className={`w-full p-4 rounded-xl flex items-center gap-3 border text-sm font-medium ${
              message.type === "success"
                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
            }`}
          >
            {message.type === "success" ? (
              <CheckCircleIcon className="w-5 h-5 flex-shrink-0" />
            ) : (
              <XCircleIcon className="w-5 h-5 flex-shrink-0" />
            )}
            <p>{message.text}</p>
          </div>
        )}

        {/* Interactive Filtering Strategy Deck */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="relative">
            <select
              value={selectedEventId}
              onChange={(e) => {
                setSelectedEventId(e.target.value);
                setSearchTerm("");
              }}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-200 py-3 px-4 pr-10 rounded-xl focus:outline-none focus:border-indigo-500 text-sm appearance-none cursor-pointer"
            >
              <option value="">
                {events.length > 0 ? "-- Select Event --" : "No Events Found"}
              </option>
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title} ({eventDate(event.startDateTime)})
                </option>
              ))}
            </select>
            <CalendarIcon className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          </div>

          <div className="relative">
            <input
              type="text"
              placeholder="Search attendee name, email, or ticket code..."
              className="w-full pl-11 pr-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 text-sm disabled:opacity-40 disabled:cursor-not-allowed"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              disabled={!selectedEventId || isLoadingAttendees}
            />
            <MagnifyingGlassIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          </div>
        </div>

        {/* Live Counter Display Sub-Bar */}
        {selectedEventId && !isLoadingAttendees && (
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: "Registered", val: activeStats.total, color: "text-indigo-600 dark:text-indigo-400", bg: "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800" },
              { label: "Checked In", val: activeStats.checkedIn, color: "text-emerald-600 dark:text-emerald-400", bg: "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800" },
              { label: "Awaiting", val: activeStats.missing, color: "text-amber-600 dark:text-amber-400", bg: "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800" },
            ].map((c) => (
              <div key={c.label} className={`p-4 rounded-xl border ${c.bg} flex flex-col justify-center items-center text-center shadow-sm`}>
                <span className="text-[11px] font-semibold tracking-wider uppercase text-slate-500 dark:text-slate-400">{c.label}</span>
                <span className={`text-2xl font-bold mt-1 ${c.color}`}>{c.val}</span>
              </div>
            ))}
          </div>
        )}

        {selectedEventId && (
          <details open={selectedEventId === linkedEvent} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
            <summary className="font-semibold text-sm cursor-pointer">Duties and problems</summary>
            <div className="pt-4"><EventTeamPanel eventId={selectedEventId} /></div>
          </details>
        )}

        {/* Workspace Display Grid Core Logic */}
        <div className="min-h-[300px] relative">
          {error && (
            <div className="bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 p-4 rounded-xl flex items-center gap-3 mb-4">
              <ExclamationCircleIcon className="w-5 h-5 flex-shrink-0" />
              <p className="text-sm font-medium">{error}</p>
            </div>
          )}

          {!selectedEventId ? (
            <div className="text-center py-16 text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col items-center justify-center">
              <QrCodeIcon className="w-12 h-12 mb-3 opacity-40" />
              <p className="text-sm font-medium">Select an event to view attendees or scan a ticket code above.</p>
            </div>
          ) : isLoadingAttendees ? (
            <div className="text-center py-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col items-center justify-center">
              <ArrowPathIcon className="w-10 h-10 animate-spin text-indigo-500" />
              <p className="mt-3 text-sm font-medium text-slate-500 dark:text-slate-400">Loading attendee roster...</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {attendees.length === 0 ? (
                <div className="col-span-full text-center py-16 text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center">
                  <UsersIcon className="w-10 h-10 opacity-40 mb-2" />
                  <p className="text-sm font-medium">No Attendees Found</p>
                  <p className="text-xs mt-0.5">No registrations match your active filters.</p>
                </div>
              ) : (
                attendees.map((attendee) => (
                  <div
                    key={attendee.id}
                    className={`p-5 rounded-2xl border flex flex-col justify-between transition shadow-sm ${
                      attendee.checkedIn
                        ? "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60"
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight truncate max-w-[75%]">
                          {attendee.name}
                        </h3>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase flex-shrink-0 ${
                          attendee.ticketType.includes("VIP")
                            ? "bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950 dark:text-fuchsia-300"
                            : "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
                        }`}>
                          {attendee.ticketType}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{attendee.email}</p>
                    </div>

                    <div className="flex items-center justify-between mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        attendee.checkedIn
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${attendee.checkedIn ? "bg-emerald-500" : "bg-amber-500"}`} />
                        {attendee.checkedIn ? "Checked In" : "Awaiting"}
                      </span>

                      <button
                        onClick={() => handleToggleCheckIn(attendee.id, attendee.checkedIn)}
                        disabled={updatingId === attendee.id}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition disabled:opacity-40 ${
                          attendee.checkedIn
                            ? "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400"
                            : "bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700"
                        }`}
                      >
                        {updatingId === attendee.id ? (
                          <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" />
                        ) : attendee.checkedIn ? (
                          <span>Undo</span>
                        ) : (
                          <span>Check In</span>
                        )}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
        
      </div>
      </div>

      <POSCameraBarcodeScannerModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onScan={(code) => {
          setCameraOpen(false);
          checkInCode(code);
        }}
      />

      {/* POS OPERATOR AUTH MODAL */}
      <POSOperatorModal
        isOpen={showAuthModal}
        companyId={adminSlug}
        terminalId={posSession?.terminalId || "GATE01"}
        storeName="Gate Check-In"
        onSuccess={(data) => {
          setOperator(data.operator);
          setPosSession(data.posSession);
          setShowAuthModal(false);
        }}
      />
    </div>
  );
}