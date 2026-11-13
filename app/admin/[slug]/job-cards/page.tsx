"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import {
  WrenchScrewdriverIcon,
  PlusIcon,
  ArrowPathIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";

const STAGES = [
  "INTAKE",
  "INSPECTION",
  "IN_PROGRESS",
  "QUOTE_SENT",
  "APPROVED",
  "QA",
  "READY_FOR_COLLECTION",
  "COMPLETED",
  "CANCELLED",
];

const VERTICALS = [
  "GENERAL_APPOINTMENT",
  "DRYCLEANING_LAUNDRY",
  "REPAIR_WORKSHOP",
  "FIELD_HOME_SERVICE",
  "CONSULTING_PROJECT",
];

export default function AdminJobCardsPage() {
  const params = useParams();
  const slug = String(params?.slug || "");
  const [jobCards, setJobCards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const [form, setForm] = useState({
    customerName: "",
    customerPhone: "",
    vertical: "DRYCLEANING_LAUNDRY",
    summary: "",
    estimatedAmount: "",
  });

  const fetchJobCards = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/services/jobcards`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load job cards");
      setJobCards(data.data || data.jobCards || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchJobCards();
  }, [fetchJobCards]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const res = await fetch("/api/services/jobcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: form.customerName,
          customerPhone: form.customerPhone,
          vertical: form.vertical,
          intakeNotes: form.summary,
          estimatedAmount: form.estimatedAmount ? Number(form.estimatedAmount) : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create job card");
      setShowCreate(false);
      setForm({
        customerName: "",
        customerPhone: "",
        vertical: "DRYCLEANING_LAUNDRY",
        summary: "",
        estimatedAmount: "",
      });
      await fetchJobCards();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleStageChange = async (jobCardId: string, stage: string) => {
    setError("");
    try {
      const res = await fetch("/api/services/jobcards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobCardId, stage }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update stage");
      await fetchJobCards();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <WrenchScrewdriverIcon className="w-7 h-7 text-indigo-600" />
            Service Work Orders & Job Cards
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Track item intake, workshop diagnostics, quotes, QA, and customer collection for {slug}.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={fetchJobCards}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 text-sm font-medium hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800"
          >
            <ArrowPathIcon className="w-4 h-4" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
          >
            <PlusIcon className="w-4 h-4" />
            New Job Card
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="p-5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 space-y-4"
        >
          <h2 className="font-semibold text-gray-900 dark:text-white">Create Work Order / Intake Ticket</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <input
              required
              placeholder="Customer Name"
              value={form.customerName}
              onChange={(e) => setForm({ ...form, customerName: e.target.value })}
              className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-sm"
            />
            <input
              required
              placeholder="Customer Phone"
              value={form.customerPhone}
              onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
              className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-sm"
            />
            <select
              value={form.vertical}
              onChange={(e) => setForm({ ...form, vertical: e.target.value })}
              className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-sm"
            >
              {VERTICALS.map((v) => (
                <option key={v} value={v}>
                  {v.replace(/_/g, " ")}
                </option>
              ))}
            </select>
            <input
              type="number"
              placeholder="Estimated Amount (KES)"
              value={form.estimatedAmount}
              onChange={(e) => setForm({ ...form, estimatedAmount: e.target.value })}
              className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-sm"
            />
          </div>
          <textarea
            placeholder="Intake notes, item/garment/vehicle condition, or scope of work..."
            value={form.summary}
            onChange={(e) => setForm({ ...form, summary: e.target.value })}
            rows={2}
            className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 rounded-lg border border-gray-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              Create Job Card
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-12 text-center text-gray-500 text-sm">Loading job cards...</div>
      ) : jobCards.length === 0 ? (
        <div className="py-12 text-center border border-dashed border-gray-300 dark:border-gray-700 rounded-xl text-gray-500 text-sm">
          No active job cards yet. Click &quot;New Job Card&quot; to log an intake or repair ticket.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {jobCards.map((jc) => (
            <div
              key={jc.id}
              className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-mono text-indigo-600 font-semibold">
                    #{jc.jobNumber}
                  </span>
                  <h3 className="font-semibold text-gray-900 dark:text-white">
                    {jc.customerName}
                  </h3>
                  <p className="text-xs text-gray-500">{jc.customerPhone}</p>
                </div>
                <span className="px-2 py-1 text-xs rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300 font-medium">
                  {jc.stage}
                </span>
              </div>

              {jc.intakeNotes && (
                <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2">
                  {jc.intakeNotes}
                </p>
              )}

              <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t border-gray-100 dark:border-gray-800">
                <span>{jc.vertical?.replace(/_/g, " ")}</span>
                <span className="font-semibold text-gray-900 dark:text-white">
                  KES {Number(jc.finalAmount ?? jc.estimatedAmount ?? 0).toLocaleString()}
                </span>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <select
                  aria-label="Update stage"
                  value={jc.stage}
                  onChange={(e) => handleStageChange(jc.id, e.target.value)}
                  className="flex-1 px-2 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-xs"
                >
                  {STAGES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
                {jc.stage !== "COMPLETED" && (
                  <button
                    type="button"
                    onClick={() => handleStageChange(jc.id, "COMPLETED")}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700"
                  >
                    <CheckCircleIcon className="w-3.5 h-3.5" />
                    Done
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
