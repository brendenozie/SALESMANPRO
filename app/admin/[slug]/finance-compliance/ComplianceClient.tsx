"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldCheckIcon,
  PlusCircleIcon,
  ExclamationTriangleIcon,
  XMarkIcon,
  ArrowDownTrayIcon,
} from "@heroicons/react/24/solid";
import { downloadCsv } from "@/lib/finance/csvExport";

interface Obligation {
  id: string;
  title: string;
  framework: string;
  department: string;
  ownerName?: string | null;
  dueDate: string;
  status: string;
  riskSeverity: string;
  financialExposure: number;
  evidenceUrl?: string | null;
}

export default function ComplianceClient({
  companyId,
  currency = "KES",
}: {
  companyId: string;
  currency?: string;
}) {
  const [obligations, setObligations] = useState<Obligation[]>([]);
  const [overdueCount, setOverdueCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: "",
    framework: "Kenya DPA 2019",
    department: "Legal & Compliance",
    ownerName: "",
    dueDate: "",
    riskSeverity: "MEDIUM",
    financialExposure: "0",
    evidenceUrl: "",
  });

  const fetchObligations = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({
        companyId,
        page: String(page),
        limit: "20",
        status: statusFilter,
      });
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/admin/finance-compliance?${params.toString()}`, {
        credentials: "include",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.message || "Failed to load compliance obligations");
      }
      setObligations(json.data?.obligations || []);
      setOverdueCount(json.data?.overdueCount || 0);
      setTotalPages(json.data?.meta?.totalPages || 1);
      setTotalCount(json.data?.meta?.total ?? (json.data?.obligations?.length || 0));
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to load compliance obligations");
    } finally {
      setLoading(false);
    }
  }, [companyId, page, statusFilter, search]);

  useEffect(() => {
    fetchObligations();
  }, [fetchObligations]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/admin/finance-compliance`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, companyId }),
    });
    if (res.ok) {
      setShowModal(false);
      setForm({
        title: "",
        framework: "Kenya DPA 2019",
        department: "Legal & Compliance",
        ownerName: "",
        dueDate: "",
        riskSeverity: "MEDIUM",
        financialExposure: "0",
        evidenceUrl: "",
      });
      fetchObligations();
    }
  };

  const handleMarkCompliant = async (id: string) => {
    await fetch(`/api/admin/finance-compliance`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyId, id, status: "COMPLIANT" }),
    });
    fetchObligations();
  };

  const handleExportCsv = () => {
    downloadCsv(
      `compliance-register-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Title", "Framework", "Department", "Owner", "Due Date", "Risk Severity", "Financial Exposure", "Status"],
      obligations.map((o) => [
        o.title,
        o.framework,
        o.department,
        o.ownerName || "",
        new Date(o.dueDate).toISOString().slice(0, 10),
        o.riskSeverity,
        o.financialExposure,
        o.status,
      ])
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-900 text-slate-900 dark:text-white p-6 md:p-10">
      <div className="max-w-screen-xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold flex items-center gap-3">
              <ShieldCheckIcon className="w-8 h-8 text-emerald-400" />
              Compliance &amp; Risk Register
            </h1>
            <p className="text-slate-500 dark:text-gray-400 text-sm mt-1">
              Track regulatory obligations (Kenya DPA 2019, KRA/eTIMS, Companies Act, AML/CFT) and risk exposure.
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
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm"
            >
              <PlusCircleIcon className="w-5 h-5" />
              Add Obligation
            </button>
          </div>
        </div>

        {overdueCount > 0 && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-500/40 flex items-center gap-3 text-rose-900 dark:text-rose-200 text-sm">
            <ExclamationTriangleIcon className="w-5 h-5 text-rose-400 shrink-0" />
            <span>
              <strong>{overdueCount}</strong> compliance obligation(s) past due.
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-900/40 border border-rose-200 dark:border-rose-500/40 text-rose-900 dark:text-rose-200 text-sm">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2 flex-wrap">
            {["ALL", "PENDING", "IN_REVIEW", "COMPLIANT", "OVERDUE"].map((st) => (
              <button
                key={st}
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                  statusFilter === st
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white dark:bg-gray-800 text-slate-600 dark:text-gray-400 border-slate-200 dark:border-gray-700"
                }`}
              >
                {st.replace("_", " ")}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search obligation, framework, owner..."
            className="w-full sm:w-72 bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white"
          />
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-slate-200 dark:border-gray-700 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-gray-700 text-slate-500 dark:text-gray-400 text-xs uppercase">
                <th className="p-4 text-left">Obligation</th>
                <th className="p-4 text-left">Framework</th>
                <th className="p-4 text-left">Risk &amp; Exposure</th>
                <th className="p-4 text-left">Due Date</th>
                <th className="p-4 text-left">Status</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500 dark:text-gray-400">
                    Loading compliance register...
                  </td>
                </tr>
              ) : obligations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500 dark:text-gray-400">
                    No compliance obligations recorded yet.
                  </td>
                </tr>
              ) : (
                obligations.map((o) => (
                  <tr key={o.id} className="border-b border-gray-700/60 hover:bg-gray-700/30">
                    <td className="p-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{o.title}</div>
                      <div className="text-xs text-slate-500 dark:text-gray-400">
                        {o.department} {o.ownerName ? `• Owner: ${o.ownerName}` : ""}
                      </div>
                    </td>
                    <td className="p-4 text-xs text-slate-700 dark:text-gray-300">{o.framework}</td>
                    <td className="p-4 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold ${o.riskSeverity === "CRITICAL" || o.riskSeverity === "HIGH"
                            ? "bg-rose-500/20 text-rose-300"
                            : "bg-amber-500/20 text-amber-300"
                          }`}
                      >
                        {o.riskSeverity}
                      </span>
                      {o.financialExposure > 0 && (
                        <div className="text-slate-500 dark:text-gray-400 mt-1 font-mono">
                          {currency} {o.financialExposure.toLocaleString()}
                        </div>
                      )}
                    </td>
                    <td className="p-4 text-xs text-slate-700 dark:text-gray-300">
                      {new Date(o.dueDate).toLocaleDateString()}
                    </td>
                    <td className="p-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold ${o.status === "COMPLIANT"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-slate-100 dark:bg-gray-700 text-slate-800 dark:text-gray-200"
                          }`}
                      >
                        {o.status}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      {o.status !== "COMPLIANT" && (
                        <button
                          onClick={() => handleMarkCompliant(o.id)}
                          className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                        >
                          Mark Compliant
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-gray-400">
          <span>
            Showing page {page} of {totalPages} ({totalCount} total)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 disabled:opacity-40 font-semibold"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 disabled:opacity-40 font-semibold"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-2xl max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-bold">Add Compliance Obligation</h2>
              <button type="button" onClick={() => setShowModal(false)}>
                <XMarkIcon className="w-6 h-6 text-slate-500 dark:text-gray-400" />
              </button>
            </div>
            <input
              placeholder="Obligation Title"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={form.framework}
                onChange={(e) => setForm({ ...form, framework: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              >
                <option value="Kenya DPA 2019">Kenya DPA 2019</option>
                <option value="KRA / eTIMS">KRA / eTIMS</option>
                <option value="Companies Act">Companies Act</option>
                <option value="AML / CFT">AML / CFT</option>
                <option value="Sector Regulation">Sector Regulation</option>
                <option value="Internal Policy">Internal Policy</option>
              </select>
              <select
                value={form.riskSeverity}
                onChange={(e) => setForm({ ...form, riskSeverity: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                required
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              />
              <input
                type="number"
                step="0.01"
                placeholder={`Financial Exposure (${currency})`}
                value={form.financialExposure}
                onChange={(e) => setForm({ ...form, financialExposure: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-sm"
              />
            </div>
            <input
              placeholder="Responsible Owner Name"
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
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
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-bold"
              >
                Save Obligation
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
