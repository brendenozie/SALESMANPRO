"use client";

import React, { useState, useEffect, useCallback } from "react";
import { downloadCsv } from "@/lib/finance/csvExport";

interface Account {
  id: string;
  code: string;
  name: string;
  type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
  category?: string | null;
  openingBalance: number;
  isActive: boolean;
}

interface JournalLine {
  id?: string;
  accountId: string;
  description?: string;
  debit: number;
  credit: number;
  account?: { id: string; code: string; name: string; type: string };
}

interface JournalEntry {
  id: string;
  entryNumber: string;
  date: string;
  description: string;
  reference?: string | null;
  status: "DRAFT" | "POSTED" | "REVERSED";
  lines: JournalLine[];
}

interface TrialBalanceRow {
  accountId: string;
  code: string;
  name: string;
  type: string;
  debitBalance: number;
  creditBalance: number;
}

interface BudgetItem {
  id: string;
  name: string;
  category: string;
  department: string;
  period: string;
  startDate: string;
  endDate: string;
  allocatedAmount: number;
  actualSpent: number;
  remaining: number;
  utilizationPct: number;
  alertState: "ON_TRACK" | "APPROACHING_LIMIT" | "OVER_BUDGET";
}

export function AccountingTab({
  companyId,
  currency,
}: {
  companyId: string;
  currency: string;
}) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [journals, setJournals] = useState<JournalEntry[]>([]);
  const [trialBalance, setTrialBalance] = useState<{
    rows: TrialBalanceRow[];
    totalDebit: number;
    totalCredit: number;
    isBalanced: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // New Account form
  const [newAcc, setNewAcc] = useState({
    code: "",
    name: "",
    type: "EXPENSE",
    category: "",
    openingBalance: "0",
  });

  // New Journal Entry form
  const [journalDesc, setJournalDesc] = useState("");
  const [journalRef, setJournalRef] = useState("");
  const [lines, setLines] = useState<{ accountId: string; description: string; debit: string; credit: string }[]>([
    { accountId: "", description: "", debit: "", credit: "" },
    { accountId: "", description: "", debit: "", credit: "" },
  ]);

  const cardBg = "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100";
  const inputBg = "bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white";
  const muted = "text-slate-500 dark:text-slate-400";

  const loadData = useCallback(async (seedDefaults = false) => {
    setLoading(true);
    setError(null);
    try {
      const [accRes, jeRes] = await Promise.all([
        fetch(`/api/admin/finance/accounts?companyId=${companyId}${seedDefaults ? "&seedDefaults=true" : ""}`, {
          credentials: "include",
        }),
        fetch(`/api/admin/finance/journals?companyId=${companyId}`, {
          credentials: "include",
        }),
      ]);
      const accJson = await accRes.json();
      const jeJson = await jeRes.json();
      if (accJson.success) setAccounts(accJson.data?.accounts || []);
      if (jeJson.success) {
        setJournals(jeJson.data?.journals || []);
        setTrialBalance(jeJson.data?.trialBalance || null);
      }
    } catch (e: any) {
      setError(e?.message || "Failed to load accounting records");
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/admin/finance/accounts`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...newAcc, companyId }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.message || json.error || "Failed to create account");
      return;
    }
    setNewAcc({ code: "", name: "", type: "EXPENSE", category: "", openingBalance: "0" });
    setMessage("Account added to Chart of Accounts.");
    loadData(false);
  };

  const totalDebit = lines.reduce((s, l) => s + (parseFloat(l.debit) || 0), 0);
  const totalCredit = lines.reduce((s, l) => s + (parseFloat(l.credit) || 0), 0);
  const isBalanced = totalDebit > 0 && Math.abs(totalDebit - totalCredit) <= 0.01;

  const handleCreateJournal = async (postImmediately: boolean) => {
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/admin/finance/journals`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companyId,
        description: journalDesc,
        reference: journalRef,
        postImmediately,
        lines: lines.map((l) => ({
          accountId: l.accountId,
          description: l.description,
          debit: parseFloat(l.debit) || 0,
          credit: parseFloat(l.credit) || 0,
        })),
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.message || json.error || "Failed to save journal entry");
      return;
    }
    setJournalDesc("");
    setJournalRef("");
    setLines([
      { accountId: "", description: "", debit: "", credit: "" },
      { accountId: "", description: "", debit: "", credit: "" },
    ]);
    setMessage(postImmediately ? "Journal entry posted to General Ledger." : "Draft journal saved.");
    loadData(false);
  };

  const handleReverse = async (journalEntryId: string) => {
    setError(null);
    const res = await fetch(`/api/admin/finance/journals`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId, action: "REVERSE", journalEntryId }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json.message || "Failed to reverse journal");
      return;
    }
    setMessage("Controlled reversal entry posted.");
    loadData(false);
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-400 text-xs font-semibold">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-semibold">
          {message}
        </div>
      )}

      {/* Chart of Accounts */}
      <div className={`rounded-2xl p-6 border space-y-4 ${cardBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-black">Chart of Accounts</h2>
            <p className={`text-xs ${muted}`}>
              Standardized Asset, Liability, Equity, Revenue, and Expense accounts
            </p>
          </div>
          {accounts.length === 0 && (
            <button
              type="button"
              onClick={() => loadData(true)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
            >
              Seed Standard Accounts
            </button>
          )}
        </div>

        <form onSubmit={handleCreateAccount} className="grid grid-cols-1 md:grid-cols-6 gap-2">
          <input
            placeholder="Code (e.g. 5300)"
            value={newAcc.code}
            onChange={(e) => setNewAcc({ ...newAcc, code: e.target.value })}
            required
            className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
          />
          <input
            placeholder="Account Name"
            value={newAcc.name}
            onChange={(e) => setNewAcc({ ...newAcc, name: e.target.value })}
            required
            className={`px-3 py-2 rounded-xl border text-xs md:col-span-2 ${inputBg}`}
          />
          <select
            value={newAcc.type}
            onChange={(e) => setNewAcc({ ...newAcc, type: e.target.value })}
            className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
          >
            <option value="ASSET">ASSET</option>
            <option value="LIABILITY">LIABILITY</option>
            <option value="EQUITY">EQUITY</option>
            <option value="REVENUE">REVENUE</option>
            <option value="EXPENSE">EXPENSE</option>
          </select>
          <input
            placeholder="Opening Balance"
            type="number"
            step="0.01"
            value={newAcc.openingBalance}
            onChange={(e) => setNewAcc({ ...newAcc, openingBalance: e.target.value })}
            className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-bold"
          >
            + Add Account
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className={`border-b border-slate-200 dark:border-slate-800 ${muted}`}>
                <th className="py-2 text-left">Code</th>
                <th className="py-2 text-left">Account</th>
                <th className="py-2 text-left">Type</th>
                <th className="py-2 text-right">Opening ({currency})</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-4 text-center">Loading accounts...</td>
                </tr>
              ) : (
                accounts.map((a) => (
                  <tr key={a.id} className={`border-b border-slate-100 dark:border-slate-800/60`}>
                    <td className="py-2 font-mono font-bold">{a.code}</td>
                    <td className="py-2 font-medium">{a.name}</td>
                    <td className="py-2">{a.type}</td>
                    <td className="py-2 text-right font-mono">{Number(a.openingBalance || 0).toLocaleString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Double-Entry Journal Entry Builder */}
      <div className={`rounded-2xl p-6 border space-y-4 ${cardBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-black">Double-Entry Journal</h2>
            <p className={`text-xs ${muted}`}>
              Every posted journal must balance (Debits = Credits)
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${isBalanced ? "bg-emerald-500/20 text-emerald-400" : "bg-amber-500/20 text-amber-400"
              }`}
          >
            Dr {totalDebit.toFixed(2)} / Cr {totalCredit.toFixed(2)} {isBalanced ? "• BALANCED" : "• UNBALANCED"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            placeholder="Journal Description (e.g. Client retainer receipt)"
            value={journalDesc}
            onChange={(e) => setJournalDesc(e.target.value)}
            className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
          />
          <input
            placeholder="Reference (optional, e.g. INV-1024)"
            value={journalRef}
            onChange={(e) => setJournalRef(e.target.value)}
            className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
          />
        </div>

        <div className="space-y-2">
          {lines.map((line, idx) => (
            <div key={idx} className="grid grid-cols-1 md:grid-cols-5 gap-2">
              <select
                value={line.accountId}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx].accountId = e.target.value;
                  setLines(next);
                }}
                className={`px-3 py-2 rounded-xl border text-xs md:col-span-2 ${inputBg}`}
              >
                <option value="">Select Account...</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name} ({a.type})
                  </option>
                ))}
              </select>
              <input
                placeholder="Line memo"
                value={line.description}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx].description = e.target.value;
                  setLines(next);
                }}
                className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
              />
              <input
                type="number"
                step="0.01"
                placeholder="Debit"
                value={line.debit}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx].debit = e.target.value;
                  if (e.target.value) next[idx].credit = "";
                  setLines(next);
                }}
                className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
              />
              <input
                type="number"
                step="0.01"
                placeholder="Credit"
                value={line.credit}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx].credit = e.target.value;
                  if (e.target.value) next[idx].debit = "";
                  setLines(next);
                }}
                className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
              />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setLines([...lines, { accountId: "", description: "", debit: "", credit: "" }])}
            className="px-3 py-2 rounded-xl border border-slate-500/30 text-xs font-semibold"
          >
            + Add Line
          </button>
          <button
            type="button"
            disabled={!isBalanced || !journalDesc}
            onClick={() => handleCreateJournal(false)}
            className="px-4 py-2 rounded-xl bg-slate-700 text-white text-xs font-bold disabled:opacity-40"
          >
            Save Draft
          </button>
          <button
            type="button"
            disabled={!isBalanced || !journalDesc}
            onClick={() => handleCreateJournal(true)}
            className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-40"
          >
            Post Journal Entry
          </button>
        </div>

        {/* Recent Journals */}
        {journals.length > 0 && (
          <div className="pt-4 border-t border-slate-500/20 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">General Ledger Entries</h3>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    `general-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
                    ["Entry #", "Date", "Description", "Reference", "Status"],
                    journals.map((j) => [
                      j.entryNumber,
                      new Date(j.date).toISOString().slice(0, 10),
                      j.description,
                      j.reference || "",
                      j.status,
                    ])
                  )
                }
                className="px-3 py-1 rounded-lg border border-slate-500/30 text-xs font-semibold"
              >
                Export GL CSV
              </button>
            </div>
            {journals.slice(0, 10).map((j) => (
              <div
                key={j.id}
                className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40`}
              >
                <div>
                  <span className="font-mono font-bold">{j.entryNumber}</span> — {j.description}
                  <div className={muted}>
                    {new Date(j.date).toLocaleDateString()} • Status: <strong>{j.status}</strong>
                  </div>
                </div>
                {j.status === "POSTED" && (
                  <button
                    type="button"
                    onClick={() => handleReverse(j.id)}
                    className="px-3 py-1 rounded-lg bg-amber-500/20 text-amber-400 font-semibold hover:bg-amber-500/30"
                  >
                    Reverse Entry
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Trial Balance */}
      {trialBalance && (
        <div className={`rounded-2xl p-6 border space-y-4 ${cardBg}`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-black">Trial Balance</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      `trial-balance-${new Date().toISOString().slice(0, 10)}.csv`,
                      ["Code", "Account", "Type", `Debit (${currency})`, `Credit (${currency})`],
                      trialBalance.rows.map((r) => [r.code, r.name, r.type, r.debitBalance, r.creditBalance])
                    )
                  }
                  className="px-3 py-1 rounded-lg border border-slate-500/30 text-xs font-semibold"
                >
                  Export CSV
                </button>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${trialBalance.isBalanced ? "bg-emerald-500/20 text-emerald-400" : "bg-rose-500/20 text-rose-400"
                    }`}
                >
                  {trialBalance.isBalanced ? "BALANCED" : "OUT OF BALANCE"}
                </span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className={`border-b border-slate-200 dark:border-slate-800 ${muted}`}>
                    <th className="py-2 text-left">Code</th>
                    <th className="py-2 text-left">Account</th>
                    <th className="py-2 text-right">Debit ({currency})</th>
                    <th className="py-2 text-right">Credit ({currency})</th>
                  </tr>
                </thead>
                <tbody>
                  {trialBalance.rows.map((r) => (
                    <tr key={r.accountId} className={`border-b border-slate-100 dark:border-slate-800/60`}>
                      <td className="py-2 font-mono">{r.code}</td>
                      <td className="py-2">{r.name}</td>
                      <td className="py-2 text-right font-mono">{Number(r.debitBalance || 0) > 0 ? Number(r.debitBalance).toLocaleString() : "—"}</td>
                      <td className="py-2 text-right font-mono">{Number(r.creditBalance || 0) > 0 ? Number(r.creditBalance).toLocaleString() : "—"}</td>
                    </tr>
                  ))}
                  <tr className="font-black">
                    <td colSpan={2} className="py-3">Total</td>
                    <td className="py-3 text-right font-mono">{Number(trialBalance.totalDebit || 0).toLocaleString()}</td>
                    <td className="py-3 text-right font-mono">{Number(trialBalance.totalCredit || 0).toLocaleString()}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
      )}
        </div>
      );
}

