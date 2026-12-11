"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  ArrowsRightLeftIcon,
  PlusIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  XMarkIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  BuildingStorefrontIcon,
  UserIcon,
  PrinterIcon,
  ChevronRightIcon,
  TrashIcon,
  CameraIcon,
  TruckIcon,
  CubeIcon,
  MinusIcon,
} from "@heroicons/react/24/outline";
import {
  executeUnifiedPrint,
  NormalizedPrintPayload,
} from "@/lib/printing/unifiedPrintClient";
import {
  useBarcodeScannerWedge,
  scanAudio,
} from "@/lib/pos/useBarcodeScannerWedge";
import POSCameraBarcodeScannerModal from "@/components/pos/POSCameraBarcodeScannerModal";

interface SisterStore {
  id: string;
  name: string;
  slug: string;
  address?: string;
}

interface SalesAgentOption {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  loginCode?: string;
}

interface BranchLocation {
  id: string;
  name: string;
  address?: string;
}

interface InventoryProductOption {
  id: string;
  name: string;
  sku: string;
  barcode?: string;
  costPrice: number;
  sellingPrice: number;
  stock: number;
  image?: string | null;
}

interface TransferItem {
  id?: string;
  productId?: string;
  description: string;
  sku?: string;
  quantityRequested: number;
  quantityDispatched?: number;
  quantityReceived?: number;
  unitCost?: number;
  product?: {
    id: string;
    name: string;
    sku?: string;
    images?: any[];
  };
}

interface StockTransferMeta {
  destinationType: "STORE" | "AGENT" | "LOCATION";
  toCompanyId?: string;
  toCompanyName?: string;
  toAgentId?: string;
  toAgentName?: string;
  toLocationId?: string;
  toLocationName?: string;
  userNotes?: string;
}

interface StockTransfer {
  id: string;
  transferNumber: string;
  status: string;
  companyId: string;
  fromLocationId?: string;
  toLocationId?: string;
  notes?: string;
  dispatchedAt?: string;
  receivedAt?: string;
  createdAt: string;
  company?: { id: string; name: string; currency?: string };
  meta: StockTransferMeta;
  items: TransferItem[];
}

const STATUS_CONFIG: Record<
  string,
  { label: string; badgeClass: string; dotClass: string }
> = {
  DRAFT: {
    label: "Draft",
    badgeClass:
      "bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700",
    dotClass: "bg-zinc-400",
  },
  REQUESTED: {
    label: "Requested",
    badgeClass:
      "bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-500/25",
    dotClass: "bg-sky-500",
  },
  APPROVED: {
    label: "Approved",
    badgeClass:
      "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/25",
    dotClass: "bg-indigo-500",
  },
  IN_TRANSIT: {
    label: "In Transit",
    badgeClass:
      "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/25",
    dotClass: "bg-amber-500",
  },
  RECEIVED: {
    label: "Received",
    badgeClass:
      "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/25",
    dotClass: "bg-emerald-500",
  },
  REJECTED: {
    label: "Rejected",
    badgeClass:
      "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/25",
    dotClass: "bg-rose-500",
  },
  CANCELLED: {
    label: "Cancelled",
    badgeClass:
      "bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-500 border-zinc-200 dark:border-zinc-800",
    dotClass: "bg-zinc-500",
  },
};

const NEXT_ACTIONS: Record<string, string[]> = {
  REQUESTED: ["APPROVE", "REJECT"],
  APPROVED: ["DISPATCH", "CANCEL"],
  IN_TRANSIT: ["RECEIVE", "CANCEL"],
};

const LIFECYCLE_STEPS = ["REQUESTED", "APPROVED", "IN_TRANSIT", "RECEIVED"];

