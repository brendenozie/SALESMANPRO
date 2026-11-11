"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  CreditCardIcon,
  UserGroupIcon,
  PlusIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  XMarkIcon,
  MagnifyingGlassIcon,
  ExclamationTriangleIcon,
  PrinterIcon,
  ArrowUpRightIcon,
  ArrowDownLeftIcon,
  PhoneIcon,
  EnvelopeIcon,
  EllipsisVerticalIcon,
  SparklesIcon,
  UserIcon,
  UserPlusIcon,
  CheckIcon,
} from "@heroicons/react/24/outline";
import { executeUnifiedPrint } from "@/lib/printing/unifiedPrintClient";

interface CreditAccount {
  id: string;
  creditLimit: number;
  currentBalance: number;
  status: "ACTIVE" | "SUSPENDED" | "CLOSED";
  paymentTermDays: number;
  notes?: string;
  updatedAt: string;
  consumer: {
    id: string;
    user: { name: string; email: string; phone: string };
  };
  transactions?: CreditTx[];
}

interface CreditTx {
  id: string;
  txType: string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  description?: string;
  reference?: string;
  dueDate?: string;
  clearedAt?: string;
  createdAt: string;
}

const STATUS_CONFIG: Record<string, { bg: string; text: string; dot: string }> = {
  ACTIVE: {
    bg: "bg-emerald-500/10 dark:bg-emerald-500/20",
    text: "text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/50",
    dot: "bg-emerald-500",
  },
  SUSPENDED: {
    bg: "bg-amber-500/10 dark:bg-amber-500/20",
    text: "text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/50",
    dot: "bg-amber-500",
  },
  CLOSED: {
    bg: "bg-slate-500/10 dark:bg-slate-500/20",
    text: "text-slate-700 dark:text-slate-400 border-slate-200 dark:border-slate-800/50",
    dot: "bg-slate-500",
  },
};

const TX_CONFIG: Record<string, { label: string; text: string; bg: string }> = {
  TOP_UP: { label: "Top Up", text: "text-emerald-600 dark:text-emerald-400", bg: "bg-emerald-500/10" },
  PURCHASE: { label: "Purchase", text: "text-rose-600 dark:text-rose-400", bg: "bg-rose-500/10" },
  REPAYMENT: { label: "Repayment", text: "text-blue-600 dark:text-blue-400", bg: "bg-blue-500/10" },
  ADJUSTMENT: { label: "Adjustment", text: "text-amber-600 dark:text-amber-400", bg: "bg-amber-500/10" },
  REFUND: { label: "Refund", text: "text-cyan-600 dark:text-cyan-400", bg: "bg-cyan-500/10" },
};

