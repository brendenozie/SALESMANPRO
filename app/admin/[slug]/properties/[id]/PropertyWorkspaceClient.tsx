"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  BuildingOffice2Icon,
  HomeModernIcon,
  DocumentTextIcon,
  CurrencyDollarIcon,
  WrenchScrewdriverIcon,
  ClipboardDocumentCheckIcon,
} from "@heroicons/react/24/outline";

interface Props {
  slug: string;
  showMoney: boolean;
  currency: string;
  property: any;
  blocks: any[];
  leases: any[];
  fees: any[];
  expenses: any[];
  inspections: any[];
}

export default function PropertyWorkspaceClient({
  slug,
  showMoney,
  currency,
  property,
  blocks,
  leases,
  fees,
  expenses,
  inspections,
}: Props) {
  const [tab, setTab] = useState<"overview" | "units" | "leases" | "financials" | "maintenance" | "inspections">("overview");
  const baseAdmin = `/admin/${slug}`;

  const rooms = blocks.flatMap((b) =>
    (b.rooms || []).map((r: any) => ({ ...r, blockName: b.name }))
  );
  const occupiedCount = rooms.filter((r) => !r.isAvailable || (r.allocations?.length || 0) > 0).length;
  const maintenanceItems = rooms.flatMap((r) =>
    (r.maintenanceRequests || []).map((m: any) => ({ ...m, roomNumber: r.roomNumber }))
  );

  const totalCollected = fees.reduce((s, f) => s + (f.amountPaid || 0), 0);
  const totalInvoiced = fees.reduce((s, f) => s + (f.totalAmount || 0), 0);
  const totalExpenses = expenses
    .filter((e) => e.status === "APPROVED" || e.status === "PAID")
    .reduce((s, e) => s + (e.amount || 0), 0);

  const tabs = ([
    { id: "overview", label: "Overview", icon: BuildingOffice2Icon },
    { id: "units", label: `Units (${rooms.length})`, icon: HomeModernIcon },
    { id: "leases", label: `Leases (${leases.length})`, icon: DocumentTextIcon },
    { id: "financials", label: "Financials", icon: CurrencyDollarIcon },
    { id: "maintenance", label: `Maintenance (${maintenanceItems.length})`, icon: WrenchScrewdriverIcon },
    { id: "inspections", label: `Inspections (${inspections.length})`, icon: ClipboardDocumentCheckIcon },
  ] as const).filter((t) => showMoney || (t.id !== "leases" && t.id !== "financials"));

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="space-y-1">
            <Link
              href={`${baseAdmin}/properties`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" /> Back to Properties
            </Link>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">{property.name}</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {property.locationName || "Location N/A"} · {property.type || "Listing"} · Status: {property.status}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`${baseAdmin}/property-blocks`}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Link / Manage Blocks
            </Link>
            <Link
              href={`${baseAdmin}/property-leases`}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
            >
              Manage Leases
            </Link>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition ${
                tab === t.id
                  ? "bg-indigo-600 text-white"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              }`}
            >
              <t.icon className="w-4 h-4" />
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {tab === "overview" && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 uppercase font-bold">Blocks &amp; Units</p>
              <p className="text-2xl font-extrabold mt-1">{occupiedCount} / {rooms.length} Occupied</p>
              <p className="text-xs text-slate-500 mt-1">{blocks.length} linked blocks</p>
            </div>
            {showMoney && <>
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 uppercase font-bold">Active Leases</p>
              <p className="text-2xl font-extrabold mt-1">{leases.filter((l) => l.status === "ACTIVE" || l.status === "EXPIRING_SOON").length}</p>
              <p className="text-xs text-slate-500 mt-1">{leases.length} total agreements</p>
            </div>
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 uppercase font-bold">Rent Collected</p>
              <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{currency} {totalCollected.toLocaleString()}</p>
              <p className="text-xs text-slate-500 mt-1">of {currency} {totalInvoiced.toLocaleString()} invoiced</p>
            </div>
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 uppercase font-bold">Net Property Yield</p>
              <p className="text-2xl font-extrabold mt-1">{currency} {(totalCollected - totalExpenses).toLocaleString()}</p>
              <p className="text-xs text-slate-500 mt-1">Expenses: {currency} {totalExpenses.toLocaleString()}</p>
            </div>
            </>}
          </div>
        )}

        {tab === "units" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase text-slate-500">
                <tr><th className="p-4">Block</th><th className="p-4">Unit</th><th className="p-4">Type</th><th className="p-4">Rent</th><th className="p-4">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rooms.map((r) => (
                  <tr key={r.id}>
                    <td className="p-4 font-semibold">{r.blockName}</td>
                    <td className="p-4 font-bold">Unit {r.roomNumber}</td>
                    <td className="p-4">{r.type}</td>
                    <td className="p-4">{currency} {Number(r.rentPerMonth || 0).toLocaleString()}</td>
                    <td className="p-4 font-bold">{r.isAvailable ? "Vacant" : "Occupied"}</td>
                  </tr>
                ))}
                {rooms.length === 0 && (
                  <tr><td colSpan={5} className="p-8 text-center text-slate-500">No blocks/units linked to this property yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "leases" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase text-slate-500">
                <tr><th className="p-4">Lease #</th><th className="p-4">Owner</th><th className="p-4">Rent</th><th className="p-4">End Date</th><th className="p-4">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {leases.map((l) => (
                  <tr key={l.id}>
                    <td className="p-4 font-bold">{l.leaseNumber}</td>
                    <td className="p-4">{l.owner?.name || "—"}</td>
                    <td className="p-4">{currency} {Number(l.rentAmount || 0).toLocaleString()}</td>
                    <td className="p-4 text-xs">{new Date(l.endDate).toLocaleDateString()}</td>
                    <td className="p-4 font-bold">{l.status}</td>
                  </tr>
                ))}
                {leases.length === 0 && (
                  <tr><td colSpan={5} className="p-8 text-center text-slate-500">No leases found for this property.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "financials" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase text-slate-500">
                <tr><th className="p-4">Invoice</th><th className="p-4">Unit</th><th className="p-4">Total</th><th className="p-4">Paid</th><th className="p-4">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {fees.map((f) => (
                  <tr key={f.id}>
                    <td className="p-4 font-bold">{f.invoiceNumber}</td>
                    <td className="p-4">Unit {f.room?.roomNumber || "N/A"}</td>
                    <td className="p-4">{currency} {Number(f.totalAmount || 0).toLocaleString()}</td>
                    <td className="p-4 font-semibold text-emerald-600">{currency} {Number(f.amountPaid || 0).toLocaleString()}</td>
                    <td className="p-4 font-bold">{f.status}</td>
                  </tr>
                ))}
                {fees.length === 0 && (
                  <tr><td colSpan={5} className="p-8 text-center text-slate-500">No rent invoices recorded for this property.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "maintenance" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase text-slate-500">
                <tr><th className="p-4">Unit</th><th className="p-4">Category</th><th className="p-4">Description</th><th className="p-4">Priority</th><th className="p-4">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {maintenanceItems.map((m) => (
                  <tr key={m.id}>
                    <td className="p-4 font-bold">Unit {m.roomNumber}</td>
                    <td className="p-4 font-semibold">{m.category}</td>
                    <td className="p-4">{m.description}</td>
                    <td className="p-4">{m.priority}</td>
                    <td className="p-4 font-bold">{m.status}</td>
                  </tr>
                ))}
                {maintenanceItems.length === 0 && (
                  <tr><td colSpan={5} className="p-8 text-center text-slate-500">No maintenance tickets for this property.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "inspections" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase text-slate-500">
                <tr><th className="p-4">Type</th><th className="p-4">Inspector</th><th className="p-4">Scheduled</th><th className="p-4">Status</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {inspections.map((i) => (
                  <tr key={i.id}>
                    <td className="p-4 font-bold">{i.type}</td>
                    <td className="p-4">{i.inspectorName || "Unassigned"}</td>
                    <td className="p-4 text-xs">{new Date(i.scheduledDate).toLocaleDateString()}</td>
                    <td className="p-4 font-bold">{i.status}</td>
                  </tr>
                ))}
                {inspections.length === 0 && (
                  <tr><td colSpan={4} className="p-8 text-center text-slate-500">No inspections scheduled for this property.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