export default function StockTransferClient({
  companyId,
  slug,
}: {
  companyId: string;
  slug: string;
}) {
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [sisterStores, setSisterStores] = useState<SisterStore[]>([]);
  const [salesAgents, setSalesAgents] = useState<SalesAgentOption[]>([]);
  const [locations, setLocations] = useState<BranchLocation[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<
    InventoryProductOption[]
  >([]);
  const [currentCompany, setCurrentCompany] = useState<any>(null);

  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<StockTransfer | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [catalogSearch, setCatalogSearch] = useState("");
  const [showCatalogDropdown, setShowCatalogDropdown] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [showCameraScanner, setShowCameraScanner] = useState(false);

  // New transfer form state
  const [destinationMode, setDestinationMode] = useState<
    "STORE" | "AGENT" | "LOCATION"
  >("STORE");
  const [selectedDestinationId, setSelectedDestinationId] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formItems, setFormItems] = useState<
    Array<{
      productId: string;
      description: string;
      sku: string;
      quantityRequested: number;
      unitCost: number;
      availableStock: number;
    }>
  >([]);

  // Receive form state
  const [receiveItems, setReceiveItems] = useState<Record<string, number>>({});

  const showToast = useCallback((msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`/api/stock-transfer?companyId=${companyId}`);
      const data = await r.json();
      setTransfers(data.transfers ?? []);
      setSisterStores(data.destinations?.stores ?? []);
      setSalesAgents(data.destinations?.agents ?? []);
      setLocations(data.destinations?.locations ?? []);
      setCatalogProducts(data.products ?? []);
      setCurrentCompany(data.company ?? null);
    } catch (err: any) {
      showToast(err.message || "Failed to load transfers", false);
    } finally {
      setLoading(false);
    }
  }, [companyId, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (destinationMode === "STORE" && sisterStores.length > 0) {
      setSelectedDestinationId((prev) =>
        sisterStores.some((s) => s.id === prev) ? prev : sisterStores[0].id
      );
    } else if (destinationMode === "AGENT" && salesAgents.length > 0) {
      setSelectedDestinationId((prev) =>
        salesAgents.some((a) => a.id === prev) ? prev : salesAgents[0].id
      );
    } else if (destinationMode === "LOCATION" && locations.length > 0) {
      setSelectedDestinationId((prev) =>
        locations.some((l) => l.id === prev) ? prev : locations[0].id
      );
    } else {
      setSelectedDestinationId("");
    }
  }, [destinationMode, sisterStores, salesAgents, locations]);

  // Reset receive overrides when opening a transfer
  useEffect(() => {
    if (selected?.status === "IN_TRANSIT") {
      const initial: Record<string, number> = {};
      selected.items.forEach((it) => {
        if (it.id) {
          initial[it.id] = it.quantityDispatched ?? it.quantityRequested;
        }
      });
      setReceiveItems(initial);
    } else {
      setReceiveItems({});
    }
  }, [selected]);

  const metrics = useMemo(() => {
    const inTransit = transfers.filter((t) => t.status === "IN_TRANSIT").length;
    const received = transfers.filter((t) => t.status === "RECEIVED").length;
    const activeUnits = transfers
      .filter((t) => t.status !== "CANCELLED" && t.status !== "REJECTED")
      .reduce(
        (acc, t) =>
          acc + t.items.reduce((sum, item) => sum + item.quantityRequested, 0),
        0
      );
    return {
      total: transfers.length,
      inTransit,
      received,
      activeUnits,
    };
  }, [transfers]);

  const filtered = useMemo(() => {
    return transfers.filter((t) => {
      const matchFilter = filter === "ALL" || t.status === filter;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        t.transferNumber.toLowerCase().includes(q) ||
        (t.meta?.toCompanyName &&
          t.meta.toCompanyName.toLowerCase().includes(q)) ||
        (t.meta?.toAgentName &&
          t.meta.toAgentName.toLowerCase().includes(q)) ||
        (t.meta?.toLocationName &&
          t.meta.toLocationName.toLowerCase().includes(q));
      return matchFilter && matchSearch;
    });
  }, [transfers, filter, search]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return catalogProducts.slice(0, 12);
    return catalogProducts
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku?.toLowerCase().includes(q) ||
          p.barcode?.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [catalogProducts, catalogSearch]);

  const handleAddProductLine = useCallback((prod: InventoryProductOption) => {
    setFormItems((prev) => {
      const existingIdx = prev.findIndex((i) => i.productId === prod.id);
      if (existingIdx >= 0) {
        const next = [...prev];
        next[existingIdx] = {
          ...next[existingIdx],
          quantityRequested: next[existingIdx].quantityRequested + 1,
        };
        return next;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          description: prod.name,
          sku: prod.sku,
          quantityRequested: 1,
          unitCost: prod.costPrice || 0,
          availableStock: prod.stock,
        },
      ];
    });
  }, []);

  const handleRemoveProductLine = (idx: number) => {
    setFormItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleBarcodeScan = useCallback(
    (barcode: string) => {
      const clean = barcode.trim().toLowerCase();
      const matched = catalogProducts.find(
        (p) =>
          p.barcode?.toLowerCase() === clean ||
          p.sku?.toLowerCase() === clean ||
          p.id?.toLowerCase() === clean
      );
      if (matched) {
        handleAddProductLine(matched);
        scanAudio.playSuccess();
        showToast(`Scanned ${matched.name} (+1)`);
      } else {
        scanAudio.playError();
        showToast(`Unrecognized barcode: "${barcode}"`, false);
      }
    },
    [catalogProducts, handleAddProductLine, showToast]
  );

  useBarcodeScannerWedge({
    enabled: showNew && !showCameraScanner,
    onScan: handleBarcodeScan,
  });

  const handleUpdateItemQuantity = (idx: number, qty: number) => {
    setFormItems((prev) =>
      prev.map((item, i) =>
        i === idx ? { ...item, quantityRequested: Math.max(1, qty) } : item
      )
    );
  };

  const createTransfer = async () => {
    if (formItems.length === 0) {
      showToast("Add at least one product before submitting.", false);
      return;
    }

    if (!selectedDestinationId) {
      showToast("Select a destination first.", false);
      return;
    }

    setSaving(true);
    try {
      let toCompanyName = "";
      let toAgentName = "";
      let toLocationName = "";

      if (destinationMode === "STORE") {
        toCompanyName =
          sisterStores.find((s) => s.id === selectedDestinationId)?.name ||
          "Sister Store";
      } else if (destinationMode === "AGENT") {
        toAgentName =
          salesAgents.find((a) => a.id === selectedDestinationId)?.name ||
          "Sales Agent";
      } else {
        toLocationName =
          locations.find((l) => l.id === selectedDestinationId)?.name ||
          "Branch Location";
      }

      const payload = {
        companyId,
        destinationType: destinationMode,
        toCompanyId: destinationMode === "STORE" ? selectedDestinationId : undefined,
        toCompanyName: destinationMode === "STORE" ? toCompanyName : undefined,
        toAgentId: destinationMode === "AGENT" ? selectedDestinationId : undefined,
        toAgentName: destinationMode === "AGENT" ? toAgentName : undefined,
        toLocationId:
          destinationMode === "LOCATION" ? selectedDestinationId : undefined,
        toLocationName:
          destinationMode === "LOCATION" ? toLocationName : undefined,
        notes: formNotes,
        items: formItems.map((item) => ({
          productId: item.productId,
          description: item.description,
          sku: item.sku,
          quantityRequested: item.quantityRequested,
          unitCost: item.unitCost,
        })),
      };

      const res = await fetch("/api/stock-transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create transfer");

      showToast(`Transfer ${data.transfer.transferNumber} created`);
      setShowNew(false);
      setFormItems([]);
      setFormNotes("");
      setCatalogSearch("");
      load();
    } catch (e: any) {
      showToast(e.message, false);
    } finally {
      setSaving(false);
    }
  };

  const doAction = async (id: string, action: string) => {
    setSaving(true);
    try {
      const ri =
        action === "RECEIVE" && selected
          ? selected.items.map((it) => ({
              itemId: it.id,
              quantityReceived:
                receiveItems[it.id!] !== undefined
                  ? receiveItems[it.id!]
                  : it.quantityDispatched ?? it.quantityRequested,
              productId: it.productId,
            }))
          : undefined;

      const r = await fetch("/api/stock-transfer", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, companyId, action, receivedItems: ri }),
      });

      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Action failed");

      showToast(`Transfer updated: ${action}`);
      setSelected(data.transfer);
      load();
    } catch (e: any) {
      showToast(e.message, false);
    } finally {
      setSaving(false);
    }
  };

  const formatDestinationLabel = (transfer: StockTransfer) => {
    const meta = transfer.meta;
    if (meta?.destinationType === "STORE") {
      return meta.toCompanyName || "Sister Store";
    }
    if (meta?.destinationType === "AGENT") {
      return meta.toAgentName || "Sales Agent";
    }
    return meta?.toLocationName || "Branch Location";
  };

  const getDestinationTypeText = (transfer: StockTransfer) => {
    const type = transfer.meta?.destinationType;
    if (type === "STORE") return "Sister Store";
    if (type === "AGENT") return "Sales Agent";
    return "Branch Location";
  };

  const generateWaybillHtml = useCallback(
    (t: StockTransfer) => {
      const destination = formatDestinationLabel(t);
      const itemsRows = t.items
        .map(
          (it, i) => `
        <tr>
          <td style="padding: 8px; border: 1px solid #e4e4e7; text-align: center;">${i + 1}</td>
          <td style="padding: 8px; border: 1px solid #e4e4e7; font-weight: 600;">${it.description}</td>
          <td style="padding: 8px; border: 1px solid #e4e4e7; font-family: monospace;">${it.sku || "-"}</td>
          <td style="padding: 8px; border: 1px solid #e4e4e7; text-align: center; font-weight: 700;">${it.quantityRequested}</td>
          <td style="padding: 8px; border: 1px solid #e4e4e7; text-align: center;">${it.quantityDispatched ?? it.quantityRequested}</td>
          <td style="padding: 8px; border: 1px solid #e4e4e7; text-align: center;">${it.quantityReceived ?? "-"}</td>
        </tr>
      `
        )
        .join("");

      return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Waybill - ${t.transferNumber}</title>
          <style>
            @page { size: A4 portrait; margin: 15mm; }
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #18181b; margin: 0; padding: 10px; }
            .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0d9488; padding-bottom: 12px; margin-bottom: 20px; }
            .logo-title { font-size: 20px; font-weight: 800; color: #0f766e; }
            .sub-title { font-size: 11px; text-transform: uppercase; color: #71717a; font-weight: 700; }
            .badge { display: inline-block; padding: 4px 10px; border-radius: 6px; background: #f0fdfa; color: #0f766e; border: 1px solid #99f6e4; font-weight: 700; font-size: 11px; margin-top: 4px; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; }
            .card { background: #fafafa; border: 1px solid #e4e4e7; border-radius: 10px; padding: 12px; }
            .card h4 { margin: 0 0 6px 0; font-size: 10px; text-transform: uppercase; color: #71717a; letter-spacing: 0.05em; }
            .card p { margin: 0; font-size: 14px; font-weight: 700; color: #18181b; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 12px; }
            th { background: #0f766e; color: white; padding: 8px; text-align: left; }
            .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 40px; }
            .sig-box { border-top: 1px solid #3f3f46; padding-top: 8px; font-size: 11px; color: #52525b; text-align: center; line-height: 1.6; }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="logo-title">${currentCompany?.name || "SALESMANPRO STORE"}</div>
              <div class="sub-title">Stock Transfer Dispatch &amp; Waybill</div>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 18px; font-weight: 800; font-family: monospace;">${t.transferNumber}</div>
              <div class="badge">${t.status}</div>
            </div>
          </div>

          <div class="grid">
            <div class="card">
              <h4>Origin Store</h4>
              <p>${currentCompany?.name || "Main Store"}</p>
              <div style="font-size: 11px; color: #71717a; margin-top: 4px;">Created: ${new Date(t.createdAt).toLocaleDateString()}</div>
            </div>
            <div class="card">
              <h4>Destination (${getDestinationTypeText(t)})</h4>
              <p>${destination}</p>
              <div style="font-size: 11px; color: #71717a; margin-top: 4px;">Slug: ${slug}</div>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th style="width: 32px; text-align: center;">#</th>
                <th>Item Description</th>
                <th>SKU</th>
                <th style="text-align: center;">Req</th>
                <th style="text-align: center;">Disp</th>
                <th style="text-align: center;">Recv</th>
              </tr>
            </thead>
            <tbody>
              ${itemsRows}
            </tbody>
          </table>

          ${
            t.notes || t.meta?.userNotes
              ? `<div style="font-size: 12px; background: #fafafa; border: 1px solid #e4e4e7; padding: 10px 12px; border-radius: 8px; margin-bottom: 20px;">
                  <strong>Notes:</strong> ${t.meta?.userNotes || t.notes}
                </div>`
              : ""
          }

          <div class="signatures">
            <div class="sig-box">
              <strong>DISPATCHED BY</strong><br>
              Name: ________________________<br>
              Signature &amp; Date: ____________
            </div>
            <div class="sig-box">
              <strong>RECEIVED &amp; VERIFIED BY</strong><br>
              Name: ________________________<br>
              Signature &amp; Date: ____________
            </div>
          </div>
        </body>
      </html>
    `;
    },
    [currentCompany, slug]
  );

  const handlePrintWaybill = async (t: StockTransfer) => {
    const html = generateWaybillHtml(t);
    const payload: NormalizedPrintPayload = {
      protocolVersion: 1,
      jobId: `WAYBILL-${t.transferNumber}`,
      actionKey: "LOGISTICS_SLIP",
      documentType: "STOCK_TRANSFER_WAYBILL",
      documentId: t.transferNumber,
      companyId,
      createdAt: new Date().toISOString(),
      document: {
        number: t.transferNumber,
        date: new Date().toISOString(),
        cashierName: "Store Manager",
        orderType: "WAYBILL",
        items: t.items.map((it) => ({
          name: it.description,
          sku: it.sku || "",
          quantity: it.quantityDispatched || it.quantityRequested,
          price: it.unitCost || 0,
          total:
            (it.unitCost || 0) *
            (it.quantityDispatched || it.quantityRequested),
        })),
        totals: {
          subtotal: 0,
          total: 0,
          currency: currentCompany?.currency || "KES",
        },
        footer: `Stock Transfer Waybill • ${t.transferNumber}`,
      },
    };

    try {
      await executeUnifiedPrint(payload, html);
      showToast("Waybill sent to print queue");
    } catch {
      const printFrame = document.createElement("iframe");
      printFrame.style.position = "fixed";
      printFrame.style.width = "0";
      printFrame.style.height = "0";
      printFrame.style.border = "0";
      document.body.appendChild(printFrame);
      const frameDoc = printFrame.contentWindow?.document;
      if (frameDoc) {
        frameDoc.open();
        frameDoc.write(html);
        frameDoc.close();
        printFrame.contentWindow?.focus();
        printFrame.contentWindow?.print();
        setTimeout(() => document.body.removeChild(printFrame), 2000);
      }
    }
  };

  const totalDraftUnits = useMemo(
    () => formItems.reduce((sum, item) => sum + item.quantityRequested, 0),
    [formItems]
  );

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 p-4 sm:p-6 lg:p-8 transition-colors">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Toast Banner */}
        {toast && (
          <div
            role="status"
            className={`fixed bottom-5 right-5 sm:top-5 sm:bottom-auto z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl border text-xs sm:text-sm font-semibold shadow-lg ${
              toast.ok
                ? "bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950 border-emerald-700 dark:border-emerald-400"
                : "bg-rose-600 dark:bg-rose-500 text-white border-rose-700 dark:border-rose-400"
            }`}
          >
            {toast.ok ? (
              <CheckCircleIcon className="h-5 w-5 shrink-0 stroke-[2.2]" />
            ) : (
              <XMarkIcon className="h-5 w-5 shrink-0 stroke-[2.2]" />
            )}
            <span>{toast.msg}</span>
          </div>
        )}

        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-500/25 flex items-center justify-center shrink-0">
              <ArrowsRightLeftIcon className="h-6 w-6 stroke-[2]" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
                Stock Transfers &amp; Dispatch
              </h1>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
                Move stock between stores, depots, and field agents for{" "}
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                  {currentCompany?.name || "Current Store"}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={load}
              className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 transition cursor-pointer"
              title="Refresh transfers"
              aria-label="Refresh transfers"
            >
              <ArrowPathIcon
                className={`h-4 w-4 ${loading ? "animate-spin text-teal-600 dark:text-teal-400" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={() => setShowNew(true)}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 dark:bg-teal-500 dark:hover:bg-teal-400 active:scale-[0.99] text-white dark:text-zinc-950 font-bold text-xs sm:text-sm transition cursor-pointer"
            >
              <PlusIcon className="h-4 w-4 stroke-[2.5]" />
              <span>New Transfer</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 block">
              All Transfers
            </span>
            <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white mt-1 block">
              {metrics.total}
            </span>
          </div>

          <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 block">
              In Transit
            </span>
            <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white mt-1 block">
              {metrics.inTransit}
            </span>
          </div>

          <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">
              Received
            </span>
            <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white mt-1 block">
              {metrics.received}
            </span>
          </div>

          <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4">
            <span className="text-[11px] font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400 block">
              Active Units Moved
            </span>
            <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white mt-1 block">
              {metrics.activeUnits.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Filter Pills & Search Bar */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {["ALL", "REQUESTED", "APPROVED", "IN_TRANSIT", "RECEIVED"].map(
              (s) => {
                const active = filter === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setFilter(s)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition cursor-pointer ${
                      active
                        ? "bg-teal-600 dark:bg-teal-500 text-white dark:text-zinc-950 border-teal-600 dark:border-teal-400"
                        : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700"
                    }`}
                  >
                    {s === "ALL" ? "All Transfers" : STATUS_CONFIG[s]?.label}
                  </button>
                );
              }
            )}
          </div>

          <div className="relative w-full md:w-72">
            <MagnifyingGlassIcon className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search transfer #, store, agent, depot..."
              className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-zinc-900 dark:text-white placeholder-zinc-400 outline-none focus:border-teal-500 transition"
            />
          </div>
        </div>

        {/* Transfers List */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-zinc-400">
            <ArrowPathIcon className="h-8 w-8 animate-spin text-teal-600 dark:text-teal-400 mb-3" />
            <span className="text-xs font-semibold">
              Loading stock transfers...
            </span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 px-4 bg-white dark:bg-zinc-900/60 rounded-2xl border border-zinc-200 dark:border-zinc-800">
            <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-400 flex items-center justify-center mx-auto mb-3">
              <ArrowsRightLeftIcon className="h-6 w-6" />
            </div>
            <p className="text-sm font-bold text-zinc-800 dark:text-zinc-200">
              No matching stock transfers
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm mx-auto">
              Create a new transfer to dispatch inventory to a sister store,
              branch location, or sales agent.
            </p>
            <button
              type="button"
              onClick={() => setShowNew(true)}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold transition cursor-pointer"
            >
              <PlusIcon className="h-4 w-4 stroke-[2.5]" />
              <span>Create First Transfer</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filtered.map((t) => {
              const sc = STATUS_CONFIG[t.status] || STATUS_CONFIG.DRAFT;
              const totalUnits = t.items.reduce(
                (s, i) => s + i.quantityRequested,
                0
              );
              const destinationLabel = formatDestinationLabel(t);

              return (
                <div
                  key={t.id}
                  onClick={() => setSelected(t)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelected(t);
                    }
                  }}
                  className="bg-white dark:bg-zinc-900/70 hover:bg-zinc-50/90 dark:hover:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-teal-500/60 rounded-2xl p-4 sm:p-5 transition cursor-pointer flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3.5">
                      <div>
                        <span className="font-mono text-sm font-extrabold text-zinc-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-400 transition">
                          {t.transferNumber}
                        </span>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {new Date(t.createdAt).toLocaleDateString()} •{" "}
                          {new Date(t.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${sc.badgeClass}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${sc.dotClass}`}
                        />
                        {sc.label}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800/80 mb-3.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-zinc-400 dark:text-zinc-500 font-medium">
                          Origin
                        </span>
                        <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                          {currentCompany?.name || "Main Store"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-zinc-400 dark:text-zinc-500 font-medium">
                          Destination ({getDestinationTypeText(t)})
                        </span>
                        <span className="font-bold text-teal-600 dark:text-teal-400 truncate">
                          {destinationLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 pt-3 border-t border-zinc-100 dark:border-zinc-800/80">
                    <span className="font-mono tabular-nums">
                      <strong className="text-zinc-900 dark:text-zinc-200">
                        {t.items.length}
                      </strong>{" "}
                      {t.items.length === 1 ? "line" : "lines"} •{" "}
                      <strong className="text-zinc-900 dark:text-zinc-200">
                        {totalUnits}
                      </strong>{" "}
                      units
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-teal-600 dark:text-teal-400 group-hover:translate-x-0.5 transition">
                      Inspect
                      <ChevronRightIcon className="h-3.5 w-3.5 stroke-[2.5]" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ================= TRANSFER DETAIL DRAWER ================= */}
        {selected && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-end bg-zinc-950/60 dark:bg-black/75 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelected(null);
            }}
          >
            <div className="w-full sm:max-w-xl h-[92dvh] sm:h-full bg-white dark:bg-zinc-950 border-t sm:border-t-0 sm:border-l border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-none overflow-hidden flex flex-col justify-between">
              {/* Drawer Header */}
              <div className="px-5 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 flex items-center justify-between shrink-0">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-lg sm:text-xl font-black font-mono text-zinc-900 dark:text-white">
                      {selected.transferNumber}
                    </h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        STATUS_CONFIG[selected.status]?.badgeClass ||
                        STATUS_CONFIG.DRAFT.badgeClass
                      }`}
                    >
                      {STATUS_CONFIG[selected.status]?.label || selected.status}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Created {new Date(selected.createdAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePrintWaybill(selected)}
                    className="p-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 text-teal-600 dark:text-teal-400 transition cursor-pointer"
                    title="Print Waybill"
                    aria-label="Print Waybill"
                  >
                    <PrinterIcon className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="p-2 rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                    aria-label="Close details"
                  >
                    <XMarkIcon className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Drawer Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
                {/* Lifecycle Stepper */}
                {!["REJECTED", "CANCELLED"].includes(selected.status) && (
                  <div className="grid grid-cols-4 gap-1.5 p-2 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
                    {LIFECYCLE_STEPS.map((step, index) => {
                      const currentIdx = LIFECYCLE_STEPS.indexOf(
                        selected.status
                      );
                      const completed = currentIdx >= index;
                      return (
                        <div
                          key={step}
                          className={`py-2 px-1.5 rounded-xl text-center border transition ${
                            completed
                              ? "bg-teal-600 dark:bg-teal-500 text-white dark:text-zinc-950 border-teal-600 dark:border-teal-400"
                              : "bg-white dark:bg-zinc-950 text-zinc-400 border-zinc-200 dark:border-zinc-800"
                          }`}
                        >
                          <span className="text-[10px] font-extrabold uppercase tracking-wider block truncate">
                            {STATUS_CONFIG[step]?.label || step}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Routing Card */}
                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500 dark:text-zinc-400 font-medium">
                      From Store
                    </span>
                    <span className="font-bold text-zinc-900 dark:text-white">
                      {currentCompany?.name || "Main Store"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500 dark:text-zinc-400 font-medium">
                      To ({getDestinationTypeText(selected)})
                    </span>
                    <span className="font-bold text-teal-600 dark:text-teal-400">
                      {formatDestinationLabel(selected)}
                    </span>
                  </div>
                  {selected.dispatchedAt && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-500 dark:text-zinc-400 font-medium">
                        Dispatched
                      </span>
                      <span className="font-mono text-amber-600 dark:text-amber-400">
                        {new Date(selected.dispatchedAt).toLocaleString()}
                      </span>
                    </div>
                  )}
                  {selected.receivedAt && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-500 dark:text-zinc-400 font-medium">
                        Received
                      </span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400">
                        {new Date(selected.receivedAt).toLocaleString()}
                      </span>
                    </div>
                  )}
                </div>

                {/* Items Breakdown */}
                <div className="rounded-2xl bg-white dark:bg-zinc-900/40 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                  <div className="px-4 py-3 bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                      Line Items ({selected.items.length})
                    </span>
                    <span className="text-xs font-mono font-bold text-zinc-500 dark:text-zinc-400">
                      {selected.items.reduce(
                        (s, i) => s + i.quantityRequested,
                        0
                      )}{" "}
                      units
                    </span>
                  </div>

                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {selected.items.map((it, idx) => {
                      const expectedQty =
                        it.quantityDispatched ?? it.quantityRequested;
                      return (
                        <div key={it.id || idx} className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white">
                                {it.description}
                              </p>
                              <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
                                {it.sku || "NO SKU"}
                              </p>
                            </div>

                            <div className="text-right text-xs font-mono tabular-nums shrink-0">
                              <span className="font-bold text-zinc-900 dark:text-white block">
                                Req: {it.quantityRequested}
                              </span>
                              {it.quantityDispatched != null && (
                                <span className="text-amber-600 dark:text-amber-400 block text-[11px]">
                                  Disp: {it.quantityDispatched}
                                </span>
                              )}
                              {it.quantityReceived != null && (
                                <span className="text-emerald-600 dark:text-emerald-400 block text-[11px]">
                                  Recv: {it.quantityReceived}
                                </span>
                              )}
                            </div>
                          </div>

                          {selected.status === "IN_TRANSIT" && it.id && (
                            <div className="pt-2 flex items-center justify-between gap-3 bg-zinc-50 dark:bg-zinc-900/80 p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800">
                              <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                                Verified Received Qty:
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReceiveItems((r) => ({
                                      ...r,
                                      [it.id!]: expectedQty,
                                    }))
                                  }
                                  className="px-2 py-1 text-[10px] font-bold rounded-lg bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-300 dark:hover:bg-zinc-700 transition cursor-pointer"
                                >
                                  Full ({expectedQty})
                                </button>
                                <input
                                  type="number"
                                  min={0}
                                  max={expectedQty}
                                  value={receiveItems[it.id] ?? expectedQty}
                                  onChange={(e) =>
                                    setReceiveItems((r) => ({
                                      ...r,
                                      [it.id!]: Math.max(
                                        0,
                                        parseInt(e.target.value, 10) || 0
                                      ),
                                    }))
                                  }
                                  className="w-20 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1 text-xs font-mono font-bold text-center text-zinc-900 dark:text-white outline-none focus:border-teal-500"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {(selected.meta?.userNotes || selected.notes) && (
                  <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 text-xs">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 block mb-1">
                      Dispatch Notes
                    </span>
                    <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      {selected.meta?.userNotes || selected.notes}
                    </p>
                  </div>
                )}
              </div>

              {/* Drawer Action Footer */}
              {(NEXT_ACTIONS[selected.status] ?? []).length > 0 && (
                <div className="px-5 sm:px-6 py-4 bg-white dark:bg-zinc-950 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap sm:flex-nowrap gap-2.5 shrink-0">
                  {(NEXT_ACTIONS[selected.status] ?? []).map((action) => {
                    const isDestructive =
                      action === "REJECT" || action === "CANCEL";
                    return (
                      <button
                        key={action}
                        type="button"
                        onClick={() => doAction(selected.id, action)}
                        disabled={saving}
                        className={`flex-1 py-3 px-4 rounded-xl font-bold text-xs transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer ${
                          isDestructive
                            ? "bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30"
                            : action === "DISPATCH"
                              ? "bg-amber-600 hover:bg-amber-500 text-white"
                              : action === "RECEIVE"
                                ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                                : "bg-teal-600 hover:bg-teal-500 text-white"
                        }`}
                      >
                        {saving && (
                          <ArrowPathIcon className="h-4 w-4 animate-spin" />
                        )}
                        <span>
                          {action === "DISPATCH"
                            ? "Dispatch Stock"
                            : action === "RECEIVE"
                              ? "Confirm Receipt"
                              : action.charAt(0) +
                                action.slice(1).toLowerCase()}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= NEW TRANSFER MODAL ================= */}
        {showNew && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-zinc-950/60 dark:bg-black/75 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowNew(false);
            }}
          >
            <div className="bg-white dark:bg-zinc-950 border-t sm:border border-zinc-200 dark:border-zinc-800 rounded-t-3xl sm:rounded-3xl w-full max-w-3xl max-h-[92dvh] overflow-hidden flex flex-col justify-between">
              {/* Modal Header */}
              <div className="px-5 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-500/25 flex items-center justify-center">
                    <TruckIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                      New Stock Transfer
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Origin:{" "}
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                        {currentCompany?.name || "Current Store"}
                      </span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNew(false)}
                  className="p-2 rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                  aria-label="Close modal"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                {/* 1. Destination Type */}
                <div className="space-y-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    1. Destination Type
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      {
                        mode: "STORE" as const,
                        label: "Sister Store",
                        sub: "Linked company store",
                        icon: BuildingStorefrontIcon,
                      },
                      {
                        mode: "AGENT" as const,
                        label: "Sales Agent",
                        sub: "Field rep allocation",
                        icon: UserIcon,
                      },
                      {
                        mode: "LOCATION" as const,
                        label: "Branch / Depot",
                        sub: "Warehouse or outlet",
                        icon: MapPinIcon,
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      const active = destinationMode === item.mode;
                      return (
                        <button
                          key={item.mode}
                          type="button"
                          onClick={() => setDestinationMode(item.mode)}
                          className={`p-3.5 rounded-2xl border text-left transition flex items-center gap-3 cursor-pointer ${
                            active
                              ? "bg-teal-50/70 dark:bg-teal-500/10 border-teal-500 text-zinc-900 dark:text-white"
                              : "bg-zinc-50 dark:bg-zinc-900/50 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700"
                          }`}
                        >
                          <div
                            className={`p-2 rounded-xl border shrink-0 ${
                              active
                                ? "bg-teal-600 dark:bg-teal-500 text-white dark:text-zinc-950 border-transparent"
                                : "bg-white dark:bg-zinc-950 text-zinc-500 border-zinc-200 dark:border-zinc-800"
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">
                              {item.label}
                            </p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                              {item.sub}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Target Selector */}
                <div className="space-y-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    2. Select{" "}
                    {destinationMode === "STORE"
                      ? "Destination Store"
                      : destinationMode === "AGENT"
                        ? "Sales Agent"
                        : "Branch Location"}
                  </label>

                  {destinationMode === "STORE" ? (
                    sisterStores.length === 0 ? (
                      <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
                        No linked sister stores found. Switch to Sales Agent or
                        Branch Location.
                      </div>
                    ) : (
                      <select
                        value={selectedDestinationId}
                        onChange={(e) => setSelectedDestinationId(e.target.value)}
                        className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs font-medium text-zinc-900 dark:text-white outline-none focus:border-teal-500"
                      >
                        {sisterStores.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.slug})
                            {s.address ? ` • ${s.address}` : ""}
                          </option>
                        ))}
                      </select>
                    )
                  ) : destinationMode === "AGENT" ? (
                    salesAgents.length === 0 ? (
                      <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
                        No sales agents registered for this company.
                      </div>
                    ) : (
                      <select
                        value={selectedDestinationId}
                        onChange={(e) => setSelectedDestinationId(e.target.value)}
                        className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs font-medium text-zinc-900 dark:text-white outline-none focus:border-teal-500"
                      >
                        {salesAgents.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                            {a.phone ? ` • ${a.phone}` : ""}
                            {a.loginCode ? ` • #${a.loginCode}` : ""}
                          </option>
                        ))}
                      </select>
                    )
                  ) : locations.length === 0 ? (
                    <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
                      No branch or depot locations configured yet.
                    </div>
                  ) : (
                    <select
                      value={selectedDestinationId}
                      onChange={(e) => setSelectedDestinationId(e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs font-medium text-zinc-900 dark:text-white outline-none focus:border-teal-500"
                    >
                      {locations.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                          {l.address ? ` • ${l.address}` : ""}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* 3. Searchable Catalog & Barcode Scanner */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      3. Add Products ({catalogProducts.length} in catalog)
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowCameraScanner(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-500/10 dark:hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-500/30 text-xs font-bold transition cursor-pointer"
                    >
                      <CameraIcon className="h-3.5 w-3.5" />
                      <span>Scan Barcode</span>
                    </button>
                  </div>

                  <div className="relative">
                    <MagnifyingGlassIcon className="h-4 w-4 text-zinc-400 absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      type="text"
                      value={catalogSearch}
                      onFocus={() => setShowCatalogDropdown(true)}
                      onChange={(e) => {
                        setCatalogSearch(e.target.value);
                        setShowCatalogDropdown(true);
                      }}
                      placeholder="Search product by name, SKU, or barcode..."
                      className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl pl-10 pr-20 py-2.5 text-xs text-zinc-900 dark:text-white placeholder-zinc-400 outline-none focus:border-teal-500"
                    />
                    {showCatalogDropdown && (
                      <button
                        type="button"
                        onClick={() => setShowCatalogDropdown(false)}
                        className="absolute right-2.5 top-2 text-[11px] font-bold text-zinc-500 hover:text-zinc-900 dark:hover:text-white px-2 py-0.5 rounded-md cursor-pointer"
                      >
                        Hide
                      </button>
                    )}
                  </div>

                  {showCatalogDropdown && (
                    <div className="max-h-48 overflow-y-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 divide-y divide-zinc-200/70 dark:divide-zinc-800">
                      {filteredCatalog.length === 0 ? (
                        <div className="p-4 text-center text-xs text-zinc-500">
                          No products match &ldquo;{catalogSearch}&rdquo;
                        </div>
                      ) : (
                        filteredCatalog.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              handleAddProductLine(p);
                              showToast(`Added ${p.name}`);
                            }}
                            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-white dark:hover:bg-zinc-950 transition cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                                {p.name}
                              </p>
                              <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                                SKU: {p.sku || "—"}
                              </p>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <span
                                className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md ${
                                  p.stock > 0
                                    ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                    : "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400"
                                }`}
                              >
                                Stock: {p.stock}
                              </span>
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-600 dark:text-teal-400">
                                <PlusIcon className="h-3.5 w-3.5 stroke-[2.5]" />
                                Add
                              </span>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  )}

                  {/* Selected Items */}
                  {formItems.length === 0 ? (
                    <div className="text-center py-7 rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/30">
                      <CubeIcon className="h-6 w-6 text-zinc-400 mx-auto mb-1.5" />
                      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        Search above or scan a barcode to add transfer items.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {formItems.map((item, idx) => {
                        const exceedsStock =
                          item.quantityRequested > item.availableStock;
                        return (
                          <div
                            key={`${item.productId}-${idx}`}
                            className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white truncate">
                                {item.description}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] mt-0.5">
                                <span className="font-mono text-zinc-500 dark:text-zinc-400">
                                  {item.sku || "NO SKU"}
                                </span>
                                <span className="text-zinc-300 dark:text-zinc-700">
                                  •
                                </span>
                                <span
                                  className={`font-mono font-semibold ${
                                    exceedsStock
                                      ? "text-rose-600 dark:text-rose-400"
                                      : "text-emerald-600 dark:text-emerald-400"
                                  }`}
                                >
                                  Available: {item.availableStock}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center justify-end gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateItemQuantity(
                                    idx,
                                    item.quantityRequested - 1
                                  )
                                }
                                className="p-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                                aria-label="Decrease quantity"
                              >
                                <MinusIcon className="h-3.5 w-3.5" />
                              </button>
                              <input
                                type="number"
                                min={1}
                                value={item.quantityRequested}
                                onChange={(e) =>
                                  handleUpdateItemQuantity(
                                    idx,
                                    parseInt(e.target.value, 10) || 1
                                  )
                                }
                                className="w-16 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2 py-1 text-xs font-mono font-bold text-center text-zinc-900 dark:text-white outline-none focus:border-teal-500"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateItemQuantity(
                                    idx,
                                    item.quantityRequested + 1
                                  )
                                }
                                className="p-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                                aria-label="Increase quantity"
                              >
                                <PlusIcon className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveProductLine(idx)}
                                className="p-1.5 ml-1 rounded-lg text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
                                aria-label="Remove item"
                              >
                                <TrashIcon className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 4. Notes */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    4. Dispatch Notes (Optional)
                  </label>
                  <textarea
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    rows={2}
                    placeholder="Add rider details, delivery instructions, or batch reference..."
                    className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-zinc-900 dark:text-white placeholder-zinc-400 outline-none focus:border-teal-500 resize-none"
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-5 sm:px-6 py-4 bg-white dark:bg-zinc-950 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
                <div className="text-xs">
                  <span className="text-zinc-400 dark:text-zinc-500 block text-[10px] font-bold uppercase">
                    Transfer Summary
                  </span>
                  <span className="font-mono font-extrabold text-zinc-900 dark:text-white">
                    {formItems.length} {formItems.length === 1 ? "item" : "items"} •{" "}
                    {totalDraftUnits} units
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowNew(false)}
                    className="px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 font-bold text-xs transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={createTransfer}
                    disabled={saving || formItems.length === 0}
                    className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-zinc-950 font-extrabold text-xs transition disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                  >
                    {saving ? (
                      <ArrowPathIcon className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircleIcon className="h-4 w-4 stroke-[2.5]" />
                    )}
                    <span>Submit Transfer</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Camera Barcode Scanner Modal */}
        <POSCameraBarcodeScannerModal
          isOpen={showCameraScanner}
          onClose={() => setShowCameraScanner(false)}
          onScan={(code) => {
            setShowCameraScanner(false);
            handleBarcodeScan(code);
          }}
        />
      </div>
    </div>
  );
}