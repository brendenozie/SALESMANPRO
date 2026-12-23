"use client";

import React from "react";

export interface TicketPassData {
  id: string;
  name: string;
  ticketName: string;
  code: string;
  qrCodeUrl: string;
  status: string;
}

/** One ticket as it is shown at the entrance. Always dark on white, so scanners and printers can read it. */
export default function TicketPass({ ticket, title, when, where }: { ticket: TicketPassData; title: string; when: string; where: string }) {
  const used = ticket.status === "CHECKED_IN";
  const voided = ticket.status === "CANCELLED";
  return (
    <article className="ticket-pass break-inside-avoid bg-white text-slate-900 border border-slate-300 rounded-2xl overflow-hidden flex flex-col sm:flex-row">
      <div className="p-5 flex-1 space-y-2">
        <p className="text-xs font-semibold text-slate-500">{ticket.ticketName}</p>
        <h3 className="text-lg font-bold leading-tight">{title}</h3>
        <p className="text-sm text-slate-600">{when}</p>
        <p className="text-sm text-slate-600">{where}</p>
        <p className="pt-2 font-semibold">{ticket.name}</p>
        {(used || voided) && (
          <p className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${used ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>
            {used ? "Checked in" : "Not valid"}
          </p>
        )}
      </div>
      <div className="p-5 border-t sm:border-t-0 sm:border-l border-dashed border-slate-300 flex flex-col items-center justify-center">
        <img src={ticket.qrCodeUrl} alt={`QR code for ${ticket.name}`} width={170} height={170} className={voided ? "opacity-20" : ""} />
        <p className="mt-2 text-[10px] font-mono text-slate-500 break-all max-w-[170px] text-center">{ticket.code}</p>
      </div>
    </article>
  );
}

/** Leaves only the tickets on the printed page (or the PDF a phone saves instead). */
export const TICKET_PRINT_CSS = `
@media print {
  body * { visibility: hidden !important; }
  .ticket-print, .ticket-print * { visibility: visible !important; }
  .ticket-print { position: absolute !important; left: 0; top: 0; width: 100%; }
  .ticket-pass { margin-bottom: 8mm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`;
