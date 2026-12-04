"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  DocumentCheckIcon,
  PlusCircleIcon,
  ExclamationTriangleIcon,
  XMarkIcon,
  ArrowDownTrayIcon,
  DocumentPlusIcon,
} from "@heroicons/react/24/solid";
import { downloadCsv } from "@/lib/finance/csvExport";

interface Contract {
  id: string;
  contractNumber: string;
  title: string;
  category: string;
  counterpartyName: string;
  counterpartyEmail?: string | null;
  value: number;
  currency: string;
  status: string;
  startDate?: string | null;
  endDate?: string | null;
  version: number;
  paymentTerms?: string | null;
}

const NEXT_STAGE_MAP: Record<string, { label: string; next: string }[]> = {
  DRAFT: [{ label: "Submit for Internal Review", next: "INTERNAL_REVIEW" }],
  INTERNAL_REVIEW: [
    { label: "Send to Legal Review", next: "LEGAL_REVIEW" },
    { label: "Approve", next: "APPROVED" },
  ],
  LEGAL_REVIEW: [{ label: "Approve Contract", next: "APPROVED" }],
  APPROVED: [{ label: "Mark Signed", next: "SIGNED" }],
  SIGNED: [{ label: "Activate", next: "ACTIVE" }],
  ACTIVE: [
    { label: "Flag for Renewal", next: "RENEWAL_PENDING" },
    { label: "Terminate", next: "TERMINATED" },
  ],
  RENEWAL_PENDING: [
    { label: "Renew & Activate", next: "ACTIVE" },
    { label: "Mark Expired", next: "EXPIRED" },
  ],
};

