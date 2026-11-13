"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { getVerticalProfile } from "@/lib/services/verticalProfiles";
import {
  WrenchScrewdriverIcon,
  PlusIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  LinkIcon,
  BanknotesIcon,
  DocumentTextIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";

const VERTICALS = [
  "GENERAL_SERVICE",
  "DRYCLEANING_LAUNDRY",
  "AUTOMOTIVE_REPAIR",
  "APPLIANCE_ELECTRONICS",
  "CLEANING_MAINTENANCE",
  "PLUMBING_ELECTRICAL",
  "BARBERSHOP",
  "SALON_BEAUTY",
  "SPA_MASSAGE",
  "CONSULTING_COACHING",
  "PHOTOGRAPHY_EVENTS",
];

type QueueTab = "ALL" | "INTAKE" | "AWAITING_APPROVAL" | "IN_PROGRESS" | "READY" | "COMPLETED";

const IN_PROGRESS_STAGES = new Set([
  "DIAGNOSING",
  "ESTIMATED",
  "WASHING",
  "DRYING",
  "PRESSING",
  "IN_REPAIR",
  "TESTING",
  "CLEANING_IN_PROGRESS",
  "SUPERVISOR_REVIEW",
  "QUALITY_CONTROL",
  "DISPATCHED",
]);

export default function AdminJobCardsPage() {
  const params = useParams();
  const router = useRouter();
  const slug = String(params?.slug || "");
  const [jobCards, setJobCards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  // Filters & Queue Tabs
  const [activeTab, setActiveTab] = useState<QueueTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [verticalFilter, setVerticalFilter] = useState("ALL");

  const [form, setForm] = useState({
    customerName: "",
    customerPhone: "",
    vertical: "DRYCLEANING_LAUNDRY",
    summary: "",
    estimatedAmount: "",
    servicePayload: {} as Record<string, string>,
  });

  // Detail / Line-Items Drawer
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [lineItemForm, setLineItemForm] = useState({
    itemType: "PART",
    description: "",
    quantity: "1",
    unitCost: "",
  });
  const [drawerSaving, setDrawerSaving] = useState(false);
  const [payloadDraft, setPayloadDraft] = useState<Record<string, string>>({});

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

  const selectedCard = useMemo(
    () => jobCards.find((jc) => jc.id === selectedCardId) || null,
    [jobCards, selectedCardId]
  );

  useEffect(() => {
    if (selectedCard) {
      setPayloadDraft((selectedCard.servicePayload as Record<string, string>) || {});
    }
  }, [selectedCard]);

  const filteredJobCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return jobCards.filter((jc) => {
      if (verticalFilter !== "ALL" && jc.vertical !== verticalFilter) return false;
      if (activeTab === "INTAKE" && jc.stage !== "INTAKE") return false;
      if (activeTab === "AWAITING_APPROVAL" && jc.stage !== "AWAITING_APPROVAL") return false;
      if (activeTab === "IN_PROGRESS" && !IN_PROGRESS_STAGES.has(jc.stage)) return false;
      if (activeTab === "READY" && !["READY_FOR_COLLECTION", "DELIVERED"].includes(jc.stage)) return false;
      if (activeTab === "COMPLETED" && jc.stage !== "COMPLETED") return false;
      if (q) {
        const hay = `${jc.jobNumber || ""} ${jc.customerName || ""} ${jc.customerPhone || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jobCards, activeTab, verticalFilter, searchQuery]);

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
          inspectionNotes: form.summary,
          servicePayload: Object.keys(form.servicePayload).length > 0 ? form.servicePayload : undefined,
          estimatedLaborCost: form.estimatedAmount ? Number(form.estimatedAmount) : 0,
          finalAmount: form.estimatedAmount ? Number(form.estimatedAmount) : 0,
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
        servicePayload: {},
      });
      await fetchJobCards();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [quoteCard, setQuoteCard] = useState<any | null>(null);
  const [quoteAmount, setQuoteAmount] = useState("");
  const [quoteNotes, setQuoteNotes] = useState("");

  const handleStageChange = async (jobCardId: string, stage: string, extra: Record<string, any> = {}) => {
    setError("");
    try {
      const res = await fetch("/api/services/jobcards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: jobCardId, stage, ...extra }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update stage");
      await fetchJobCards();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCopyQuoteLink = async (jc: any) => {
    const url = jc.trackingToken
      ? `${window.location.origin}/site/${slug}/service-provider/trackorder?token=${encodeURIComponent(jc.trackingToken)}`
      : `${window.location.origin}/site/${slug}/service-provider/trackorder?ref=${encodeURIComponent(jc.jobNumber)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(jc.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError("Could not copy link to clipboard");
    }
  };

  const handleSendQuoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteCard) return;
    setError("");
    try {
      const total = Number(quoteAmount) || 0;
      const res = await fetch("/api/services/jobcards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: quoteCard.id,
          action: "CREATE_QUOTATION",
          amount: total,
          notes: quoteNotes || quoteCard.diagnosticFindings,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create quotation");
      setQuoteCard(null);
      setQuoteAmount("");
      setQuoteNotes("");
      await fetchJobCards();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAddLineItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCard) return;
    setDrawerSaving(true);
    setError("");
    try {
      const res = await fetch("/api/services/jobcards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedCard.id,
          action: "ADD_LINE_ITEM",
          itemType: lineItemForm.itemType,
          description: lineItemForm.description,
          quantity: Number(lineItemForm.quantity || 1),
          unitCost: Number(lineItemForm.unitCost || 0),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add line item");
      setLineItemForm({ itemType: "PART", description: "", quantity: "1", unitCost: "" });
      await fetchJobCards();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleRemoveLineItem = async (lineItemId: string) => {
    if (!selectedCard) return;
    setDrawerSaving(true);
    setError("");
    try {
      const res = await fetch("/api/services/jobcards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedCard.id,
          action: "REMOVE_LINE_ITEM",
          lineItemId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to remove line item");
      await fetchJobCards();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleSavePayload = async () => {
    if (!selectedCard) return;
    setDrawerSaving(true);
    setError("");
    try {
      const res = await fetch("/api/services/jobcards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedCard.id,
          servicePayload: payloadDraft,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save intake details");
      await fetchJobCards();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleCollectBalancePOS = (jc: any) => {
    router.push(`/admin/${slug}/service-pos?jobCardId=${encodeURIComponent(jc.id)}&ref=${encodeURIComponent(jc.jobNumber)}`);
  };

  const createIntakeFields = getVerticalProfile(form.vertical).intakeFields;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <WrenchScrewdriverIcon className="w-7 h-7 text-indigo-600" />
            Service Work Orders & Job Cards
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Track item intake, workshop diagnostics, line-item parts/labor, quotes, QA, and POS settlement for {slug}.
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

      {/* Queue Tabs & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-gray-900 p-3 rounded-xl border border-gray-200 dark:border-gray-800">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["ALL", "All"],
              ["INTAKE", "Intake"],
              ["AWAITING_APPROVAL", "Awaiting Approval"],
              ["IN_PROGRESS", "In Progress / QA"],
              ["READY", "Ready for Collection"],
              ["COMPLETED", "Completed"],
            ] as [QueueTab, string][]
          ).map(([tabKey, tabLabel]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${activeTab === tabKey
                  ? "bg-indigo-600 text-white"
                  : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                }`}
            >
              {tabLabel}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <MagnifyingGlassIcon className="w-4 h-4 text-gray-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="Search job #, name, phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-xs w-52"
            />
          </div>
          <select
            aria-label="Filter by vertical"
            value={verticalFilter}
            onChange={(e) => setVerticalFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-xs"
          >
            <option value="ALL">All Verticals</option>
            {VERTICALS.map((v) => (
              <option key={v} value={v}>
                {v.replace(/_/g, " ")}
              </option>
            ))}
          </select>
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
              onChange={(e) => setForm({ ...form, vertical: e.target.value, servicePayload: {} })}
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

          {createIntakeFields.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {createIntakeFields.map((field) => (
                <div key={field.key}>
                  <label className="block text-[11px] font-medium text-gray-500 mb-1">{field.label}</label>
                  <input
                    placeholder={field.placeholder}
                    value={form.servicePayload[field.key] || ""}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        servicePayload: { ...form.servicePayload, [field.key]: e.target.value },
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-xs"
                  />
                </div>
              ))}
            </div>
          )}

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
      ) : filteredJobCards.length === 0 ? (
        <div className="py-12 text-center border border-dashed border-gray-300 dark:border-gray-700 rounded-xl text-gray-500 text-sm">
          No matching job cards found. Adjust your filters or click &quot;New Job Card&quot; to log an intake ticket.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredJobCards.map((jc) => (
            <div
              key={jc.id}
              className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCardId(jc.id)}
                  className="text-left group"
                >
                  <span className="text-xs font-mono text-indigo-600 font-semibold group-hover:underline">
                    #{jc.jobNumber}
                  </span>
                  <h3 className="font-semibold text-gray-900 dark:text-white">{jc.customerName}</h3>
                  <p className="text-xs text-gray-500">{jc.customerPhone}</p>
                </button>
                <span className="px-2 py-1 text-xs rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300 font-medium">
                  {jc.stage}
                </span>
              </div>

              {(jc.inspectionNotes || jc.intakeNotes) && (
                <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2">
                  {jc.inspectionNotes || jc.intakeNotes}
                </p>
              )}

              <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t border-gray-100 dark:border-gray-800">
                <span>{jc.vertical?.replace(/_/g, " ")}</span>
                <span className="font-semibold text-gray-900 dark:text-white">
                  KES {Number(jc.finalAmount ?? jc.estimatedAmount ?? 0).toLocaleString()}
                </span>
              </div>

              {jc.booking && (
                <div className="flex items-center justify-between text-[11px] bg-slate-50 dark:bg-gray-800/60 px-2.5 py-1.5 rounded-lg">
                  <span className="text-slate-500">
                    {jc.booking.depositPaid
                      ? `Deposit Paid: KES ${Number(jc.booking.depositAmount || 0).toLocaleString()}`
                      : jc.booking.depositRequired
                        ? `Deposit Due: KES ${Number(jc.booking.depositAmount || 0).toLocaleString()}`
                        : `Ref: ${jc.booking.bookingReference}`}
                  </span>
                  {Number(jc.finalAmount || 0) > Number(jc.booking.depositAmount || 0) && (
                    <span className="font-semibold text-amber-700 dark:text-amber-400">
                      Bal: KES {Math.max(0, Number(jc.finalAmount || 0) - (jc.booking.depositPaid ? Number(jc.booking.depositAmount || 0) : 0)).toLocaleString()}
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedCardId(jc.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 text-[11px] font-medium hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  Parts &amp; Details ({Array.isArray(jc.lineItems) ? jc.lineItems.length : 0})
                </button>
                {["INTAKE", "DIAGNOSING", "ESTIMATED", "IN_REPAIR", "WASHING", "CLEANING_IN_PROGRESS"].includes(jc.stage) && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuoteCard(jc);
                      setQuoteAmount(String(jc.finalAmount || jc.estimatedLaborCost || ""));
                      setQuoteNotes(jc.diagnosticFindings || "");
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-[11px] font-medium hover:bg-amber-100"
                  >
                    <DocumentTextIcon className="w-3.5 h-3.5" />
                    Send Quote
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopyQuoteLink(jc)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 text-[11px] font-medium hover:bg-indigo-100"
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                  {copiedId === jc.id ? "Link Copied!" : "Customer Link"}
                </button>
                {jc.stage !== "COMPLETED" && (
                  <button
                    type="button"
                    onClick={() => handleCollectBalancePOS(jc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-medium hover:bg-emerald-100"
                  >
                    <BanknotesIcon className="w-3.5 h-3.5" />
                    Settle in POS
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <select
                  aria-label="Update stage"
                  value={jc.stage}
                  onChange={(e) => handleStageChange(jc.id, e.target.value)}
                  className="flex-1 px-2 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-xs"
                >
                  {Array.from(new Set([jc.stage, ...getVerticalProfile(jc.vertical).allowedJobStages].filter(Boolean))).map((s) => (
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

      {/* Detail, Dynamic Intake Fields & Line-Item Parts/Labor Drawer */}
      {selectedCard && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
          <div className="w-full max-w-xl bg-white dark:bg-gray-900 h-full overflow-y-auto p-6 space-y-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-gray-200 dark:border-gray-800 pb-4">
              <div>
                <span className="text-xs font-mono text-indigo-600 font-semibold">
                  #{selectedCard.jobNumber} · {selectedCard.vertical?.replace(/_/g, " ")}
                </span>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white">{selectedCard.customerName}</h3>
                <p className="text-xs text-gray-500">{selectedCard.customerPhone}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCardId(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Vertical Intake Payload */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-gray-900 dark:text-white">Vertical Intake Details</h4>
                <button
                  type="button"
                  disabled={drawerSaving}
                  onClick={handleSavePayload}
                  className="text-xs font-semibold text-indigo-600 hover:underline disabled:opacity-50"
                >
                  Save Details
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {getVerticalProfile(selectedCard.vertical).intakeFields.map((field) => (
                  <div key={field.key}>
                    <label className="block text-[11px] font-medium text-gray-500 mb-1">{field.label}</label>
                    <input
                      placeholder={field.placeholder}
                      value={payloadDraft[field.key] || ""}
                      onChange={(e) => setPayloadDraft({ ...payloadDraft, [field.key]: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Line Items (Parts / Labor / Fees) */}
            <div className="space-y-3 border-t border-gray-200 dark:border-gray-800 pt-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
                  Itemized Parts &amp; Labor
                </h4>
                <span className="text-sm font-bold text-indigo-600">
                  Total: KES {Number(selectedCard.finalAmount || 0).toLocaleString()}
                </span>
              </div>

              {Array.isArray(selectedCard.lineItems) && selectedCard.lineItems.length > 0 ? (
                <div className="divide-y divide-gray-100 dark:divide-gray-800 border border-gray-200 dark:border-gray-800 rounded-xl">
                  {selectedCard.lineItems.map((li: any) => (
                    <div key={li.id} className="flex items-center justify-between px-3 py-2 text-xs">
                      <div>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-gray-800 text-[10px] font-semibold mr-2">
                          {li.itemType}
                        </span>
                        <span className="font-medium text-gray-900 dark:text-white">{li.description}</span>
                        <span className="text-gray-500 ml-2">
                          ({li.quantity} × KES {Number(li.unitCost).toLocaleString()})
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">KES {Number(li.totalCost).toLocaleString()}</span>
                        <button
                          type="button"
                          disabled={drawerSaving}
                          onClick={() => handleRemoveLineItem(li.id)}
                          className="text-rose-500 hover:text-rose-700"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-500">No line items added yet.</p>
              )}

              <form onSubmit={handleAddLineItem} className="grid grid-cols-12 gap-2 pt-2">
                <select
                  value={lineItemForm.itemType}
                  onChange={(e) => setLineItemForm({ ...lineItemForm, itemType: e.target.value })}
                  className="col-span-3 px-2 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-xs"
                >
                  <option value="PART">PART</option>
                  <option value="LABOR">LABOR</option>
                  <option value="FEE">FEE</option>
                </select>
                <input
                  required
                  placeholder="Description"
                  value={lineItemForm.description}
                  onChange={(e) => setLineItemForm({ ...lineItemForm, description: e.target.value })}
                  className="col-span-4 px-2 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-xs"
                />
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Qty"
                  value={lineItemForm.quantity}
                  onChange={(e) => setLineItemForm({ ...lineItemForm, quantity: e.target.value })}
                  className="col-span-2 px-2 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-xs"
                />
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Unit KES"
                  value={lineItemForm.unitCost}
                  onChange={(e) => setLineItemForm({ ...lineItemForm, unitCost: e.target.value })}
                  className="col-span-3 px-2 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-xs"
                />
                <button
                  type="submit"
                  disabled={drawerSaving}
                  className="col-span-12 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                >
                  + Add Line Item
                </button>
              </form>
            </div>

            {/* Linked Quotations */}
            {Array.isArray(selectedCard.quotations) && selectedCard.quotations.length > 0 && (
              <div className="space-y-2 border-t border-gray-200 dark:border-gray-800 pt-4">
                <h4 className="text-sm font-semibold text-gray-900 dark:text-white">Linked Quotations</h4>
                {selectedCard.quotations.map((q: any) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-50 dark:bg-gray-800"
                  >
                    <span className="font-mono font-semibold">{q.quotationNumber}</span>
                    <span>{q.status}</span>
                    <span className="font-semibold">KES {Number(q.totalAmount || 0).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {quoteCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSendQuoteSubmit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
              Create &amp; Send Quote for #{quoteCard.jobNumber}
            </h3>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Quoted Total Amount (KES)
              </label>
              <input
                type="number"
                required
                min={0}
                value={quoteAmount}
                onChange={(e) => setQuoteAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Diagnostic Findings / Quote Breakdown
              </label>
              <textarea
                rows={3}
                value={quoteNotes}
                onChange={(e) => setQuoteNotes(e.target.value)}
                placeholder="Parts, labor, and scope of work..."
                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuoteCard(null)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
              >
                Create Quotation &amp; Send
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
