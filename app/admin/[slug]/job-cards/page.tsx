"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { getVerticalProfile } from "@/lib/services/verticalProfiles";
import POSCustomerSelector, { type POSCustomerRecord } from "@/components/pos/POSCustomerSelector";
import DocumentPdfPreviewModal from "@/components/documents/DocumentPdfPreviewModal";
import type { DocumentType } from "@/lib/documents/types";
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
  PrinterIcon,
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

type QueueTab = "ALL" | "INTAKE" | "AWAITING_APPROVAL" | "IN_PROGRESS" | "READY" | "COMPLETED" | "CANCELLED";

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
  const [companyId, setCompanyId] = useState<string>("");
  const [workspaceMeta, setWorkspaceMeta] = useState<{
    staffList: { id: string; name: string; jobTitle: string }[];
    bookingsList: any[];
    serviceListings: {
      id: string;
      source?: "MARKETPLACE" | "SERVICE" | "PRODUCT";
      marketplaceListingId?: string | null;
      serviceId?: string | null;
      name: string;
      itemType?: string;
      finalPrice?: number;
      sellingPrice?: number;
      category?: string;
      productId?: string | null;
    }[];
    activeCustomerPackages?: any[];
    inventoryProducts: { id: string; name: string; costPrice: number; sellingPrice: number; availableQuantity: number }[];
  }>({ staffList: [], bookingsList: [], serviceListings: [], activeCustomerPackages: [], inventoryProducts: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  // Filters & Queue Tabs
  const [activeTab, setActiveTab] = useState<QueueTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [verticalFilter, setVerticalFilter] = useState("ALL");
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [intakePath, setIntakePath] = useState<"WALK_IN" | "BOOKING">("WALK_IN");
  const [bookingSearch, setBookingSearch] = useState("");
  const [intakeItemSearch, setIntakeItemSearch] = useState("");
  const [intakeItemTypeFilter, setIntakeItemTypeFilter] = useState<"ALL" | "SERVICE" | "PRODUCT">("ALL");
  const [packageOffsetSearch, setPackageOffsetSearch] = useState("");
  const [drawerPackageSearch, setDrawerPackageSearch] = useState("");
  const [selectedPackageOffset, setSelectedPackageOffset] = useState<{
    customerPackageId: string;
    entitlementId: string;
    voucherCode: string;
    packageName: string;
    entitlementTitle: string;
    offsetAmount: number;
  } | null>(null);
  const [lineItemCatalogSearch, setLineItemCatalogSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<POSCustomerRecord | null>(null);
  const [form, setForm] = useState({
    bookingId: "",
    consumerId: "",
    marketplaceListingId: "",
    assignedStaffId: "",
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
    productId: "",
    description: "",
    quantity: "1",
    unitCost: "",
  });
  const [drawerSaving, setDrawerSaving] = useState(false);
  const [payloadDraft, setPayloadDraft] = useState<Record<string, string>>({});
  const [convertingQuoteId, setConvertingQuoteId] = useState<string | null>(null);
  const [printModal, setPrintModal] = useState<{
    type: DocumentType;
    id: string;
    number: string;
  } | null>(null);

  const handleConvertQuoteToInvoice = async (q: any, jobNumber: string) => {
    if (!q?.id) return;
    setConvertingQuoteId(q.id);
    setError("");
    try {
      const res = await fetch(`/api/admin/quotations/${q.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CONVERT_TO_INVOICE" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || json.error || "Failed to convert quotation to invoice");
      }
      await fetchJobCards();
      const createdInvoice = json.data?.invoice;
      if (createdInvoice?.id) {
        setPrintModal({
          type: "INVOICE",
          id: createdInvoice.id,
          number: createdInvoice.invoiceNumber || jobNumber,
        });
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setConvertingQuoteId(null);
    }
  };

  const getJobDocumentIds = (jc: any) => {
    const quotations = Array.isArray(jc?.quotations) ? jc.quotations : [];
    const convertedQuote = quotations.find((q: any) => q.convertedInvoiceId);
    const latestQuote = quotations[0] || null;
    const invoiceId: string | null = convertedQuote?.convertedInvoiceId || jc?.orderId || null;
    const receiptId: string | null = jc?.orderId || null;
    return { invoiceId, receiptId, latestQuote };
  };

  const fetchJobCards = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({ includeMeta: "true", limit: "200" });
      if (slug) qs.set("slug", slug);
      const res = await fetch(`/api/services/jobcards?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        const errMsg =
          typeof data?.error === "string"
            ? data.error
            : data?.error?.message || data?.message || "Failed to load job cards";
        throw new Error(errMsg);
      }
      setJobCards(data.data || data.jobCards || []);
      if (data.companyId) setCompanyId(data.companyId);
      if (data.workspaceMeta) setWorkspaceMeta(data.workspaceMeta);
    } catch (err: any) {
      setError(err?.message || "Failed to load job cards");
    } finally {
      setLoading(false);
    }
  }, [slug]);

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
      if (activeTab === "CANCELLED" && jc.stage !== "CANCELLED") return false;
      if (unassignedOnly && jc.assignedStaffId) return false;
      if (overdueOnly) {
        const isTerminal = ["COMPLETED", "CANCELLED", "DELIVERED"].includes(jc.stage);
        if (isTerminal || !jc.estimatedReadyDate || new Date(jc.estimatedReadyDate) >= new Date()) return false;
      }
      if (q) {
        const hay = `${jc.jobNumber || ""} ${jc.customerName || ""} ${jc.customerPhone || ""} ${jc.assignedStaff?.user?.name || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jobCards, activeTab, verticalFilter, searchQuery, unassignedOnly, overdueOnly]);

  const handleSelectCustomer = (cust: POSCustomerRecord | null) => {
    setSelectedCustomer(cust);
    if (cust) {
      setForm((prev) => ({
        ...prev,
        consumerId: cust.consumerId || cust.id || "",
        customerName: cust.name || prev.customerName,
        customerPhone: cust.phone || prev.customerPhone,
      }));
    } else {
      setForm((prev) => ({ ...prev, consumerId: "" }));
    }
  };

  const handleSelectBooking = (bookingId: string) => {
    const bk = workspaceMeta.bookingsList.find((b) => b.id === bookingId);
    if (!bk) {
      setForm((prev) => ({ ...prev, bookingId: "" }));
      return;
    }
    const existingActiveCard = (bk.jobCards || []).find((c: any) => c.stage !== "CANCELLED");
    if (existingActiveCard) {
      setShowCreate(false);
      setSelectedCardId(existingActiveCard.id);
      return;
    }
    setForm((prev) => ({
      ...prev,
      bookingId: bk.id,
      consumerId: bk.consumerId || prev.consumerId,
      marketplaceListingId: bk.marketplaceListingId || prev.marketplaceListingId,
      assignedStaffId: bk.assignedStaffId || prev.assignedStaffId,
      customerName: bk.customerName || prev.customerName,
      customerPhone: bk.customerPhone || prev.customerPhone,
      vertical: bk.vertical || prev.vertical,
    }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const chosenDeliverable = workspaceMeta.serviceListings.find(
        (s) => s.id === form.marketplaceListingId
      );
      const res = await fetch("/api/services/jobcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: companyId || undefined,
          bookingId: form.bookingId || undefined,
          consumerId: form.consumerId || undefined,
          marketplaceListingId:
            form.marketplaceListingId && /^[0-9a-fA-F]{24}$/.test(form.marketplaceListingId)
              ? form.marketplaceListingId
              : undefined,
          selectedItemName: chosenDeliverable?.name || undefined,
          selectedItemType: chosenDeliverable?.itemType || undefined,
          assignedStaffId: form.assignedStaffId || undefined,
          customerName: form.customerName,
          customerPhone: form.customerPhone,
          vertical: form.vertical,
          inspectionNotes: form.summary,
          servicePayload: Object.keys(form.servicePayload).length > 0 ? form.servicePayload : undefined,
          estimatedLaborCost: form.estimatedAmount ? Number(form.estimatedAmount) : 0,
          finalAmount: form.estimatedAmount ? Number(form.estimatedAmount) : 0,
          applyPackageOffset: selectedPackageOffset || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create job card");
      setShowCreate(false);
      setSelectedCustomer(null);
      setSelectedPackageOffset(null);
      setPackageOffsetSearch("");
      setForm({
        bookingId: "",
        consumerId: "",
        marketplaceListingId: "",
        assignedStaffId: "",
        customerName: "",
        customerPhone: "",
        vertical: "DRYCLEANING_LAUNDRY",
        summary: "",
        estimatedAmount: "",
        servicePayload: {},
      });
      await fetchJobCards();
      if (data.data?.id) setSelectedCardId(data.data.id);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [quoteCard, setQuoteCard] = useState<any | null>(null);
  const [quoteAmount, setQuoteAmount] = useState("");
  const [quoteNotes, setQuoteNotes] = useState("");
  const [quoteSubmitting, setQuoteSubmitting] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [quoteSuccess, setQuoteSuccess] = useState("");

  const handleStageChange = async (jobCardId: string, stage: string, extra: Record<string, any> = {}) => {
    setError("");
    try {
      const res = await fetch("/api/services/jobcards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: companyId || undefined, id: jobCardId, stage, ...extra }),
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

  const openSendQuoteModal = (jc: any) => {
    const lineItemsTotal = Array.isArray(jc.lineItems)
      ? jc.lineItems.reduce((sum: number, li: any) => sum + Number(li.totalCost || 0), 0)
      : 0;
    const defaultAmount = lineItemsTotal > 0 ? lineItemsTotal : Number(jc.finalAmount || jc.estimatedLaborCost || 0);
    setQuoteCard(jc);
    setQuoteAmount(defaultAmount > 0 ? String(defaultAmount) : "0");
    setQuoteNotes(jc.diagnosticFindings || "");
    setQuoteError("");
  };

  const handleSendQuoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteCard || quoteSubmitting) return;
    setQuoteSubmitting(true);
    setQuoteError("");
    setError("");
    try {
      const total = Number(quoteAmount) || 0;
      const res = await fetch("/api/services/jobcards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: companyId || undefined,
          id: quoteCard.id,
          action: "CREATE_QUOTATION",
          amount: total,
          notes: quoteNotes || quoteCard.diagnosticFindings,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create quotation");
      const sentJobNumber = quoteCard.jobNumber;
      const sentQuoteNum = data.quotation?.quotationNumber || "Quotation";
      setQuoteCard(null);
      setQuoteAmount("");
      setQuoteNotes("");
      setQuoteSuccess(`${sentQuoteNum} created and sent for #${sentJobNumber}.`);
      setTimeout(() => setQuoteSuccess(""), 5000);
      await fetchJobCards();
    } catch (err: any) {
      setQuoteError(err?.message || "Failed to create quotation");
    } finally {
      setQuoteSubmitting(false);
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
          companyId: companyId || undefined,
          id: selectedCard.id,
          action: "ADD_LINE_ITEM",
          itemType: lineItemForm.itemType,
          productId: lineItemForm.itemType === "PART" && lineItemForm.productId ? lineItemForm.productId : undefined,
          description: lineItemForm.description,
          quantity: Number(lineItemForm.quantity || 1),
          unitCost: Number(lineItemForm.unitCost || 0),
          idempotencyKey: `jc-li-${selectedCard.id}-${Date.now()}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add line item");
      setLineItemForm({ itemType: "PART", productId: "", description: "", quantity: "1", unitCost: "" });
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
          companyId: companyId || undefined,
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
          companyId: companyId || undefined,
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

  const handlePrintIntakeTag = (jc: any) => {
    const win = window.open("", "_blank", "width=380,height=520");
    if (!win) return;
    win.document.write(`
      <html><head><title>Job Tag #${jc.jobNumber}</title>
      <style>body{font-family:monospace;padding:16px;font-size:12px;color:#111} .box{border:2px dashed #111;padding:12px} h2{margin:0 0 6px;font-size:18px} .row{margin:4px 0}</style>
      </head><body>
      <div class="box">
        <h2>#${jc.jobNumber}</h2>
        <div class="row"><strong>Customer:</strong> ${jc.customerName}</div>
        <div class="row"><strong>Phone:</strong> ${jc.customerPhone || "N/A"}</div>
        <div class="row"><strong>Service:</strong> ${jc.marketplaceListing?.name || jc.vertical?.replace(/_/g, " ")}</div>
        <div class="row"><strong>Stage:</strong> ${jc.stage}</div>
        <div class="row"><strong>Amount:</strong> KES ${Number(jc.finalAmount || 0).toLocaleString()}</div>
        <div class="row"><strong>Date:</strong> ${new Date(jc.createdAt || Date.now()).toLocaleString()}</div>
      </div>
      <script>window.print()</script>
      </body></html>
    `);
    win.document.close();
  };

  const handleRedeemLinkedPackage = async (jc: any) => {
    const cpId = jc?.booking?.customerPackageId;
    if (!cpId || !companyId) return;
    setDrawerSaving(true);
    setError("");
    try {
      const lookupRes = await fetch(`/api/admin/store-packages/entitlements?companyId=${encodeURIComponent(companyId)}`);
      const lookupJson = await lookupRes.json();
      const cp = (lookupJson?.data || []).find((p: any) => p.id === cpId);
      const activeEnt = (cp?.entitlements || []).find((e: any) => e.status === "ACTIVE" && e.remainingUnits > 0);
      if (!cp || !activeEnt) {
        throw new Error("No remaining active package credits found for this booking.");
      }
      const redeemRes = await fetch(`/api/services/jobcards`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          id: jc.id,
          action: "APPLY_PACKAGE_OFFSET",
          customerPackageId: cp.id,
          entitlementId: activeEnt.id,
          voucherCode: cp.voucherCode,
          entitlementTitle: activeEnt.title,
          unitsUsed: 1,
          offsetAmount: Number(jc.finalAmount || 0) > 0 ? Math.min(Number(jc.finalAmount || 0), Number(activeEnt.unitValue || jc.finalAmount || 0)) : Number(activeEnt.unitValue || 0),
          idempotencyKey: `jc-redeem:${jc.id}:${activeEnt.id}:${Date.now()}`,
        }),
      });
      const redeemJson = await redeemRes.json();
      if (!redeemRes.ok || !redeemJson.success) {
        throw new Error(redeemJson.error || redeemJson.message || "Redemption failed");
      }
      await fetchJobCards();
      setQuoteSuccess(`Redeemed 1 unit of "${activeEnt.title}" from package ${cp.voucherCode} for #${jc.jobNumber}.`);
      setTimeout(() => setQuoteSuccess(""), 5000);
    } catch (err: any) {
      setError(err?.message || "Package redemption failed");
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleApplyDrawerPackageOffset = async (jc: any, cp: any, ent: any) => {
    if (!jc?.id || !cp?.id || !ent?.id) return;
    setDrawerSaving(true);
    setError("");
    try {
      const currentTotal = Number(jc.finalAmount || 0);
      const entVal = Number(ent.unitValue || 0);
      const offsetAmount = currentTotal > 0 ? Math.min(currentTotal, entVal > 0 ? entVal : currentTotal) : entVal;
      const res = await fetch(`/api/services/jobcards`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: companyId || undefined,
          id: jc.id,
          action: "APPLY_PACKAGE_OFFSET",
          customerPackageId: cp.id,
          entitlementId: ent.id,
          voucherCode: cp.voucherCode,
          entitlementTitle: ent.title,
          unitsUsed: 1,
          offsetAmount,
          idempotencyKey: `jc-drawer-offset:${jc.id}:${ent.id}:${Date.now()}`,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || json.message || "Failed to apply package credit");
      }
      await fetchJobCards();
      setDrawerPackageSearch("");
      setQuoteSuccess(
        `Applied ${cp.voucherCode} (${ent.title}) credit (-KES ${offsetAmount.toLocaleString()}) to #${jc.jobNumber}.`
      );
      setTimeout(() => setQuoteSuccess(""), 5000);
    } catch (err: any) {
      setError(err?.message || "Failed to apply package credit");
    } finally {
      setDrawerSaving(false);
    }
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
              ["CANCELLED", "Cancelled"],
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
          <button
            type="button"
            onClick={() => setUnassignedOnly((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${unassignedOnly
              ? "bg-amber-100 border-amber-300 text-amber-800"
              : "border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300"
              }`}
          >
            Unassigned
          </button>
          <button
            type="button"
            onClick={() => setOverdueOnly((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${overdueOnly
              ? "bg-rose-100 border-rose-300 text-rose-800"
              : "border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300"
              }`}
          >
            Overdue
          </button>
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

      {quoteSuccess && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-center justify-between">
          <span>{quoteSuccess}</span>
          <button type="button" onClick={() => setQuoteSuccess("")} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-gray-900 dark:text-white">Create Work Order / Intake Ticket</h2>
            <div className="inline-flex rounded-lg border border-gray-200 dark:border-gray-700 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setIntakePath("WALK_IN")}
                className={`px-3 py-1 rounded-md font-medium ${intakePath === "WALK_IN" ? "bg-indigo-600 text-white" : "text-gray-600"}`}
              >
                Walk-In / New Service
              </button>
              <button
                type="button"
                onClick={() => setIntakePath("BOOKING")}
                className={`px-3 py-1 rounded-md font-medium ${intakePath === "BOOKING" ? "bg-indigo-600 text-white" : "text-gray-600"}`}
              >
                Link Existing Booking
              </button>
            </div>
          </div>

          {intakePath === "BOOKING" && (
            <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-800/60 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-indigo-950 dark:text-indigo-200">
                  Select Scheduled / Ghuba / POS / Package Booking
                </label>
                {form.bookingId && (
                  <button
                    type="button"
                    onClick={() => handleSelectBooking("")}
                    className="text-xs text-rose-600 hover:underline font-medium"
                  >
                    Clear selected booking
                  </button>
                )}
              </div>

              {workspaceMeta.bookingsList.length === 0 ? (
                <div className="p-4 rounded-lg bg-white dark:bg-gray-900 border border-dashed border-gray-300 dark:border-gray-700 text-center space-y-2">
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
                    No active service bookings found yet.
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Bookings from your Website, Ghuba, POS, or Customer Packages will appear here automatically.
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={fetchJobCards}
                      className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 text-xs font-medium hover:bg-gray-50 dark:hover:bg-gray-800"
                    >
                      Refresh Bookings
                    </button>
                    <button
                      type="button"
                      onClick={() => setIntakePath("WALK_IN")}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                    >
                      Switch to Walk-In Intake
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <MagnifyingGlassIcon className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={bookingSearch}
                      onChange={(e) => setBookingSearch(e.target.value)}
                      placeholder="Search by customer name, phone, ref, service, date, or PKG voucher..."
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                    />
                  </div>

                  <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                    {workspaceMeta.bookingsList
                      .filter((bk) => {
                        const q = bookingSearch.trim().toLowerCase();
                        if (!q) return true;
                        const hay = `${bk.bookingReference || ""} ${bk.id} ${bk.customerName || ""} ${bk.customerPhone || ""} ${bk.marketplaceListing?.name || ""} ${bk.vertical || ""} ${bk.notes || ""} ${bk.bookingDate ? new Date(bk.bookingDate).toLocaleDateString() : ""}`.toLowerCase();
                        return hay.includes(q);
                      })
                      .map((bk) => {
                        const hasCard = (bk.jobCards || []).find((c: any) => c.stage !== "CANCELLED");
                        const isSelected = form.bookingId === bk.id;
                        const isPackageBooking = bk.pricingModel === "PACKAGE" || Boolean(bk.customerPackageId);
                        const dateLabel = bk.bookingDate
                          ? `${new Date(bk.bookingDate).toLocaleDateString()}${bk.startTime ? ` @ ${bk.startTime}` : ""}`
                          : "Unscheduled";

                        return (
                          <button
                            key={bk.id}
                            type="button"
                            onClick={() => handleSelectBooking(bk.id)}
                            className={`w-full text-left p-2.5 rounded-lg border transition flex items-center justify-between gap-3 ${
                              isSelected
                                ? "border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 ring-1 ring-indigo-500"
                                : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-indigo-400"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                                  {bk.bookingReference || bk.id.slice(-6)}
                                </span>
                                <span className="text-xs font-bold text-gray-900 dark:text-white truncate">
                                  {bk.customerName}
                                </span>
                                {bk.customerPhone && (
                                  <span className="text-[11px] text-gray-500">({bk.customerPhone})</span>
                                )}
                                {isPackageBooking && (
                                  <span className="px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-[10px] font-bold">
                                    PACKAGE
                                  </span>
                                )}
                                <span className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 text-[10px] font-semibold">
                                  {bk.channel || "WEBSITE"}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                                  {bk.status}
                                </span>
                              </div>
                              <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                                {bk.marketplaceListing?.name || bk.vertical?.replace(/_/g, " ")} • {dateLabel}
                                {bk.notes ? ` • ${bk.notes}` : ""}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              {hasCard ? (
                                <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950 px-2 py-0.5 rounded-md">
                                  Open #{hasCard.jobNumber}
                                </span>
                              ) : isSelected ? (
                                <CheckCircleIcon className="w-5 h-5 text-indigo-600" />
                              ) : (
                                <span className="text-[11px] font-semibold text-indigo-600">Select</span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </>
              )}
            </div>
          )}

          {companyId && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-gray-800/50 border border-slate-200 dark:border-gray-700">
              <label className="block text-[11px] font-medium text-gray-500 mb-1.5">
                1. Customer Record (Search existing or create new before intake)
              </label>
              <POSCustomerSelector
                companyId={companyId}
                selectedCustomer={selectedCustomer}
                onSelectCustomer={handleSelectCustomer}
              />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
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
            <select
              value={form.assignedStaffId}
              onChange={(e) => setForm({ ...form, assignedStaffId: e.target.value })}
              className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-sm"
            >
              <option value="">-- Assign Technician / Staff (Optional) --</option>
              {workspaceMeta.staffList.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name} ({st.jobTitle})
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

          {/* 2. Searchable Service / Marketplace Listing Deliverable (Packages separated below) */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-gray-800/40 border border-slate-200 dark:border-gray-700 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                2. Select Service or Marketplace Item (Deliverable)
              </label>
              <div className="inline-flex items-center gap-1 text-[11px]">
                {(["ALL", "SERVICE", "PRODUCT"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setIntakeItemTypeFilter(t)}
                    className={`px-2 py-0.5 rounded-md font-semibold transition ${
                      intakeItemTypeFilter === t
                        ? "bg-indigo-600 text-white"
                        : "bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700"
                    }`}
                  >
                    {t === "ALL" ? "All" : t === "SERVICE" ? "Services" : "Products & Items"}
                  </button>
                ))}
              </div>
            </div>

            {form.marketplaceListingId ? (
              (() => {
                const chosen = workspaceMeta.serviceListings.find((s) => s.id === form.marketplaceListingId);
                return (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">
                        {chosen?.itemType || "SERVICE"}
                      </span>
                      <span className="font-bold text-gray-900 dark:text-white truncate">
                        {chosen?.name || form.marketplaceListingId}
                      </span>
                      {chosen && (
                        <span className="text-gray-500">
                          (KES {Number(chosen.finalPrice || chosen.sellingPrice || 0).toLocaleString()})
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, marketplaceListingId: "" }))}
                      className="text-rose-600 hover:underline font-semibold shrink-0"
                    >
                      Change
                    </button>
                  </div>
                );
              })()
            ) : (
              <>
                <div className="relative">
                  <MagnifyingGlassIcon className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={intakeItemSearch}
                    onChange={(e) => setIntakeItemSearch(e.target.value)}
                    placeholder="Search store services or marketplace items by name or category..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {workspaceMeta.serviceListings
                    .filter((item) => {
                      const normType = (item.itemType || "SERVICE").toUpperCase();
                      if (intakeItemTypeFilter === "SERVICE" && normType !== "SERVICE") return false;
                      if (intakeItemTypeFilter === "PRODUCT" && normType === "SERVICE") return false;
                      const q = intakeItemSearch.trim().toLowerCase();
                      if (!q) return true;
                      return `${item.name} ${item.category || ""} ${normType}`.toLowerCase().includes(q);
                    })
                    .slice(0, 80)
                    .map((item) => {
                      const normType = (item.itemType || "SERVICE").toUpperCase();
                      const badgeCls =
                        normType === "SERVICE"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-300";
                      const price = Number(item.finalPrice || item.sellingPrice || 0);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setForm((prev) => ({
                              ...prev,
                              marketplaceListingId: item.id,
                              summary: prev.summary || (item.source === "SERVICE" ? `Service: ${item.name}` : ""),
                              estimatedAmount: price > 0 ? String(price) : prev.estimatedAmount,
                            }));
                            setIntakeItemSearch("");
                          }}
                          className="text-left px-2.5 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-indigo-400 transition flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold mr-1.5 ${badgeCls}`}>
                              {normType}
                            </span>
                            <span className="text-xs font-semibold text-gray-900 dark:text-white truncate">
                              {item.name}
                            </span>
                          </div>
                          <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                            KES {price.toLocaleString()}
                          </span>
                        </button>
                      );
                    })}
                  {workspaceMeta.serviceListings.length === 0 && (
                    <p className="col-span-full text-xs text-gray-500 py-2 text-center">
                      No services or marketplace items found for this store yet.
                    </p>
                  )}
                </div>
              </>
            )}
          </div>

          {/* 3. Customer Package Credit / Cost Offset (Separated from Services & Products) */}
          {(workspaceMeta.activeCustomerPackages || []).length > 0 && (
            <div className="p-3.5 rounded-xl bg-purple-50/70 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800/70 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-bold text-purple-900 dark:text-purple-200">
                  3. Apply Customer Package Credit / Cost Offset (Optional)
                </label>
                {selectedPackageOffset && (
                  <button
                    type="button"
                    onClick={() => setSelectedPackageOffset(null)}
                    className="text-xs font-semibold text-rose-600 hover:underline"
                  >
                    Remove Offset
                  </button>
                )}
              </div>

              {selectedPackageOffset ? (
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-emerald-900 dark:text-emerald-200">
                      Applied: {selectedPackageOffset.packageName} ({selectedPackageOffset.voucherCode}) — {selectedPackageOffset.entitlementTitle}
                    </span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">
                      -KES {selectedPackageOffset.offsetAmount.toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                    Estimated: KES {Number(form.estimatedAmount || 0).toLocaleString()} − Package Offset: KES{" "}
                    {selectedPackageOffset.offsetAmount.toLocaleString()} ={" "}
                    <strong>
                      Net Payable: KES{" "}
                      {Math.max(0, Number(form.estimatedAmount || 0) - selectedPackageOffset.offsetAmount).toLocaleString()}
                    </strong>{" "}
                    (1 unit redeemed on create)
                  </p>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <MagnifyingGlassIcon className="w-4 h-4 text-purple-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={packageOffsetSearch}
                      onChange={(e) => setPackageOffsetSearch(e.target.value)}
                      placeholder="Search active customer packages by voucher (PKG-...), customer name, or phone..."
                      className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800 bg-white dark:bg-gray-900 text-xs"
                    />
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1.5">
                    {(() => {
                      const chosenSvc = workspaceMeta.serviceListings.find((s) => s.id === form.marketplaceListingId);
                      const chosenName = (chosenSvc?.name || "").trim().toLowerCase();
                      const q = packageOffsetSearch.trim().toLowerCase();
                      const custPhone = form.customerPhone.trim().toLowerCase();
                      const custName = form.customerName.trim().toLowerCase();

                      const matchingPackages = (workspaceMeta.activeCustomerPackages || []).filter((cp: any) => {
                        if (q) {
                          return `${cp.voucherCode} ${cp.packageName} ${cp.customerName || ""} ${cp.customerPhone || ""}`
                            .toLowerCase()
                            .includes(q);
                        }
                        if (form.consumerId && cp.consumerId === form.consumerId) return true;
                        if (custPhone && cp.customerPhone && cp.customerPhone.toLowerCase().includes(custPhone)) return true;
                        if (custName && cp.customerName && cp.customerName.toLowerCase().includes(custName)) return true;
                        return !form.consumerId && !custPhone && !custName;
                      });

                      if (matchingPackages.length === 0) {
                        return (
                          <p className="text-[11px] text-purple-700/70 dark:text-purple-300/70 text-center py-2">
                            No active packages found for this customer. Type a voucher code above to search all store packages.
                          </p>
                        );
                      }

                      return matchingPackages.slice(0, 10).flatMap((cp: any) =>
                        (cp.entitlements || []).map((ent: any) => {
                          const isExactMatch =
                            (form.marketplaceListingId && ent.targetId === form.marketplaceListingId) ||
                            (chosenSvc?.productId && ent.targetId === chosenSvc.productId) ||
                            (chosenSvc?.serviceId && ent.targetId === chosenSvc.serviceId) ||
                            (chosenName && ent.title?.toLowerCase().includes(chosenName));
                          const est = Number(form.estimatedAmount || 0);
                          const offsetVal = est > 0 ? est : Number(ent.unitValue || 0);
                          return (
                            <button
                              key={`${cp.id}:${ent.id}`}
                              type="button"
                              onClick={() =>
                                setSelectedPackageOffset({
                                  customerPackageId: cp.id,
                                  entitlementId: ent.id,
                                  voucherCode: cp.voucherCode,
                                  packageName: cp.packageName,
                                  entitlementTitle: ent.title,
                                  offsetAmount: offsetVal,
                                })
                              }
                              className={`w-full text-left px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 transition ${
                                isExactMatch
                                  ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40"
                                  : "border-purple-200 dark:border-purple-800 bg-white dark:bg-gray-900 hover:border-purple-400"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono text-[10px] font-bold text-purple-700 dark:text-purple-300">
                                    {cp.voucherCode}
                                  </span>
                                  <span className="font-bold text-gray-900 dark:text-white truncate">
                                    {ent.title}
                                  </span>
                                  {isExactMatch && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold">
                                      COVERS SELECTED ITEM
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-gray-500 truncate">
                                  {cp.packageName} · {cp.customerName || "Customer"} · {ent.remainingUnits}/{ent.totalUnits} left
                                </p>
                              </div>
                              <span className="text-[11px] font-bold text-emerald-600 shrink-0">
                                Apply Offset
                              </span>
                            </button>
                          );
                        }),
                      );
                    })()}
                  </div>
                </>
              )}
            </div>
          )}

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
                <span>
                  {jc.vertical?.replace(/_/g, " ")}
                  {jc.assignedStaff?.user?.name ? ` · ${jc.assignedStaff.user.name}` : " · Unassigned"}
                </span>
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
                {jc.stage !== "COMPLETED" && jc.stage !== "CANCELLED" && (
                  <button
                    type="button"
                    onClick={() => openSendQuoteModal(jc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-[11px] font-medium hover:bg-amber-100"
                  >
                    <DocumentTextIcon className="w-3.5 h-3.5" />
                    {jc.stage === "AWAITING_APPROVAL" ? "Revise Quote" : "Send Quote"}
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
                {(() => {
                  const { invoiceId, receiptId } = getJobDocumentIds(jc);
                  return (
                    <>
                      {invoiceId && (
                        <button
                          type="button"
                          onClick={() => setPrintModal({ type: "INVOICE", id: invoiceId, number: jc.jobNumber })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                          title="Preview & Print Invoice PDF"
                        >
                          <PrinterIcon className="w-3.5 h-3.5" />
                          Invoice PDF
                        </button>
                      )}
                      {receiptId && (
                        <button
                          type="button"
                          onClick={() => setPrintModal({ type: "SALES_RECEIPT", id: receiptId, number: jc.jobNumber })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 text-[11px] font-medium hover:bg-slate-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                          title="Preview & Print Receipt PDF"
                        >
                          <PrinterIcon className="w-3.5 h-3.5" />
                          Receipt PDF
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <select
                  aria-label="Update stage"
                  disabled={jc.stage === "COMPLETED" || jc.stage === "CANCELLED"}
                  value={jc.stage}
                  onChange={(e) => handleStageChange(jc.id, e.target.value)}
                  className="flex-1 px-2 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-xs disabled:opacity-60"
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
                <button
                  type="button"
                  onClick={() => handlePrintIntakeTag(jc)}
                  title="Quick Print Intake Tag"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 text-xs font-medium hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  <PrinterIcon className="w-3.5 h-3.5" />
                  Tag
                </button>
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

            {/* Staff Assignment / Reassignment */}
            <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-gray-800/50 border border-slate-200 dark:border-gray-700">
              <span className="text-xs font-medium text-gray-600 dark:text-gray-300">Assigned Staff</span>
              <select
                aria-label="Assign technician"
                disabled={drawerSaving || selectedCard.stage === "COMPLETED" || selectedCard.stage === "CANCELLED"}
                value={selectedCard.assignedStaffId || ""}
                onChange={async (e) => {
                  const nextStaffId = e.target.value;
                  setDrawerSaving(true);
                  try {
                    const res = await fetch("/api/services/jobcards", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ companyId: companyId || undefined, id: selectedCard.id, assignedStaffId: nextStaffId || null }),
                    });
                    if (!res.ok) {
                      const d = await res.json();
                      throw new Error(d.error || "Failed to reassign staff");
                    }
                    await fetchJobCards();
                  } catch (err: any) {
                    setError(err.message);
                  } finally {
                    setDrawerSaving(false);
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
              >
                <option value="">Unassigned</option>
                {workspaceMeta.staffList.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.jobTitle})
                  </option>
                ))}
              </select>
            </div>

            {/* Linked Package Credit Redemption */}
            {(selectedCard.booking?.customerPackageId || selectedCard.booking?.pricingModel === "PACKAGE") && (
              <div className="p-3.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 flex items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-purple-700 dark:text-purple-300">
                    Prepaid Package Booking
                  </span>
                  <p className="text-xs text-purple-900 dark:text-purple-100 mt-0.5">
                    {selectedCard.booking?.notes || "Linked to an active customer package entitlement."}
                  </p>
                </div>
                {selectedCard.booking?.customerPackageId && (
                  <button
                    type="button"
                    disabled={drawerSaving}
                    onClick={() => handleRedeemLinkedPackage(selectedCard)}
                    className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shrink-0 disabled:opacity-50"
                  >
                    Redeem 1 Session
                  </button>
                )}
              </div>
            )}

            {/* Apply Any Active Customer Package Credit (Walk-in or Booking) */}
            {(workspaceMeta.activeCustomerPackages || []).length > 0 && (
              <div className="p-3.5 rounded-xl bg-purple-50/60 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800/70 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-purple-900 dark:text-purple-200">
                    Apply Customer Package Credit
                  </span>
                  <span className="text-[10px] text-purple-600 dark:text-purple-300">
                    Matches customer or voucher (PKG-...)
                  </span>
                </div>
                <div className="relative">
                  <MagnifyingGlassIcon className="w-3.5 h-3.5 text-purple-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={drawerPackageSearch}
                    onChange={(e) => setDrawerPackageSearch(e.target.value)}
                    placeholder="Search voucher (PKG-...), customer name, or phone..."
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800 bg-white dark:bg-gray-900 text-xs"
                  />
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1">
                  {(() => {
                    const q = drawerPackageSearch.trim().toLowerCase();
                    const custPhone = String(selectedCard.customerPhone || "").trim().toLowerCase();
                    const custName = String(selectedCard.customerName || "").trim().toLowerCase();
                    const matches = (workspaceMeta.activeCustomerPackages || []).filter((cp: any) => {
                      if (q) {
                        return `${cp.voucherCode} ${cp.packageName} ${cp.customerName || ""} ${cp.customerPhone || ""}`
                          .toLowerCase()
                          .includes(q);
                      }
                      if (selectedCard.consumerId && cp.consumerId === selectedCard.consumerId) return true;
                      if (custPhone && cp.customerPhone && cp.customerPhone.toLowerCase().includes(custPhone)) return true;
                      if (custName && cp.customerName && cp.customerName.toLowerCase().includes(custName)) return true;
                      return false;
                    });
                    if (matches.length === 0) {
                      return (
                        <p className="text-[11px] text-purple-700/70 dark:text-purple-300/70 text-center py-1.5">
                          No matching active package for this customer. Search a voucher code above.
                        </p>
                      );
                    }
                    return matches.slice(0, 6).flatMap((cp: any) =>
                      (cp.entitlements || []).map((ent: any) => (
                        <button
                          key={`drawer-${cp.id}-${ent.id}`}
                          type="button"
                          disabled={drawerSaving}
                          onClick={() => handleApplyDrawerPackageOffset(selectedCard, cp, ent)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800 bg-white dark:bg-gray-900 hover:border-purple-400 text-xs flex items-center justify-between gap-2 disabled:opacity-50"
                        >
                          <div className="min-w-0">
                            <span className="font-mono text-[10px] font-bold text-purple-700 dark:text-purple-300 mr-1.5">
                              {cp.voucherCode}
                            </span>
                            <span className="font-semibold text-gray-900 dark:text-white truncate">{ent.title}</span>
                            <span className="text-[10px] text-gray-500 ml-1.5">
                              ({ent.remainingUnits}/{ent.totalUnits} left)
                            </span>
                          </div>
                          <span className="text-[11px] font-bold text-emerald-600 shrink-0">Apply Credit</span>
                        </button>
                      ))
                    );
                  })()}
                </div>
              </div>
            )}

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

              <form onSubmit={handleAddLineItem} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2">
                <select
                  value={lineItemForm.itemType}
                  onChange={(e) => {
                    setLineItemForm({ ...lineItemForm, itemType: e.target.value, productId: "" });
                    setLineItemCatalogSearch("");
                  }}
                  className="sm:col-span-3 px-2 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-xs"
                >
                  <option value="PART">PART</option>
                  <option value="LABOR">LABOR</option>
                  <option value="FEE">FEE</option>
                </select>
                {lineItemForm.itemType === "PART" && workspaceMeta.inventoryProducts.length > 0 && (
                  <div className="sm:col-span-9 space-y-1.5">
                    <div className="relative">
                      <MagnifyingGlassIcon className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={lineItemCatalogSearch}
                        onChange={(e) => setLineItemCatalogSearch(e.target.value)}
                        placeholder="Search inventory parts (deducts stock)..."
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                      />
                    </div>
                    <div className="max-h-28 overflow-y-auto space-y-1 rounded-lg border border-gray-200 dark:border-gray-800 p-1 bg-slate-50/70 dark:bg-gray-900/50">
                      {workspaceMeta.inventoryProducts
                        .filter((p) =>
                          !lineItemCatalogSearch.trim()
                            ? true
                            : p.name.toLowerCase().includes(lineItemCatalogSearch.trim().toLowerCase()),
                        )
                        .slice(0, 25)
                        .map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            disabled={p.availableQuantity <= 0}
                            onClick={() => {
                              setLineItemForm((prev) => ({
                                ...prev,
                                productId: p.id,
                                description: p.name,
                                unitCost: String(p.sellingPrice),
                              }));
                              setLineItemCatalogSearch("");
                            }}
                            className={`w-full text-left px-2 py-1 rounded text-xs flex items-center justify-between gap-2 transition disabled:opacity-40 ${
                              lineItemForm.productId === p.id
                                ? "bg-indigo-100 dark:bg-indigo-950 font-semibold"
                                : "hover:bg-white dark:hover:bg-gray-800"
                            }`}
                          >
                            <span className="truncate">{p.name}</span>
                            <span className="text-[11px] text-gray-500 shrink-0">
                              Avail: {p.availableQuantity} · KES {Number(p.sellingPrice).toLocaleString()}
                            </span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}
                {lineItemForm.itemType === "LABOR" && workspaceMeta.serviceListings.length > 0 && (
                  <div className="sm:col-span-9 space-y-1.5">
                    <div className="relative">
                      <MagnifyingGlassIcon className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={lineItemCatalogSearch}
                        onChange={(e) => setLineItemCatalogSearch(e.target.value)}
                        placeholder="Search Services or Packages to auto-fill labor & price..."
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                      />
                    </div>
                    <div className="max-h-28 overflow-y-auto space-y-1 rounded-lg border border-gray-200 dark:border-gray-800 p-1 bg-slate-50/70 dark:bg-gray-900/50">
                      {workspaceMeta.serviceListings
                        .filter((s) =>
                          !lineItemCatalogSearch.trim()
                            ? true
                            : `${s.name} ${s.itemType || ""} ${s.category || ""}`
                                .toLowerCase()
                                .includes(lineItemCatalogSearch.trim().toLowerCase()),
                        )
                        .slice(0, 25)
                        .map((s) => {
                          const price = Number(s.finalPrice || s.sellingPrice || 0);
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setLineItemForm((prev) => ({
                                  ...prev,
                                  description: s.name,
                                  unitCost: String(price),
                                }));
                                setLineItemCatalogSearch("");
                              }}
                              className="w-full text-left px-2 py-1 rounded text-xs flex items-center justify-between gap-2 hover:bg-white dark:hover:bg-gray-800 transition"
                            >
                              <span className="truncate">
                                <span className="px-1 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[9px] font-bold mr-1.5">
                                  {(s.itemType || "SERVICE").toUpperCase()}
                                </span>
                                {s.name}
                              </span>
                              <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                                KES {price.toLocaleString()}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
                <input
                  required
                  placeholder="Description"
                  value={lineItemForm.description}
                  onChange={(e) => setLineItemForm({ ...lineItemForm, description: e.target.value })}
                  className={`${lineItemForm.itemType === "PART" && workspaceMeta.inventoryProducts.length > 0 ? "sm:col-span-6" : "sm:col-span-4"} px-2 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-xs`}
                />
                <input
                  type="number"
                  min={1}
                  step={lineItemForm.itemType === "PART" && lineItemForm.productId ? 1 : "any"}
                  required
                  placeholder="Qty"
                  value={lineItemForm.quantity}
                  onChange={(e) => setLineItemForm({ ...lineItemForm, quantity: e.target.value })}
                  className="sm:col-span-3 px-2 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-xs"
                />
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Unit KES"
                  value={lineItemForm.unitCost}
                  onChange={(e) => setLineItemForm({ ...lineItemForm, unitCost: e.target.value })}
                  className="sm:col-span-3 px-2 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-xs"
                />
                <button
                  type="submit"
                  disabled={drawerSaving}
                  className="sm:col-span-12 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                >
                  + Add Line Item
                </button>
              </form>
            </div>

            {/* Documents & PDF Printing */}
            {(() => {
              const { invoiceId, receiptId, latestQuote } = getJobDocumentIds(selectedCard);
              if (!invoiceId && !receiptId && !latestQuote) return null;
              return (
                <div className="space-y-2 border-t border-gray-200 dark:border-gray-800 pt-4">
                  <h4 className="text-sm font-semibold text-gray-900 dark:text-white">Documents &amp; PDF Printing</h4>
                  <div className="flex flex-wrap gap-2">
                    {invoiceId && (
                      <button
                        type="button"
                        onClick={() => setPrintModal({ type: "INVOICE", id: invoiceId, number: selectedCard.jobNumber })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100"
                      >
                        <PrinterIcon className="w-4 h-4" />
                        Print / Download Invoice (A4)
                      </button>
                    )}
                    {receiptId && (
                      <button
                        type="button"
                        onClick={() => setPrintModal({ type: "SALES_RECEIPT", id: receiptId, number: selectedCard.jobNumber })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
                      >
                        <PrinterIcon className="w-4 h-4" />
                        Print / Download Receipt
                      </button>
                    )}
                    {latestQuote && (
                      <button
                        type="button"
                        onClick={() =>
                          setPrintModal({
                            type: "QUOTATION",
                            id: latestQuote.id,
                            number: latestQuote.quotationNumber || selectedCard.jobNumber,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100"
                      >
                        <PrinterIcon className="w-4 h-4" />
                        Print / Download Quote
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Linked Quotations */}
            {Array.isArray(selectedCard.quotations) && selectedCard.quotations.length > 0 && (
              <div className="space-y-2 border-t border-gray-200 dark:border-gray-800 pt-4">
                <h4 className="text-sm font-semibold text-gray-900 dark:text-white">Linked Quotations</h4>
                {selectedCard.quotations.map((q: any) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between gap-2 text-xs p-2.5 rounded-lg bg-slate-50 dark:bg-gray-800"
                  >
                    <span className="font-mono font-semibold">{q.quotationNumber}</span>
                    <span>{q.status}</span>
                    <span className="font-semibold">KES {Number(q.totalAmount || 0).toLocaleString()}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setPrintModal({
                            type: "QUOTATION",
                            id: q.id,
                            number: q.quotationNumber || selectedCard.jobNumber,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-gray-300 dark:border-gray-600 text-[11px] hover:bg-gray-100 dark:hover:bg-gray-700"
                      >
                        <PrinterIcon className="w-3 h-3" />
                        PDF
                      </button>
                        {
                          q.convertedInvoiceId ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPrintModal({
                                  type: "INVOICE",
                                  id: q.convertedInvoiceId,
                                  number: q.quotationNumber || selectedCard.jobNumber,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-300 text-emerald-700 text-[11px] hover:bg-emerald-50"
                            >
                              <PrinterIcon className="w-3 h-3" />
                              Invoice
                            </button>
                      ) : q.status === "ACCEPTED" ? (
                      <button
                        type="button"
                        disabled={convertingQuoteId === q.id}
                        onClick={() => handleConvertQuoteToInvoice(q, selectedCard.jobNumber)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-indigo-300 bg-indigo-50 text-indigo-700 text-[11px] font-medium hover:bg-indigo-100 disabled:opacity-50"
                      >
                        <DocumentTextIcon className="w-3 h-3" />
                        {convertingQuoteId === q.id ? "Converting..." : "Convert to Invoice"}
                      </button>
                      ) : null}
                    </div>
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
            {quoteError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                {quoteError}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">
                Quoted Total Amount (KES)
                {Array.isArray(quoteCard.lineItems) && quoteCard.lineItems.length > 0 && (
                  <span className="ml-1 font-normal text-indigo-600">
                    (auto-calculated from {quoteCard.lineItems.length} line items)
                  </span>
                )}
              </label>
              <input
                type="number"
                required
                min={0}
                readOnly={Array.isArray(quoteCard.lineItems) && quoteCard.lineItems.length > 0}
                value={quoteAmount}
                onChange={(e) => setQuoteAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent text-sm read-only:bg-slate-50 dark:read-only:bg-gray-800/50"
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
                disabled={quoteSubmitting}
                onClick={() => {
                  setQuoteCard(null);
                  setQuoteError("");
                }}
                className="px-4 py-2 rounded-lg border border-gray-300 text-sm disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={quoteSubmitting}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
              >
                {quoteSubmitting ? "Sending..." : "Create Quotation & Send"}
              </button>
            </div>
          </form>
        </div>
      )}
      {printModal && companyId && (
        <DocumentPdfPreviewModal
          isOpen={true}
          onClose={() => setPrintModal(null)}
          documentType={printModal.type}
          documentId={printModal.id}
          documentNumber={printModal.number}
          companySlug={slug}
          companyId={companyId}
        />
      )}
    </div>
  );
}
