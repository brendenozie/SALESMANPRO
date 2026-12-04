"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ClipboardDocumentListIcon,
  PlusCircleIcon,
  XMarkIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ClockIcon,
  BanknotesIcon,
  PrinterIcon,
} from "@heroicons/react/24/solid";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

interface Client {
  id: string;
  user: {
    name: string;
    email?: string;
    phone?: string;
  };
}

interface InvoiceItemInput {
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  discount: number;
}

interface Invoice {
  id: string;
  invoiceNumber: string;
  customerName: string;
  customerEmail?: string | null;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  amount: number;
  amountPaid: number;
  amountDue: number;
  currency: string;
  issueDate: string;
  dueDate: string;
  status: string;
  notes?: string | null;
  items?: InvoiceItemInput[];
}

interface InvoicesClientProps {
  companyId: string;
}

const InvoiceStatusBadge = ({ status }: { status: string }) => {
  let colorClass = "bg-gray-600 text-slate-900 dark:text-gray-100";
  let Icon = ClockIcon;

  switch (status) {
    case "PAID":
      colorClass = "bg-emerald-600 text-emerald-100";
      Icon = CheckCircleIcon;
      break;
    case "PARTIALLY_PAID":
      colorClass = "bg-blue-600 text-blue-100";
      Icon = ClockIcon;
      break;
    case "PENDING":
      colorClass = "bg-amber-600 text-amber-100";
      Icon = ClockIcon;
      break;
    case "OVERDUE":
      colorClass = "bg-rose-600 text-rose-100";
      Icon = ExclamationCircleIcon;
      break;
  }

  return (
    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold uppercase ${colorClass}`}>
      <Icon className="h-3.5 w-3.5 mr-1" /> {status.replace("_", " ")}
    </span>
  );
};

export default function InvoicesClient({ companyId }: InvoicesClientProps) {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [metrics, setMetrics] = useState({ totalBilled: 0, totalPaid: 0, totalDue: 0 });
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Create Invoice Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<InvoiceItemInput[]>([
    { description: "Legal / Financial Advisory Services", quantity: 1, unitPrice: 0, taxRate: 16, discount: 0 },
  ]);

  // Record Payment Modal
  const [paymentInvoice, setPaymentInvoice] = useState<Invoice | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("MPESA");
  const [paymentRef, setPaymentRef] = useState("");

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ companyId });
      if (statusFilter !== "All") params.append("status", statusFilter);
      if (search.trim()) params.append("search", search.trim());

      const res = await fetch(`${apiBaseUrl}/admin/invoices?${params.toString()}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (json.success && json.data) {
        setInvoices(json.data.invoices || []);
        if (json.data.metrics) setMetrics(json.data.metrics);
      } else {
        setInvoices(Array.isArray(json.data) ? json.data : []);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load invoices");
    } finally {
      setLoading(false);
    }
  }, [companyId, statusFilter, search]);

  const fetchClients = useCallback(async () => {
    try {
      const res = await fetch(`${apiBaseUrl}/admin/finance-clients?companyId=${companyId}`, {
        credentials: "include",
      });
      const json = await res.json();
      setClients(Array.isArray(json.data) ? json.data : []);
    } catch {}
  }, [companyId]);

  useEffect(() => {
    fetchInvoices();
    fetchClients();
  }, [fetchInvoices, fetchClients]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const chosenClient = clients.find((c) => c.id === selectedClientId);

    const res = await fetch(`${apiBaseUrl}/admin/invoices`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companyId,
        clientId: selectedClientId || undefined,
        customerName: chosenClient?.user?.name || "Client",
        customerEmail: chosenClient?.user?.email || undefined,
        customerPhone: chosenClient?.user?.phone || undefined,
        dueDate,
        notes,
        items: items.map((it) => ({
          description: it.description,
          quantity: Number(it.quantity),
          unitPrice: Number(it.unitPrice),
          taxRate: Number(it.taxRate),
          discount: Number(it.discount),
        })),
      }),
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.message || "Failed to create invoice");
      return;
    }

    setShowCreateModal(false);
    setSelectedClientId("");
    setNotes("");
    setItems([{ description: "Legal / Financial Advisory Services", quantity: 1, unitPrice: 0, taxRate: 16, discount: 0 }]);
    fetchInvoices();
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentInvoice) return;
    setError(null);

    const res = await fetch(`${apiBaseUrl}/admin/invoices/${paymentInvoice.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "RECORD_PAYMENT",
        amountPaid: parseFloat(paymentAmount),
        paymentMethod,
        transactionId: paymentRef || undefined,
      }),
    });

    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.message || "Failed to record payment");
      return;
    }

    setPaymentInvoice(null);
    setPaymentAmount("");
    setPaymentRef("");
    fetchInvoices();
  };

  const draftTotal = items.reduce((sum, it) => {
    const base = Number(it.quantity || 0) * Number(it.unitPrice || 0);
    const afterDiscount = Math.max(0, base - Number(it.discount || 0));
    const tax = afterDiscount * (Number(it.taxRate || 0) / 100);
    return sum + afterDiscount + tax;
  }, 0);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-900 text-slate-900 dark:text-white p-6 md:p-10">
      <div className="max-w-screen-xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold flex items-center gap-3">
              <ClipboardDocumentListIcon className="w-8 h-8 text-amber-400" />
              Billing &amp; Invoices
            </h1>
            <p className="text-slate-500 dark:text-gray-400 text-sm mt-1">
              Itemized invoicing, tax calculations, partial payments, and collections tracking.
            </p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-gray-900 font-bold text-sm"
          >
            <PlusCircleIcon className="w-5 h-5" />
            Create Itemized Invoice
          </button>
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-slate-200 dark:border-gray-700">
            <div className="text-xs text-slate-500 dark:text-gray-400 uppercase">Total Billed</div>
            <div className="text-2xl font-extrabold mt-1">{metrics.totalBilled.toLocaleString()}</div>
          </div>
          <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-slate-200 dark:border-gray-700">
            <div className="text-xs text-slate-500 dark:text-gray-400 uppercase">Total Collected</div>
            <div className="text-2xl font-extrabold text-emerald-400 mt-1">{metrics.totalPaid.toLocaleString()}</div>
          </div>
          <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-slate-200 dark:border-gray-700">
            <div className="text-xs text-slate-500 dark:text-gray-400 uppercase">Outstanding Receivables</div>
            <div className="text-2xl font-extrabold text-amber-400 mt-1">{metrics.totalDue.toLocaleString()}</div>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-900/40 border border-rose-500/40 text-rose-200 text-sm">
            {error}
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2 flex-wrap">
            {["All", "PENDING", "PARTIALLY_PAID", "PAID", "OVERDUE"].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                  statusFilter === st ? "bg-amber-500 text-gray-900" : "bg-white dark:bg-gray-800 text-slate-500 dark:text-gray-400 hover:text-white"
                }`}
              >
                {st.replace("_", " ")}
              </button>
            ))}
          </div>
          <input
            placeholder="Search invoice # or client..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-sm w-64"
          />
        </div>

        {/* Table */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-slate-200 dark:border-gray-700 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-gray-700 text-slate-500 dark:text-gray-400 text-xs uppercase">
                <th className="p-4 text-left">Invoice #</th>
                <th className="p-4 text-left">Client</th>
                <th className="p-4 text-right">Total</th>
                <th className="p-4 text-right">Paid / Due</th>
                <th className="p-4 text-left">Due Date</th>
                <th className="p-4 text-left">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500 dark:text-gray-400">Loading invoices...</td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500 dark:text-gray-400">No invoices found.</td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="border-b border-gray-700/60 hover:bg-gray-700/30">
                    <td className="p-4 font-mono font-bold text-amber-300">{inv.invoiceNumber}</td>
                    <td className="p-4">
                      <div className="font-semibold">{inv.customerName}</div>
                      {inv.customerEmail && <div className="text-xs text-slate-500 dark:text-gray-400">{inv.customerEmail}</div>}
                    </td>
                    <td className="p-4 text-right font-mono">
                      {inv.currency} {Number(inv.amount || 0).toLocaleString()}
                    </td>
                    <td className="p-4 text-right font-mono text-xs">
                      <div className="text-emerald-400">Paid: {Number(inv.amountPaid || 0).toLocaleString()}</div>
                      <div className="text-amber-300">Due: {Number(inv.amountDue || 0).toLocaleString()}</div>
                    </td>
                    <td className="p-4 text-xs text-slate-700 dark:text-gray-300">
                      {new Date(inv.dueDate).toLocaleDateString()}
                    </td>
                    <td className="p-4">
                      <InvoiceStatusBadge status={inv.status} />
                    </td>
                    <td className="p-4 text-right space-x-2">
                      {inv.status !== "PAID" && (
                        <button
                          onClick={() => {
                            setPaymentInvoice(inv);
                            setPaymentAmount(String(inv.amountDue || inv.amount));
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold"
                        >
                          <BanknotesIcon className="w-4 h-4" /> Record Payment
                        </button>
                      )}
                      <button
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-gray-700 hover:bg-gray-600 text-xs"
                        title="Print / Save PDF"
                      >
                        <PrinterIcon className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Invoice Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateInvoice}
            className="bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-2xl max-w-2xl w-full p-6 space-y-4"
          >
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-bold">Create Itemized Invoice</h2>
              <button type="button" onClick={() => setShowCreateModal(false)}>
                <XMarkIcon className="w-6 h-6 text-slate-500 dark:text-gray-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                required
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              >
                <option value="">Select Client...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.user?.name || "Client"}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase text-slate-500 dark:text-gray-400">Line Items</div>
              {items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-1 md:grid-cols-5 gap-2">
                  <input
                    placeholder="Description"
                    required
                    value={it.description}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].description = e.target.value;
                      setItems(next);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-xs md:col-span-2"
                  />
                  <input
                    type="number"
                    min="1"
                    placeholder="Qty"
                    value={it.quantity}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].quantity = Number(e.target.value);
                      setItems(next);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-xs"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Unit Price"
                    value={it.unitPrice}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].unitPrice = Number(e.target.value);
                      setItems(next);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-xs"
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Tax %"
                    value={it.taxRate}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].taxRate = Number(e.target.value);
                      setItems(next);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-xs"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setItems([...items, { description: "", quantity: 1, unitPrice: 0, taxRate: 16, discount: 0 }])
                }
                className="text-xs text-amber-400 font-semibold"
              >
                + Add Line Item
              </button>
            </div>

            <textarea
              placeholder="Notes / Payment terms..."
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
            />

            <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-gray-700">
              <div className="text-sm font-bold">
                Estimated Total: <span className="text-amber-400 font-mono">{draftTotal.toLocaleString()}</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-gray-700 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 text-gray-900 font-bold text-sm"
                >
                  Issue Invoice
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Record Payment Modal */}
      {paymentInvoice && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleRecordPayment}
            className="bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-bold">Record Payment ({paymentInvoice.invoiceNumber})</h2>
              <button type="button" onClick={() => setPaymentInvoice(null)}>
                <XMarkIcon className="w-6 h-6 text-slate-500 dark:text-gray-400" />
              </button>
            </div>
            <input
              type="number"
              step="0.01"
              required
              placeholder="Amount Paid"
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
            />
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
            >
              <option value="MPESA">M-Pesa</option>
              <option value="BANK">Bank Transfer</option>
              <option value="CASH">Cash</option>
              <option value="CARD">Card</option>
            </select>
            <input
              placeholder="Transaction Reference (optional)"
              value={paymentRef}
              onChange={(e) => setPaymentRef(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPaymentInvoice(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-gray-700 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-bold"
              >
                Confirm Payment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