export default function CreditAccountsClient({ companyId, slug }: { companyId: string; slug: string }) {
  const [accounts, setAccounts] = useState<CreditAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [totalOwed, setTotalOwed] = useState(0);
  const [selectedAccount, setSelectedAccount] = useState<CreditAccount | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showTxModal, setShowTxModal] = useState<{ account: CreditAccount; type: string } | null>(null);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  // Form states
  const [newForm, setNewForm] = useState({ creditLimit: 5000, paymentTermDays: 30, notes: "" });
  const [txForm, setTxForm] = useState({ amount: 0, reference: "", description: "" });

  // Open Credit Modal states (Search existing or create new customer)
  const [modalMode, setModalMode] = useState<"search" | "new">("search");
  const [customerSearchQuery, setCustomerSearchQuery] = useState("");
  const [customerSearchResults, setCustomerSearchResults] = useState<any[]>([]);
  const [isSearchingCustomers, setIsSearchingCustomers] = useState(false);
  const [selectedCustomerForCredit, setSelectedCustomerForCredit] = useState<any | null>(null);

  const [createCustomerForm, setCreateCustomerForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    creditLimit: 5000,
    paymentTermDays: 30,
    notes: "",
  });

  const showToast = (msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  };

  // Debounced search for customers
  useEffect(() => {
    if (!showNewModal || modalMode !== "search") return;
    const timer = setTimeout(async () => {
      setIsSearchingCustomers(true);
      try {
        const res = await fetch(
          `/api/pos/customers?companyId=${encodeURIComponent(companyId)}&query=${encodeURIComponent(customerSearchQuery)}`
        );
        const json = await res.json();
        if (res.ok && json.success) {
          setCustomerSearchResults(json.data || []);
        }
      } catch (err) {
        console.error("Failed to search customers:", err);
      } finally {
        setIsSearchingCustomers(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [customerSearchQuery, showNewModal, modalMode, companyId]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`/api/credit?companyId=${companyId}`);
      const data = await r.json();
      setAccounts(data.accounts ?? []);
      setTotalOwed(data.totalOwed ?? 0);
    } catch {
      showToast("Failed to fetch credit accounts", false);
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    load();
  }, [load]);

  const loadAccount = async (id: string) => {
    const acct = accounts.find((a) => a.id === id);
    if (!acct) return;
    try {
      const r = await fetch(`/api/credit?companyId=${companyId}&consumerId=${acct.consumer.id}`);
      const data = await r.json();
      setSelectedAccount(data.account);
    } catch {
      showToast("Failed to load details", false);
    }
  };

  const filtered = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.consumer.user.name?.toLowerCase().includes(search.toLowerCase()) ||
          a.consumer.user.phone?.includes(search) ||
          a.consumer.user.email?.toLowerCase().includes(search.toLowerCase())
      ),
    [accounts, search]
  );

  const kes = (n: number) => `KES ${Math.abs(n).toLocaleString("en-KE", { minimumFractionDigits: 2 })}`;

  const handlePrintThermalSlip = async (account: CreditAccount, tx: CreditTx) => {
    const isCredit = tx.amount > 0;
    const slipHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <style>
            @page { size: 80mm auto; margin: 3mm; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", monospace; font-size: 11px; color: #000; margin: 0; padding: 4px; }
            .text-center { text-align: center; }
            .header { border-bottom: 1px dashed #000; padding-bottom: 6px; margin-bottom: 6px; }
            .title { font-size: 13px; font-weight: bold; margin: 4px 0; }
            .row { display: flex; justify-content: space-between; margin: 2px 0; }
            .divider { border-top: 1px dashed #000; margin: 6px 0; }
            .big-amount { font-size: 16px; font-weight: bold; margin: 6px 0; text-align: center; }
            .footer { font-size: 9px; text-align: center; margin-top: 8px; color: #333; }
          </style>
        </head>
        <body>
          <div class="header text-center">
            <div style="font-size: 14px; font-weight: bold;">SALESMAN PRO</div>
            <div class="title">${tx.txType.replace(/_/g, " ")} SLIP</div>
            <div>${new Date(tx.createdAt).toLocaleString("en-KE")}</div>
          </div>
          <div class="row"><span>Customer:</span><strong>${account.consumer.user.name}</strong></div>
          <div class="row"><span>Phone:</span><span>${account.consumer.user.phone || "N/A"}</span></div>
          <div class="row"><span>Ref / Tx ID:</span><span>${tx.reference || tx.id.slice(-8).toUpperCase()}</span></div>
          <div class="divider"></div>
          <div class="big-amount">${isCredit ? "+" : ""}${kes(tx.amount)}</div>
          <div class="divider"></div>
          <div class="row"><span>Balance Before:</span><span>${kes(tx.balanceBefore)}</span></div>
          <div class="row"><span>Balance After:</span><strong>${kes(tx.balanceAfter)}</strong></div>
          <div class="row"><span>Credit Limit:</span><span>${kes(account.creditLimit)}</span></div>
          <div class="row"><span>Available Credit:</span><strong>${kes(Math.max(0, account.creditLimit - tx.balanceAfter))}</strong></div>
          <div class="divider"></div>
          <div class="footer">
            <div>Thank you for your business!</div>
            <div>Keep this slip as official proof of payment.</div>
          </div>
        </body>
      </html>
    `;

    try {
      await executeUnifiedPrint(
        {
          jobId: `CREDIT-SLIP-${tx.id.slice(-6)}`,
          jobType: "RECEIPT",
          printerAction: "POS_RECEIPT",
          companyId,
          contentHtml: slipHtml,
          paperWidth: "80mm",
          copies: 1,
        },
        slipHtml
      );
      showToast("Thermal slip sent to printer ✓");
    } catch {
      const w = window.open("", "_blank", "width=380,height=500");
      if (w) {
        w.document.write(slipHtml);
        w.document.close();
        w.focus();
        w.print();
      }
    }
  };

  const handlePrintStatement = async (account: CreditAccount) => {
    const txRows = (account.transactions ?? [])
      .map(
        (tx) => `
      <tr>
        <td style="padding: 6px 4px; border-bottom: 1px solid #e2e8f0; font-size: 10px;">${new Date(tx.createdAt).toLocaleDateString("en-KE")}</td>
        <td style="padding: 6px 4px; border-bottom: 1px solid #e2e8f0; font-size: 10px;">
          <strong>${tx.txType.replace(/_/g, " ")}</strong><br>
          <small style="color:#64748b;">${tx.description || tx.reference || "-"}</small>
        </td>
        <td style="padding: 6px 4px; border-bottom: 1px solid #e2e8f0; font-size: 10px; text-align: right; font-weight: bold; color: ${tx.amount > 0 ? "#16a34a" : "#dc2626"}">
          ${tx.amount > 0 ? "+" : ""}${kes(tx.amount)}
        </td>
        <td style="padding: 6px 4px; border-bottom: 1px solid #e2e8f0; font-size: 10px; text-align: right;">${kes(tx.balanceAfter)}</td>
      </tr>
    `
      )
      .join("");

    const statementHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Statement - ${account.consumer.user.name}</title>
          <style>
            @page { size: A4; margin: 15mm; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 0; padding: 10px; }
            .header { display: flex; justify-content: space-between; border-bottom: 2px solid #2563eb; padding-bottom: 12px; margin-bottom: 16px; }
            .summary-box { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; margin-bottom: 16px; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th { background: #f1f5f9; text-align: left; padding: 8px 4px; font-size: 10px; border-bottom: 2px solid #cbd5e1; text-transform: uppercase; color: #475569; }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <h1 style="font-size: 18px; margin: 0; color: #1e293b; text-transform: uppercase; letter-spacing: 0.5px;">Customer Credit Statement</h1>
              <p style="font-size: 12px; color: #64748b; margin: 4px 0 0;">Account Ledger & Transaction Log</p>
            </div>
            <div style="text-align: right; font-size: 11px;">
              <div>Date: <strong>${new Date().toLocaleDateString("en-KE")}</strong></div>
              <div>Account Status: <strong style="color: #16a34a;">${account.status}</strong></div>
            </div>
          </div>

          <div style="margin-bottom: 16px; font-size: 12px;">
            <strong style="color: #334155;">Customer Profile:</strong>
            <div style="margin-top: 4px;">Name: ${account.consumer.user.name}</div>
            <div>Phone: ${account.consumer.user.phone || "N/A"}</div>
            <div>Email: ${account.consumer.user.email || "N/A"}</div>
          </div>

          <div class="summary-box">
            <div><small style="color: #64748b; font-weight: bold; font-size: 9px;">CREDIT LIMIT</small><div style="font-size: 15px; font-weight: bold;">${kes(account.creditLimit)}</div></div>
            <div><small style="color: #64748b; font-weight: bold; font-size: 9px;">CURRENT OUTSTANDING</small><div style="font-size: 15px; font-weight: bold; color: ${account.currentBalance < 0 ? "#dc2626" : "#16a34a"};">${kes(account.currentBalance)}</div></div>
            <div><small style="color: #64748b; font-weight: bold; font-size: 9px;">AVAILABLE CREDIT</small><div style="font-size: 15px; font-weight: bold; color: #2563eb;">${kes(Math.max(0, account.creditLimit - account.currentBalance))}</div></div>
          </div>

          <h3 style="font-size: 13px; margin: 16px 0 6px; color: #1e293b;">Transaction History</h3>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Type & Reference</th>
                <th style="text-align: right;">Amount</th>
                <th style="text-align: right;">Running Balance</th>
              </tr>
            </thead>
            <tbody>
              ${txRows || '<tr><td colspan="4" style="text-align:center; padding: 16px; color: #94a3b8;">No recorded transactions found</td></tr>'}
            </tbody>
          </table>

          <div style="margin-top: 24px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 10px; color: #64748b; text-align: center;">
            Terms: Payment due within ${account.paymentTermDays} days of purchase. Please include account reference on all payments.
          </div>
        </body>
      </html>
    `;

    try {
      await executeUnifiedPrint(
        {
          jobId: `STMT-${account.id.slice(-6)}`,
          jobType: "REPORT",
          printerAction: "A4_PRINT",
          companyId,
          contentHtml: statementHtml,
          paperWidth: "80mm",
          copies: 1,
        },
        statementHtml
      );
      showToast("Statement sent to printer ✓");
    } catch {
      const w = window.open("", "_blank");
      if (w) {
        w.document.write(statementHtml);
        w.document.close();
        w.focus();
        w.print();
      }
    }
  };

  const openAccount = async () => {
    setSaving(true);
    try {
      const payload: any = {
        action: "OPEN_ACCOUNT",
        companyId,
      };

      if (modalMode === "search") {
        if (!selectedCustomerForCredit) {
          throw new Error("Please select a client from search results");
        }
        payload.consumerId = selectedCustomerForCredit.consumerId || selectedCustomerForCredit.id;
        payload.phone = selectedCustomerForCredit.phone;
        payload.creditLimit = newForm.creditLimit;
        payload.paymentTermDays = newForm.paymentTermDays;
        payload.notes = newForm.notes;
      } else {
        if (!createCustomerForm.name.trim()) {
          throw new Error("Client name is required");
        }
        payload.newCustomer = {
          name: createCustomerForm.name.trim(),
          phone: createCustomerForm.phone.trim() || undefined,
          email: createCustomerForm.email.trim() || undefined,
          address: createCustomerForm.address.trim() || undefined,
          notes: createCustomerForm.notes.trim() || undefined,
        };
        payload.creditLimit = createCustomerForm.creditLimit;
        payload.paymentTermDays = createCustomerForm.paymentTermDays;
        payload.notes = createCustomerForm.notes;
      }

      const cr = await fetch(`/api/credit?companyId=${companyId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await cr.json();
      if (!cr.ok) throw new Error(data.error);

      showToast("Credit line successfully established ✓");
      setShowNewModal(false);
      setSelectedCustomerForCredit(null);
      setCustomerSearchQuery("");
      setCreateCustomerForm({
        name: "",
        phone: "",
        email: "",
        address: "",
        creditLimit: 5000,
        paymentTermDays: 30,
        notes: "",
      });
      setNewForm({ creditLimit: 5000, paymentTermDays: 30, notes: "" });
      load();
    } catch (e: any) {
      showToast(e.message, false);
    } finally {
      setSaving(false);
    }
  };

  const recordTx = async () => {
    if (!showTxModal) return;
    setSaving(true);
    try {
      const r = await fetch("/api/credit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: showTxModal.type,
          companyId,
          consumerId: showTxModal.account.consumer.id,
          amount: txForm.amount,
          reference: txForm.reference,
          description: txForm.description,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      showToast(`${showTxModal.type.replace("_", " ")} recorded ✓`);
      setShowTxModal(null);
      load();
      if (selectedAccount?.id === showTxModal.account.id) {
        loadAccount(showTxModal.account.id);
      }
    } catch (e: any) {
      showToast(e.message, false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 p-4 sm:p-6 lg:p-8 transition-colors duration-200">
      {/* Dynamic Toast Feedback */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-5 py-3 rounded-2xl shadow-2xl text-white font-medium transition-all duration-300 backdrop-blur-md ${
            toast.ok ? "bg-emerald-600/90" : "bg-rose-600/90"
          }`}
        >
          {toast.ok ? <CheckCircleIcon className="h-5 w-5 shrink-0" /> : <XMarkIcon className="h-5 w-5 shrink-0" />}
          <span className="text-sm">{toast.msg}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="p-2.5 rounded-2xl bg-blue-600/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400">
              <CreditCardIcon className="h-6 w-6 sm:h-7 sm:w-7" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Credit Accounts</h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 pl-0 sm:pl-[52px]">
            Manage balances, credit boundaries, payment terms & transaction logs
          </p>
        </div>
        <button
          onClick={() => setShowNewModal(true)}
          className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white font-semibold text-sm transition-all shadow-lg shadow-blue-600/25 dark:shadow-blue-900/40 w-full sm:w-auto"
        >
          <PlusIcon className="h-4 w-4 stroke-[2.5]" />
          <span>Open Credit Account</span>
        </button>
      </div>

      {/* Overview Analytics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-8">
        {[
          {
            label: "Total Accounts",
            value: accounts.length,
            sub: `${accounts.filter((a) => a.status === "ACTIVE").length} active`,
            icon: UserGroupIcon,
            color: "from-blue-600 to-indigo-600",
            lightBg: "bg-blue-500/10 dark:bg-blue-500/20",
            lightText: "text-blue-600 dark:text-blue-400",
          },
          {
            label: "Total Balance Due",
            value: kes(totalOwed),
            sub: "Across all clients",
            icon: ExclamationTriangleIcon,
            color: "from-rose-600 to-amber-600",
            lightBg: "bg-rose-500/10 dark:bg-rose-500/20",
            lightText: "text-rose-600 dark:text-rose-400",
          },
          {
            label: "Active Credit Accounts",
            value: accounts.filter((a) => a.status === "ACTIVE").length,
            sub: "Operating normally",
            icon: CheckCircleIcon,
            color: "from-emerald-600 to-teal-600",
            lightBg: "bg-emerald-500/10 dark:bg-emerald-500/20",
            lightText: "text-emerald-600 dark:text-emerald-400",
          },
        ].map(({ label, value, sub, icon: Icon, lightBg, lightText }) => (
          <div
            key={label}
            className="bg-white dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden backdrop-blur-xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider mb-1">
                  {label}
                </p>
                <p className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                  {value}
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{sub}</p>
              </div>
              <div className={`p-3.5 rounded-2xl ${lightBg} ${lightText}`}>
                <Icon className="h-6 w-6 stroke-[2]" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Main List Container */}
      <div className="bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm backdrop-blur-xl overflow-hidden">
        {/* Toolbar Header */}
        <div className="p-4 border-b border-slate-200/80 dark:border-slate-800/80 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/30">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by customer name, phone, or email..."
              className="w-full bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-slate-900 dark:text-slate-100 placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all"
            />
          </div>
          <button
            onClick={load}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all flex items-center justify-center gap-2 text-xs font-semibold"
          >
            <ArrowPathIcon className={`h-4 w-4 ${loading ? "animate-spin text-blue-500" : ""}`} />
            <span className="sm:hidden">Refresh</span>
          </button>
        </div>

        {/* Loading Spinner State */}
        {loading ? (
          <div className="flex flex-col justify-center items-center py-20 text-slate-400">
            <ArrowPathIcon className="h-8 w-8 animate-spin text-blue-500 mb-3" />
            <span className="text-xs font-medium tracking-wide">Syncing account ledgers...</span>
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-900/80 text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <th className="px-6 py-4">Customer</th>
                    <th className="px-6 py-4">Credit Limit</th>
                    <th className="px-6 py-4">Balance / Available</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4">Term</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                  {filtered.map((acct) => {
                    const balance = acct.currentBalance;
                    const available = acct.creditLimit + balance;
                    const overdue = balance < 0;
                    const usagePercent = Math.min(100, Math.max(0, (Math.abs(balance) / acct.creditLimit) * 100));

                    return (
                      <tr
                        key={acct.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors group"
                      >
                        <td className="px-6 py-4">
                          <div className="font-bold text-slate-900 dark:text-white text-sm">
                            {acct.consumer.user.name}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400 text-xs flex items-center gap-1.5 mt-0.5">
                            <span>{acct.consumer.user.phone}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-slate-900 dark:text-slate-100 font-semibold text-sm">
                          {kes(acct.creditLimit)}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-baseline gap-2">
                            <span
                              className={`font-bold text-sm ${
                                overdue ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                              }`}
                            >
                              {overdue ? `-${kes(balance)}` : kes(available)}
                            </span>
                            <span className="text-slate-400 text-xs">{overdue ? "owed" : "avail"}</span>
                          </div>
                          {/* Credit Utilisation Meter */}
                          <div className="w-28 bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full mt-1.5 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                overdue ? "bg-rose-500" : usagePercent > 80 ? "bg-amber-500" : "bg-emerald-500"
                              }`}
                              style={{ width: `${usagePercent}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                              STATUS_CONFIG[acct.status]?.bg
                            } ${STATUS_CONFIG[acct.status]?.text}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${STATUS_CONFIG[acct.status]?.dot}`}
                            />
                            {acct.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-slate-600 dark:text-slate-300 text-sm">
                          {acct.paymentTermDays} days
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2 opacity-90 group-hover:opacity-100">
                            <button
                              onClick={() => loadAccount(acct.id)}
                              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all"
                            >
                              Details
                            </button>
                            <button
                              onClick={() => {
                                setShowTxModal({ account: acct, type: "REPAYMENT" });
                                setTxForm({ amount: 0, reference: "", description: "" });
                              }}
                              className="px-3 py-1.5 rounded-lg bg-blue-600/10 hover:bg-blue-600/20 text-blue-600 dark:text-blue-400 border border-blue-200/50 dark:border-blue-800/50 text-xs font-semibold transition-all"
                            >
                              Repay
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards View */}
            <div className="block md:hidden divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.map((acct) => {
                const balance = acct.currentBalance;
                const available = acct.creditLimit + balance;
                const overdue = balance < 0;
                const usagePercent = Math.min(100, Math.max(0, (Math.abs(balance) / acct.creditLimit) * 100));

                return (
                  <div key={acct.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white text-base">
                          {acct.consumer.user.name}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{acct.consumer.user.phone}</p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          STATUS_CONFIG[acct.status]?.bg
                        } ${STATUS_CONFIG[acct.status]?.text}`}
                      >
                        {acct.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl text-xs">
                      <div>
                        <span className="text-slate-400 block font-medium">Credit Limit</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{kes(acct.creditLimit)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block font-medium">Current Status</span>
                        <span
                          className={`font-bold ${
                            overdue ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                          }`}
                        >
                          {overdue ? `-${kes(balance)} owed` : `${kes(available)} avail`}
                        </span>
                      </div>
                    </div>

                    {/* Progress */}
                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${overdue ? "bg-rose-500" : usagePercent > 80 ? "bg-amber-500" : "bg-emerald-500"}`}
                        style={{ width: `${usagePercent}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        onClick={() => loadAccount(acct.id)}
                        className="flex-1 py-2 text-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold"
                      >
                        View Account
                      </button>
                      <button
                        onClick={() => {
                          setShowTxModal({ account: acct, type: "REPAYMENT" });
                          setTxForm({ amount: 0, reference: "", description: "" });
                        }}
                        className="flex-1 py-2 text-center rounded-lg bg-blue-600 text-white text-xs font-semibold"
                      >
                        Record Payment
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Empty State */}
            {filtered.length === 0 && (
              <div className="text-center py-16 px-4">
                <UserGroupIcon className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">No accounts matched</h3>
                <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1">
                  Try adjusting your search criteria or open a new credit line.
                </p>
              </div>
            )}
          </>
        )}
      </div>

      {/* Account Detail Drawer */}
      {selectedAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/60 backdrop-blur-sm transition-opacity">
          <div className="w-full sm:max-w-lg h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 overflow-y-auto shadow-2xl flex flex-col">
            {/* Drawer Header */}
            <div className="sticky top-0 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md px-6 pt-6 pb-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between z-10">
              <div>
                <h2 className="text-slate-900 dark:text-white font-extrabold text-lg">
                  {selectedAccount.consumer.user.name}
                </h2>
                <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <span className="flex items-center gap-1">
                    <PhoneIcon className="h-3 w-3" /> {selectedAccount.consumer.user.phone || "N/A"}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedAccount(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            {/* Drawer Content */}
            <div className="p-6 space-y-6 flex-1">
              {/* Account Dynamic Card */}
              <div className="bg-gradient-to-br from-blue-600 to-indigo-700 text-white rounded-2xl p-6 shadow-xl relative overflow-hidden">
                <div className="absolute right-[-20px] top-[-20px] w-32 h-32 bg-white/10 rounded-full blur-xl pointer-events-none" />

                <div className="flex justify-between items-start mb-6">
                  <div>
                    <p className="text-blue-100 text-xs font-semibold uppercase tracking-wider mb-1">
                      Outstanding Balance
                    </p>
                    <p className="text-3xl font-black tracking-tight">
                      {selectedAccount.currentBalance < 0
                        ? `-${kes(selectedAccount.currentBalance)}`
                        : kes(selectedAccount.currentBalance)}
                    </p>
                  </div>
                  <span className="bg-white/20 backdrop-blur-md px-3 py-1 rounded-full text-xs font-semibold">
                    {selectedAccount.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 border-t border-white/15 pt-4 text-xs">
                  <div>
                    <span className="text-blue-200 block">Credit Limit</span>
                    <span className="font-bold text-sm text-white">{kes(selectedAccount.creditLimit)}</span>
                  </div>
                  <div>
                    <span className="text-blue-200 block">Payment Terms</span>
                    <span className="font-bold text-sm text-white">{selectedAccount.paymentTermDays} Days</span>
                  </div>
                </div>

                {/* Quick Action Matrix */}
                <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    onClick={() => handlePrintStatement(selectedAccount)}
                    className="py-2 px-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-bold transition flex items-center justify-center gap-1 col-span-2 sm:col-span-1"
                  >
                    <PrinterIcon className="w-3.5 h-3.5" /> Statement
                  </button>
                  {["REPAYMENT", "TOP_UP", "ADJUSTMENT"].map((type) => (
                    <button
                      key={type}
                      onClick={() => {
                        setShowTxModal({ account: selectedAccount, type });
                        setTxForm({ amount: 0, reference: "", description: "" });
                      }}
                      className="py-2 px-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition text-center truncate"
                    >
                      {type === "REPAYMENT" ? "Repay" : type === "TOP_UP" ? "Top Up" : "Adjust"}
                    </button>
                  ))}
                </div>
              </div>

              {/* Transactions Log Section */}
              <div>
                <h3 className="text-slate-900 dark:text-white font-bold text-sm mb-3 flex items-center justify-between">
                  <span>Ledger Transactions</span>
                  <span className="text-xs text-slate-400 font-normal">
                    {(selectedAccount.transactions ?? []).length} recorded
                  </span>
                </h3>

                <div className="space-y-2.5">
                  {(selectedAccount.transactions ?? []).map((tx) => {
                    const isPositive = tx.amount > 0;
                    const conf = TX_CONFIG[tx.txType] ?? {
                      label: tx.txType,
                      text: "text-slate-600",
                      bg: "bg-slate-100",
                    };

                    return (
                      <div
                        key={tx.id}
                        className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3 hover:border-slate-300 dark:hover:border-slate-700 transition"
                      >
                        <div className="flex items-center gap-3">
                          <div className={`p-2 rounded-xl ${conf.bg} ${conf.text}`}>
                            {isPositive ? (
                              <ArrowDownLeftIcon className="h-4 w-4" />
                            ) : (
                              <ArrowUpRightIcon className="h-4 w-4" />
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className={`text-xs font-bold ${conf.text}`}>{conf.label}</span>
                              {tx.reference && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-mono">
                                  {tx.reference}
                                </span>
                              )}
                            </div>
                            {tx.description && (
                              <p className="text-slate-600 dark:text-slate-300 text-xs mt-0.5">{tx.description}</p>
                            )}
                            <p className="text-slate-400 text-[10px] mt-0.5">
                              {new Date(tx.createdAt).toLocaleDateString("en-KE", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <div
                              className={`font-bold text-sm ${
                                isPositive
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-rose-600 dark:text-rose-400"
                              }`}
                            >
                              {isPositive ? "+" : ""}
                              {kes(tx.amount)}
                            </div>
                            <div className="text-[10px] text-slate-400">Bal: {kes(tx.balanceAfter)}</div>
                          </div>
                          <button
                            onClick={() => handlePrintThermalSlip(selectedAccount, tx)}
                            title="Print Slip"
                            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition"
                          >
                            <PrinterIcon className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {(selectedAccount.transactions ?? []).length === 0 && (
                    <div className="text-center py-8 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                      <p className="text-slate-400 text-xs">No ledger history available for this account.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Transaction Entry Modal */}
      {showTxModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6 transition-all">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-slate-900 dark:text-white font-bold text-lg">
                Record {showTxModal.type.replace("_", " ")}
              </h2>
              <button
                onClick={() => setShowTxModal(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1.5">
                  Amount (KES)
                </label>
                <input
                  type="number"
                  min={0.01}
                  step={0.01}
                  value={txForm.amount || ""}
                  onChange={(e) => setTxForm((f) => ({ ...f, amount: parseFloat(e.target.value) || 0 }))}
                  placeholder="0.00"
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1.5">
                  Reference Code (Optional)
                </label>
                <input
                  value={txForm.reference}
                  onChange={(e) => setTxForm((f) => ({ ...f, reference: e.target.value }))}
                  placeholder="M-Pesa reference, Receipt ID..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1.5">
                  Internal Notes
                </label>
                <textarea
                  value={txForm.description}
                  onChange={(e) => setTxForm((f) => ({ ...f, description: e.target.value }))}
                  rows={2}
                  placeholder="Additional context or remarks..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 resize-none"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowTxModal(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  onClick={recordTx}
                  disabled={saving || !txForm.amount}
                  className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm transition disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25"
                >
                  {saving ? (
                    <ArrowPathIcon className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircleIcon className="h-4 w-4 stroke-[2.5]" />
                  )}
                  {saving ? "Posting..." : "Confirm & Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Credit Line Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 transition-all max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="text-slate-900 dark:text-white font-bold text-lg">Open Credit Line</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Attach credit to an existing client or onboard a new client on the fly
                </p>
              </div>
              <button
                onClick={() => {
                  setShowNewModal(false);
                  setSelectedCustomerForCredit(null);
                  setCustomerSearchQuery("");
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            {/* Mode Switcher Tabs */}
            <div className="flex p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl my-4">
              <button
                type="button"
                onClick={() => setModalMode("search")}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 ${
                  modalMode === "search"
                    ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <MagnifyingGlassIcon className="w-4 h-4" />
                Existing Client
              </button>
              <button
                type="button"
                onClick={() => setModalMode("new")}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 ${
                  modalMode === "new"
                    ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <UserPlusIcon className="w-4 h-4" />
                Add New Client
              </button>
            </div>

            {/* Tab 1: Existing Client Search */}
            {modalMode === "search" && (
              <div className="space-y-4">
                {selectedCustomerForCredit ? (
                  <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm">
                        {selectedCustomerForCredit.name?.charAt(0)?.toUpperCase() || "C"}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-slate-900 dark:text-white">
                            {selectedCustomerForCredit.name}
                          </p>
                          <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[10px] font-semibold">
                            Selected
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {selectedCustomerForCredit.phone || selectedCustomerForCredit.email || "No direct phone"}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedCustomerForCredit(null)}
                      className="text-xs text-blue-600 hover:text-blue-700 dark:text-blue-400 font-semibold px-2.5 py-1 rounded-lg border border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-900"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <div>
                    <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1.5">
                      Search Client by Name, Phone, or Email
                    </label>
                    <div className="relative">
                      <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                      <input
                        value={customerSearchQuery}
                        onChange={(e) => setCustomerSearchQuery(e.target.value)}
                        placeholder="Type client name or +254..."
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-8 py-2.5 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                      />
                      {isSearchingCustomers && (
                        <ArrowPathIcon className="w-4 h-4 text-blue-600 dark:text-blue-400 animate-spin absolute right-3 top-3" />
                      )}
                    </div>

                    {/* Autocomplete Dropdown List */}
                    <div className="mt-2 max-h-48 overflow-y-auto space-y-1 rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/60 bg-white dark:bg-slate-900 p-1">
                      {customerSearchResults.length > 0 ? (
                        customerSearchResults.map((c) => {
                          const existingAccount = accounts.find(
                            (a) => a.consumer?.id === c.consumerId || (c.phone && a.consumer?.user?.phone === c.phone)
                          );
                          return (
                            <button
                              key={c.id || c.consumerId}
                              type="button"
                              onClick={() => setSelectedCustomerForCredit(c)}
                              className="w-full p-2.5 text-left rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between transition group"
                            >
                              <div className="min-w-0 pr-2">
                                <p className="text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-blue-600 dark:group-hover:text-blue-400">
                                  {c.name}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {c.phone ? `${c.phone} ` : ""}{c.email ? `· ${c.email}` : ""}
                                </p>
                              </div>
                              {existingAccount ? (
                                <span className="text-[10px] px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold shrink-0">
                                  Has Line ({kes(existingAccount.creditLimit)})
                                </span>
                              ) : (
                                <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 opacity-0 group-hover:opacity-100 shrink-0">
                                  Select &rarr;
                                </span>
                              )}
                            </button>
                          );
                        })
                      ) : customerSearchQuery.trim().length > 1 && !isSearchingCustomers ? (
                        <div className="p-4 text-center">
                          <p className="text-xs text-slate-500 mb-2">No existing client found for "{customerSearchQuery}"</p>
                          <button
                            type="button"
                            onClick={() => {
                              const isDigits = /^[\d+ -]+$/.test(customerSearchQuery);
                              setCreateCustomerForm((prev) => ({
                                ...prev,
                                name: isDigits ? "" : customerSearchQuery,
                                phone: isDigits ? customerSearchQuery : "",
                              }));
                              setModalMode("new");
                            }}
                            className="text-xs font-bold text-blue-600 hover:underline inline-flex items-center gap-1"
                          >
                            <UserPlusIcon className="w-3.5 h-3.5" />
                            Click to add "{customerSearchQuery}" as a new client
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 dark:text-slate-500 text-center py-4">
                          Search above to choose an existing client
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Credit Limit & Terms */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1.5">
                      Credit Limit (KES)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={newForm.creditLimit}
                      onChange={(e) => setNewForm((f) => ({ ...f, creditLimit: parseFloat(e.target.value) || 0 }))}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1.5">
                      Payment Term (Days)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={newForm.paymentTermDays}
                      onChange={(e) => setNewForm((f) => ({ ...f, paymentTermDays: parseInt(e.target.value) || 30 }))}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2.5 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1.5">Notes</label>
                  <textarea
                    value={newForm.notes}
                    onChange={(e) => setNewForm((f) => ({ ...f, notes: e.target.value }))}
                    rows={2}
                    placeholder="Agreed payment terms, guarantor, or internal comments..."
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 resize-none"
                  />
                </div>
              </div>
            )}

            {/* Tab 2: New Client Creation */}
            {modalMode === "new" && (
              <div className="space-y-3.5">
                <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/40 text-xs text-blue-700 dark:text-blue-300">
                  <span className="font-bold">No user account required:</span> This will automatically provision a client identity and bind their credit account immediately.
                </div>

                <div>
                  <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1">
                    Client Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    value={createCustomerForm.name}
                    onChange={(e) => setCreateCustomerForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. John Kamau"
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1">
                      Phone Number
                    </label>
                    <input
                      value={createCustomerForm.phone}
                      onChange={(e) => setCreateCustomerForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="+254 700 000 000"
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1">
                      Email Address <span className="text-slate-400 font-normal">(optional)</span>
                    </label>
                    <input
                      value={createCustomerForm.email}
                      onChange={(e) => setCreateCustomerForm((f) => ({ ...f, email: e.target.value }))}
                      placeholder="client@example.com"
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1">
                      Credit Limit (KES)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={createCustomerForm.creditLimit}
                      onChange={(e) => setCreateCustomerForm((f) => ({ ...f, creditLimit: parseFloat(e.target.value) || 0 }))}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1">
                      Payment Term (Days)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={createCustomerForm.paymentTermDays}
                      onChange={(e) => setCreateCustomerForm((f) => ({ ...f, paymentTermDays: parseInt(e.target.value) || 30 }))}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-slate-600 dark:text-slate-300 text-xs font-bold block mb-1">Internal Notes</label>
                  <textarea
                    value={createCustomerForm.notes}
                    onChange={(e) => setCreateCustomerForm((f) => ({ ...f, notes: e.target.value }))}
                    rows={2}
                    placeholder="Address, identity info, payment guarantees..."
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 resize-none"
                  />
                </div>
              </div>
            )}

            {/* Modal Actions */}
            <div className="flex gap-3 pt-5 border-t border-slate-100 dark:border-slate-800 mt-5">
              <button
                type="button"
                onClick={() => {
                  setShowNewModal(false);
                  setSelectedCustomerForCredit(null);
                  setCustomerSearchQuery("");
                }}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={openAccount}
                disabled={
                  saving ||
                  (modalMode === "search" && !selectedCustomerForCredit) ||
                  (modalMode === "new" && !createCustomerForm.name.trim())
                }
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm transition disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25"
              >
                {saving ? (
                  <ArrowPathIcon className="h-4 w-4 animate-spin" />
                ) : (
                  <PlusIcon className="h-4 w-4 stroke-[2.5]" />
                )}
                {modalMode === "new" ? "Create & Open Line" : "Open Credit Line"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}