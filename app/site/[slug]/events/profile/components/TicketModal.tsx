"use client";

import React, { useState, useEffect, useRef } from "react";
import QRCode from "qrcode";
import {
  XMarkIcon,
  MapPinIcon,
  CalendarDaysIcon,
  PrinterIcon,
  ShieldCheckIcon,
  CheckCircleIcon,
  ClipboardDocumentCheckIcon,
  TicketIcon,
} from "@heroicons/react/24/outline";

interface TicketModalEvent {
  id: string | number;
  eventId?: string;
  title: string;
  date: string;
  time?: string;
  location?: string;
  image?: string;
  category?: string;
  ticketCode?: string;
  ticketName?: string;
  attendeeName?: string;
  checkInStatus?: string;
  qrCodeUrl?: string;
  paymentStatus?: string;
  price?: number;
  currency?: string;
}

export default function TicketModal({
  event,
  onClose,
}: {
  event: TicketModalEvent | null;
  onClose: () => void;
}) {
  const [qrCodeData, setQrCodeData] = useState<string>(event?.qrCodeUrl || "");
  const [copied, setCopied] = useState(false);
  const ticketRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!event) return;
    if (event.qrCodeUrl) {
      setQrCodeData(event.qrCodeUrl);
    } else {
      const codeToEncode =
        event.ticketCode || `SMP-TKT-${event.id}-${Date.now().toString().slice(-4)}`;
      QRCode.toDataURL(codeToEncode, {
        width: 280,
        margin: 1,
        color: { dark: "#0f172a", light: "#ffffff" },
      })
        .then((url) => setQrCodeData(url))
        .catch(() => {});
    }
  }, [event]);

  if (!event) return null;

  const isCheckedIn = event.checkInStatus === "CHECKED_IN";
  const isCancelled = event.checkInStatus === "CANCELLED";
  const ticketCode = event.ticketCode || `TKT-${String(event.id).slice(-6).toUpperCase()}`;

  const handleCopyCode = () => {
    navigator.clipboard.writeText(ticketCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      {/* Exact Print Stylesheet */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #active-printable-ticket,
          #active-printable-ticket * {
            visibility: visible !important;
          }
          #active-printable-ticket {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: 680px !important;
            margin: 0 auto !important;
            padding: 12mm !important;
            background: #ffffff !important;
            color: #0f172a !important;
            box-shadow: none !important;
            border: 2px solid #0f172a !important;
            border-radius: 8px !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          @page {
            size: A4 portrait;
            margin: 15mm;
          }
        }
      `}</style>

      <div
        className="relative w-full max-w-lg bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Control Bar */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50 shrink-0">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-slate-200 text-slate-800">
              <TicketIcon className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Official Event Admission Pass
              </h3>
              <p className="text-[11px] font-mono text-slate-500">#{ticketCode}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
            >
              <PrinterIcon className="w-4 h-4" />
              <span>Print Pass</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-800 rounded-lg transition ml-1"
              title="Close"
            >
              <XMarkIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Printable Ticket */}
        <div className="overflow-y-auto p-4 sm:p-6 bg-slate-100/70 flex justify-center">
          <div
            id="active-printable-ticket"
            ref={ticketRef}
            className="w-full max-w-[480px] bg-white border border-slate-300 rounded-xl shadow-sm text-slate-900 overflow-hidden"
          >
            {/* Header: Event Branding */}
            <div className="p-5 border-b-2 border-slate-900 bg-slate-50">
              <div className="flex justify-between items-start">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-900 text-white mb-1.5">
                    {event.ticketName || event.category || "General Admission"}
                  </span>
                  <h2 className="text-lg font-black uppercase tracking-tight text-slate-900 leading-tight">
                    {event.title}
                  </h2>
                </div>
                <div className="text-right pl-3 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                      isCheckedIn
                        ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                        : isCancelled
                        ? "bg-rose-50 text-rose-800 border-rose-300"
                        : "bg-blue-50 text-blue-800 border-blue-300"
                    }`}
                  >
                    {isCheckedIn ? (
                      <>
                        <CheckCircleIcon className="w-3.5 h-3.5" /> Checked In
                      </>
                    ) : isCancelled ? (
                      "Cancelled"
                    ) : (
                      <>
                        <ShieldCheckIcon className="w-3.5 h-3.5" /> Valid Entry
                      </>
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Event Coordinates Grid */}
            <div className="p-4 grid grid-cols-2 gap-3 bg-white text-xs border-b border-slate-200">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  Date & Time
                </span>
                <span className="font-semibold text-slate-900 mt-0.5 block flex items-center gap-1">
                  <CalendarDaysIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  {event.date}
                </span>
                <span className="text-[11px] text-slate-600 block pl-4">
                  {event.time || "Doors Open: 1 Hour Before"}
                </span>
              </div>

              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Venue</span>
                <span className="font-semibold text-slate-900 mt-0.5 block flex items-center gap-1">
                  <MapPinIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="truncate">{event.location || "Main Auditorium / Venue TBA"}</span>
                </span>
              </div>

              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  Ticket Holder
                </span>
                <span className="font-bold text-slate-900 mt-0.5 block">
                  {event.attendeeName || "Primary Registered Guest"}
                </span>
              </div>

              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">
                  Pass Reference
                </span>
                <span className="font-mono font-bold text-slate-900 mt-0.5 block">
                  {ticketCode}
                </span>
              </div>
            </div>

            {/* Detachable Stub Perforation Line */}
            <div className="relative flex items-center justify-between px-3 py-1 bg-slate-50 border-y border-dashed border-slate-300">
              <div className="w-3 h-3 rounded-full bg-slate-200 -ml-4 border border-slate-300" />
              <span className="text-[9px] uppercase font-mono tracking-widest text-slate-400">
                &bull; &bull; &bull; OFFICIAL SCAN STUB &bull; &bull; &bull;
              </span>
              <div className="w-3 h-3 rounded-full bg-slate-200 -mr-4 border border-slate-300" />
            </div>

            {/* QR Gate Verification Area */}
            <div className="p-6 text-center bg-white space-y-3">
              <div className="w-40 h-40 mx-auto p-2 border-2 border-slate-900 rounded-lg flex items-center justify-center bg-white">
                {qrCodeData ? (
                  <img
                    src={qrCodeData}
                    alt="Admission Verification QR"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-slate-400 text-xs animate-pulse">Generating Gate Pass...</div>
                )}
              </div>

              <div className="flex items-center justify-center gap-2">
                <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-3 py-1 rounded border border-slate-300">
                  {ticketCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="p-1 text-slate-500 hover:text-slate-900"
                  title="Copy Code"
                >
                  {copied ? (
                    <ClipboardDocumentCheckIcon className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <span className="text-[10px] font-bold text-slate-600 hover:underline">
                      Copy
                    </span>
                  )}
                </button>
              </div>

              <p className="text-[10px] text-slate-500 leading-relaxed max-w-xs mx-auto">
                Present this physical printout or electronic pass at the entrance security gate.
                Non-transferable once scanned.
              </p>
            </div>

            {/* Footer Notice */}
            <div className="p-3 bg-slate-50 border-t border-slate-200 text-center text-[9px] text-slate-400">
              Issued via SalesmanPro Events & Ticketing Engine &bull; Valid for single admission.
            </div>
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div className="p-4 border-t border-slate-200 bg-white flex justify-between items-center shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition"
          >
            Close
          </button>
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition shadow-sm"
          >
            <PrinterIcon className="w-4 h-4" />
            <span>Print Admission Ticket</span>
          </button>
        </div>
      </div>
    </div>
  );
}