export default function ContractsClient({
  companyId,
  currency = "KES",
}: {
  companyId: string;
  currency?: string;
}) {
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [expiringSoonCount, setExpiringSoonCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: "",
    category: "Service Agreement",
    counterpartyName: "",
    counterpartyEmail: "",
    value: "",
    startDate: "",
    endDate: "",
    paymentTerms: "Net 30",
    obligationsSummary: "",
  });

  const fetchContracts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/finance-contracts?companyId=${companyId}&status=${statusFilter}`,
        { credentials: "include" }
      );
      const json = await res.json();
      if (json.success) {
        setContracts(json.data?.contracts || []);
        setExpiringSoonCount(json.data?.expiringSoonCount || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [companyId, statusFilter]);

  useEffect(() => {
    fetchContracts();
  }, [fetchContracts]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch(`/api/admin/finance-contracts`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, companyId, currency }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.message || "Failed to create contract");
      return;
    }
    setShowModal(false);
    setForm({
      title: "",
      category: "Service Agreement",
      counterpartyName: "",
      counterpartyEmail: "",
      value: "",
      startDate: "",
      endDate: "",
      paymentTerms: "Net 30",
      obligationsSummary: "",
    });
    fetchContracts();
  };

  const handleTransition = async (id: string, nextStatus: string) => {
    setError(null);
    const res = await fetch(`/api/admin/finance-contracts`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId, id, status: nextStatus }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.message || "Transition rejected");
      return;
    }
    fetchContracts();
  };

  const handleGenerateInvoice = async (contractId: string) => {
    setError(null);
    const res = await fetch(`/api/admin/finance-contracts`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId, action: "GENERATE_INVOICE", contractId }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.message || "Failed to generate invoice");
      return;
    }
    alert(json.message || `Invoice ${json.data?.invoice?.invoiceNumber} generated`);
  };

  const handleExportCsv = () => {
    downloadCsv(
      `contracts-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Contract #", "Title", "Category", "Counterparty", "Value", "Currency", "Status", "Start Date", "End Date", "Version"],
      contracts.map((c) => [
        c.contractNumber,
        c.title,
        c.category,
        c.counterpartyName,
        c.value,
        c.currency,
        c.status,
        c.startDate ? new Date(c.startDate).toISOString().slice(0, 10) : "",
        c.endDate ? new Date(c.endDate).toISOString().slice(0, 10) : "",
        c.version,
      ])
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-900 text-slate-900 dark:text-white p-6 md:p-10">
      <div className="max-w-screen-xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold flex items-center gap-3">
              <DocumentCheckIcon className="w-8 h-8 text-teal-400" />
              Contract Lifecycle Management
            </h1>
            <p className="text-slate-500 dark:text-gray-400 text-sm mt-1">
              Draft, review, approve, sign, and monitor contract obligations &amp; renewals.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 border border-slate-200 dark:border-gray-700 font-semibold text-sm"
            >
              <ArrowDownTrayIcon className="w-4 h-4" />
              Export CSV
            </button>
            <button
              onClick={() => setShowModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold text-sm"
            >
              <PlusCircleIcon className="w-5 h-5" />
              New Contract
            </button>
          </div>
        </div>

        {expiringSoonCount > 0 && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-500/40 flex items-center gap-3 text-amber-900 dark:text-amber-200 text-sm">
            <ExclamationTriangleIcon className="w-5 h-5 text-amber-400 shrink-0" />
            <span>
              <strong>{expiringSoonCount}</strong> contract(s) expiring within the next 30 days.
            </span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-900/40 border border-rose-200 dark:border-rose-500/40 text-rose-900 dark:text-rose-200 text-sm">
            {error}
          </div>
        )}

        <div className="flex gap-2 flex-wrap">
          {["ALL", "DRAFT", "INTERNAL_REVIEW", "LEGAL_REVIEW", "APPROVED", "SIGNED", "ACTIVE", "RENEWAL_PENDING", "EXPIRED"].map(
            (st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                  statusFilter === st ? "bg-teal-600 text-white border-teal-600" : "bg-white dark:bg-gray-800 text-slate-600 dark:text-gray-400 border-slate-200 dark:border-gray-700 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {st.replace("_", " ")}
              </button>
            )
          )}
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-slate-200 dark:border-gray-700 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-gray-700 text-slate-500 dark:text-gray-400 text-xs uppercase">
                <th className="p-4 text-left">Contract #</th>
                <th className="p-4 text-left">Title &amp; Counterparty</th>
                <th className="p-4 text-left">Value</th>
                <th className="p-4 text-left">Term</th>
                <th className="p-4 text-left">Status</th>
                <th className="p-4 text-right">Workflow Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500 dark:text-gray-400">
                    Loading contracts...
                  </td>
                </tr>
              ) : contracts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500 dark:text-gray-400">
                    No contracts found. Create your first contract to begin tracking.
                  </td>
                </tr>
              ) : (
                contracts.map((c) => (
                  <tr key={c.id} className="border-b border-gray-700/60 hover:bg-gray-700/30">
                    <td className="p-4 font-mono text-xs font-bold text-teal-300">
                      {c.contractNumber}
                      <div className="text-[10px] text-gray-500">v{c.version}</div>
                    </td>
                    <td className="p-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{c.title}</div>
                      <div className="text-xs text-slate-500 dark:text-gray-400">
                        {c.counterpartyName} • {c.category}
                      </div>
                    </td>
                    <td className="p-4 font-mono">
                      {c.currency} {Number(c.value || 0).toLocaleString()}
                    </td>
                    <td className="p-4 text-xs text-slate-500 dark:text-gray-400">
                      {c.startDate ? new Date(c.startDate).toLocaleDateString() : "—"} →{" "}
                      {c.endDate ? new Date(c.endDate).toLocaleDateString() : "Open"}
                    </td>
                    <td className="p-4">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-gray-700 text-slate-800 dark:text-gray-200">
                        {c.status}
                      </span>
                    </td>
                    <td className="p-4 text-right space-x-2">
                      {["SIGNED", "ACTIVE", "RENEWAL_PENDING"].includes(c.status) && c.value > 0 && (
                        <button
                          onClick={() => handleGenerateInvoice(c.id)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-semibold"
                        >
                          <DocumentPlusIcon className="w-3.5 h-3.5" /> Generate Invoice
                        </button>
                      )}
                      {(NEXT_STAGE_MAP[c.status] || []).map((action) => (
                        <button
                          key={action.next}
                          onClick={() => handleTransition(c.id, action.next)}
                          className="px-3 py-1 rounded-lg bg-teal-600/80 hover:bg-teal-500 text-white text-xs font-semibold"
                        >
                          {action.label}
                        </button>
                      ))}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-2xl max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-bold">New Legal Contract</h2>
              <button type="button" onClick={() => setShowModal(false)}>
                <XMarkIcon className="w-6 h-6 text-slate-500 dark:text-gray-400" />
              </button>
            </div>
            <input
              placeholder="Contract Title"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder="Counterparty Name"
                required
                value={form.counterpartyName}
                onChange={(e) => setForm({ ...form, counterpartyName: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              />
              <input
                placeholder="Counterparty Email"
                type="email"
                value={form.counterpartyEmail}
                onChange={(e) => setForm({ ...form, counterpartyEmail: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder={`Contract Value (${currency})`}
                type="number"
                step="0.01"
                value={form.value}
                onChange={(e) => setForm({ ...form, value: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              />
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              >
                <option value="Service Agreement">Service Agreement</option>
                <option value="Retainer Agreement">Retainer Agreement</option>
                <option value="NDA / Confidentiality">NDA / Confidentiality</option>
                <option value="Vendor / Supplier">Vendor / Supplier</option>
                <option value="Employment">Employment</option>
                <option value="Lease / Property">Lease / Property</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              />
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              />
            </div>
            <textarea
              placeholder="Key obligations & payment milestones..."
              rows={3}
              value={form.obligationsSummary}
              onChange={(e) => setForm({ ...form, obligationsSummary: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-gray-700 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-sm font-bold"
              >
                Create Draft
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