export function BudgetsTab({
  companyId,
  currency,
}: {
  companyId: string;
  currency: string;
}) {
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
      const [loading, setLoading] = useState(true);
      const [form, setForm] = useState({
        name: "",
      category: "Operations",
      department: "General",
      period: new Date().toISOString().slice(0, 7),
      startDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10),
      endDate: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().slice(0, 10),
      allocatedAmount: "",
      alertThresholdPct: "80",
  });

      const cardBg = "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100";
      const inputBg = "bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white";
      const muted = "text-slate-500 dark:text-slate-400";

  const loadBudgets = useCallback(async () => {
        setLoading(true);
      try {
      const res = await fetch(`/api/admin/finance/budgets?companyId=${companyId}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (json.success) setBudgets(json.data?.budgets || []);
    } finally {
        setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
        loadBudgets();
  }, [loadBudgets]);

  const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
      const res = await fetch(`/api/admin/finance/budgets`, {
        method: "POST",
      credentials: "include",
      headers: {"Content-Type": "application/json" },
      body: JSON.stringify({...form, companyId}),
    });
      if (res.ok) {
        setForm({ ...form, name: "", allocatedAmount: "" });
      loadBudgets();
    }
  };

      return (
      <div className={`rounded-2xl p-6 border space-y-6 ${cardBg}`}>
        <div>
          <h2 className="text-xl font-black">Budgets &amp; Expenditure Controls</h2>
          <p className={`text-xs ${muted}`}>
            Track planned allocations against approved/paid expenses with automated threshold alerts
          </p>
        </div>

        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-6 gap-2">
          <input
            placeholder="Budget Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
            className={`px-3 py-2 rounded-xl border text-xs md:col-span-2 ${inputBg}`}
          />
          <input
            placeholder="Expense Category (or All)"
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            required
            className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
          />
          <input
            type="date"
            value={form.startDate}
            onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            required
            className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
          />
          <input
            type="number"
            step="0.01"
            placeholder={`Amount (${currency})`}
            value={form.allocatedAmount}
            onChange={(e) => setForm({ ...form, allocatedAmount: e.target.value })}
            required
            className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
          >
            + Create Budget
          </button>
        </form>

        {loading ? (
          <p className={`text-xs ${muted}`}>Loading budgets...</p>
        ) : budgets.length === 0 ? (
          <p className={`text-xs ${muted}`}>No budgets configured yet.</p>
        ) : (
          <div className="space-y-3">
            {budgets.map((b) => {
              const barColor =
                b.alertState === "OVER_BUDGET"
                  ? "bg-rose-500"
                  : b.alertState === "APPROACHING_LIMIT"
                    ? "bg-amber-500"
                    : "bg-emerald-500";
              return (
                <div
                  key={b.id}
                  className={`p-4 rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div>
                      <div className="font-bold text-sm">{b.name}</div>
                      <div className={`text-xs ${muted}`}>
                        Category: {b.category} • Period: {b.period}
                      </div>
                    </div>
                    <div className="text-right text-xs">
                      <div className="font-mono font-bold">
                        {currency} {Number(b.actualSpent || 0).toLocaleString()} / {Number(b.allocatedAmount || 0).toLocaleString()} ({b.utilizationPct ?? 0}%)
                      </div>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${b.alertState === "OVER_BUDGET"
                            ? "bg-rose-500/20 text-rose-400"
                            : b.alertState === "APPROACHING_LIMIT"
                              ? "bg-amber-500/20 text-amber-400"
                              : "bg-emerald-500/20 text-emerald-400"
                          }`}
                      >
                        {b.alertState.replace("_", " ")}
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-700/30 overflow-hidden">
                    <div
                      className={`h-full ${barColor}`}
                      style={{ width: `${Math.min(100, b.utilizationPct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      );
}

export function RetainersTab({
  companyId,
  currency,
}: {
  companyId: string;
  currency: string;
}) {
  const [retainers, setRetainers] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [totalTrust, setTotalTrust] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [form, setForm] = useState({
    clientId: "",
    action: "DEPOSIT" as "DEPOSIT" | "DRAW_DOWN" | "REFUND",
    amount: "",
    reference: "",
    description: "",
  });

  const cardBg = "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100";
  const inputBg = "bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white";
  const muted = "text-slate-500 dark:text-slate-400";

  const loadRetainers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/finance/retainers?companyId=${companyId}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.message || "Failed to load retainers");
      setRetainers(json.data?.retainers || []);
      setTransactions(json.data?.transactions || []);
      setClients(json.data?.clients || []);
      setTotalTrust(json.data?.totalTrustLiability || 0);
    } catch (err: any) {
      setError(err?.message || "Failed to load retainers");
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadRetainers();
  }, [loadRetainers]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/admin/finance/retainers?companyId=${companyId}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json?.message || "Failed to record retainer movement");
      return;
    }
    setMessage("Trust retainer transaction recorded & posted to General Ledger.");
    setForm({ ...form, amount: "", reference: "", description: "" });
    loadRetainers();
  };

  return (
    <div className={`rounded-2xl p-6 border space-y-6 ${cardBg}`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black">Client Retainers &amp; Trust (IOLTA / Escrow)</h2>
          <p className={`text-xs mt-0.5 ${muted}`}>
            Client trust deposits are held as Liabilities (2100) and recognized as Revenue (4000) only on draw-down.
          </p>
        </div>
        <div className="px-4 py-2 rounded-xl bg-blue-500/10 border border-blue-500/20 text-right">
          <div className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-400">Total Trust Liability</div>
          <div className="text-lg font-black text-blue-600 dark:text-blue-400">
            {currency} {Number(totalTrust || 0).toLocaleString()}
          </div>
        </div>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">{error}</div>}
      {message && <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs font-semibold">{message}</div>}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
        <select
          required
          value={form.clientId}
          onChange={(e) => setForm({ ...form, clientId: e.target.value })}
          className={`px-3 py-2 rounded-xl border text-xs md:col-span-2 ${inputBg}`}
        >
          <option value="">Select Client...</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select
          value={form.action}
          onChange={(e) => setForm({ ...form, action: e.target.value as any })}
          className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
        >
          <option value="DEPOSIT">Deposit to Trust</option>
          <option value="DRAW_DOWN">Draw Down (Recognize Fee)</option>
          <option value="REFUND">Refund Trust Balance</option>
        </select>
        <input
          type="number"
          step="0.01"
          min="1"
          required
          placeholder="Amount"
          value={form.amount}
          onChange={(e) => setForm({ ...form, amount: e.target.value })}
          className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
        />
        <input
          placeholder="Reference / Receipt #"
          value={form.reference}
          onChange={(e) => setForm({ ...form, reference: e.target.value })}
          className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
        />
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
        >
          Post Trust Entry
        </button>
      </form>

      {loading ? (
        <div className={`text-xs py-6 text-center ${muted}`}>Loading trust balances...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="overflow-x-auto">
            <h3 className="text-sm font-bold mb-2">Client Trust Balances</h3>
            <table className="w-full text-xs">
              <thead>
                <tr className={`border-b border-slate-200 dark:border-slate-800 ${muted}`}>
                  <th className="py-2 text-left">Client</th>
                  <th className="py-2 text-right">Deposited</th>
                  <th className="py-2 text-right">Drawn</th>
                  <th className="py-2 text-right">Trust Balance</th>
                </tr>
              </thead>
              <tbody>
                {retainers.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-2 font-semibold">{r.clientName}</td>
                    <td className="py-2 text-right font-mono">{currency} {Number(r.totalDeposited || 0).toLocaleString()}</td>
                    <td className="py-2 text-right font-mono">{currency} {Number(r.totalDrawn || 0).toLocaleString()}</td>
                    <td className="py-2 text-right font-mono font-bold text-blue-600 dark:text-blue-400">
                      {currency} {Number(r.balance || 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h3 className="text-sm font-bold mb-2">Recent Trust Ledger Movements</h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {transactions.slice(0, 10).map((tx) => (
                <div key={tx.id} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex justify-between">
                  <div>
                    <div className="font-semibold">{tx.clientName} • {tx.type.replace("_", " ")}</div>
                    <div className={muted}>{tx.reference || tx.description}</div>
                  </div>
                  <div className="font-mono font-bold">
                    {currency} {Number(tx.amount || 0).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ReconciliationTab({
  companyId,
  currency,
}: {
  companyId: string;
  currency: string;
}) {
  const [lines, setLines] = useState<any[]>([]);
  const [unreconciledCount, setUnreconciledCount] = useState(0);
  const [csvText, setCsvText] = useState("");
  const [channel, setChannel] = useState<"BANK" | "MPESA" | "CASH">("BANK");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cardBg = "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100";
  const inputBg = "bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white";
  const muted = "text-slate-500 dark:text-slate-400";

  const loadLines = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/finance/reconciliation?companyId=${companyId}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setLines(json.data?.lines || []);
        setUnreconciledCount(json.data?.unreconciledCount || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadLines();
  }, [loadLines]);

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const rows = csvText
      .split(/\r?\n/)
      .map((r) => r.trim())
      .filter(Boolean)
      .map((row) => {
        const [statementDate, description, reference, amountStr, directionRaw] = row.split(",").map((c) => c.trim());
        const num = parseFloat(amountStr || "0");
        const direction = (directionRaw || "").toUpperCase() === "DEBIT" || num < 0 ? "DEBIT" : "CREDIT";
        return {
          statementDate: statementDate || new Date().toISOString().slice(0, 10),
          description: description || "Statement entry",
          reference: reference || "",
          amount: Math.abs(num),
          direction,
        };
      })
      .filter((l) => l.amount > 0);

    if (rows.length === 0) {
      setError("Paste CSV lines in format: YYYY-MM-DD, Description, Reference, Amount, CREDIT|DEBIT");
      return;
    }

    const res = await fetch(`/api/admin/finance/reconciliation?companyId=${companyId}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "IMPORT", channel, lines: rows }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      setError(json?.message || "Failed to import statement");
      return;
    }
    setMessage(json.message);
    setCsvText("");
    loadLines();
  };

  const handleIgnore = async (lineId: string) => {
    await fetch(`/api/admin/finance/reconciliation?companyId=${companyId}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "IGNORE", lineId }),
    });
    loadLines();
  };

  return (
    <div className={`rounded-2xl p-6 border space-y-6 ${cardBg}`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black">Bank &amp; M-Pesa Statement Reconciliation</h2>
          <p className={`text-xs mt-0.5 ${muted}`}>
            Import CSV statement lines to auto-match against Invoices, Billing Transactions, Expenses, and Supplier Payments.
          </p>
        </div>
        <span className={`px-3 py-1 rounded-full text-xs font-bold ${
          unreconciledCount > 0 ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
        }`}>
          {unreconciledCount} Unreconciled Line(s)
        </span>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">{error}</div>}
      {message && <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs font-semibold">{message}</div>}

      <form onSubmit={handleImportCsv} className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value as any)}
            className={`px-3 py-2 rounded-xl border text-xs ${inputBg}`}
          >
            <option value="BANK">Bank Statement</option>
            <option value="MPESA">M-Pesa Paybill / Till</option>
            <option value="CASH">Cash Register</option>
          </select>
          <span className={`text-xs ${muted}`}>Format per line: YYYY-MM-DD, Description, Reference, Amount, CREDIT|DEBIT</span>
        </div>
        <textarea
          rows={3}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder="2026-12-01, Client Retainer Wire, INV-1024, 25000, CREDIT"
          className={`w-full px-3 py-2 rounded-xl border text-xs font-mono ${inputBg}`}
        />
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
        >
          Import &amp; Auto-Match
        </button>
      </form>

      {loading ? (
        <div className={`text-xs py-6 text-center ${muted}`}>Loading statement lines...</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className={`border-b border-slate-200 dark:border-slate-800 ${muted}`}>
                <th className="py-2 text-left">Date</th>
                <th className="py-2 text-left">Channel</th>
                <th className="py-2 text-left">Description &amp; Ref</th>
                <th className="py-2 text-right">Amount</th>
                <th className="py-2 text-left pl-4">Status</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 dark:border-slate-800/60">
                  <td className="py-2">{new Date(l.statementDate).toLocaleDateString()}</td>
                  <td className="py-2 font-mono">{l.channel}</td>
                  <td className="py-2">
                    <div className="font-semibold">{l.description}</div>
                    {l.reference && <div className={muted}>Ref: {l.reference}</div>}
                  </td>
                  <td className={`py-2 text-right font-mono font-bold ${l.direction === "CREDIT" ? "text-emerald-500" : "text-rose-500"}`}>
                    {l.direction === "CREDIT" ? "+" : "-"}{currency} {Number(l.amount || 0).toLocaleString()}
                  </td>
                  <td className="py-2 pl-4">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      l.status === "MATCHED"
                        ? "bg-emerald-500/15 text-emerald-500"
                        : l.status === "IGNORED"
                          ? "bg-slate-500/15 text-slate-400"
                          : "bg-amber-500/15 text-amber-500"
                    }`}>
                      {l.status} {l.matchedResourceType ? `(${l.matchedResourceType})` : ""}
                    </span>
                  </td>
                  <td className="py-2 text-right">
                    {l.status === "UNRECONCILED" && (
                      <button
                        type="button"
                        onClick={() => handleIgnore(l.id)}
                        className="text-slate-500 hover:underline font-semibold"
                      >
                        Ignore
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
