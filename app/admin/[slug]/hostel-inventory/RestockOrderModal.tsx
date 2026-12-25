"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  XMarkIcon,
  PrinterIcon,
  ArrowDownTrayIcon,
  ClipboardDocumentListIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import toast from "react-hot-toast";

interface RestockOrderModalProps {
  inventory: any[];
  schoolId: string;
  onClose: () => void;
  onSuccess: () => void;
  departmentName?: string;
}

export default function RestockOrderModal({
  inventory,
  schoolId,
  onClose,
  onSuccess,
  departmentName = "Hostel & Facilities Management",
}: RestockOrderModalProps) {
  const [loading, setLoading] = useState(false);
  const [orderItems, setOrderItems] = useState<any[]>([]);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  // Auto-populate with low stock items on mount
  useEffect(() => {
    const lowStock = (inventory || [])
      .filter((item: any) => item.stock <= (item.min ?? 5))
      .map((item: any) => ({
        ...item,
        orderQty: Math.max((item.min || 5) * 2 - (item.stock || 0), 5),
        estimatedUnitCost: item.cost || item.price || 250,
      }));
    setOrderItems(lowStock);
  }, [inventory]);

  const updateQty = (dbId: string, val: number) => {
    setOrderItems((prev) =>
      prev.map((item) =>
        item.dbId === dbId ? { ...item, orderQty: Math.max(0, val) } : item
      )
    );
  };

  const updateUnitCost = (dbId: string, val: number) => {
    setOrderItems((prev) =>
      prev.map((item) =>
        item.dbId === dbId ? { ...item, estimatedUnitCost: Math.max(0, val) } : item
      )
    );
  };

  const handlePrint = () => {
    window.print();
  };

  const handleSubmit = async () => {
    if (orderItems.length === 0) return toast.error("No items selected for replenishment");
    setLoading(true);

    try {
      const res = await fetch("/api/admin/hostel/inventory/restock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: orderItems, companyId: schoolId }),
      });

      if (res.ok) {
        toast.success("Replenishment Requisition Processed Successfully");
        onSuccess();
        onClose();
      } else {
        toast.error("Failed to process replenishment order");
      }
    } catch {
      toast.error("Network error while submitting restock order");
    } finally {
      setLoading(false);
    }
  };

  const requisitionNumber = `REQ-HST-${Math.floor(100000 + Math.random() * 900000)}`;
  const currentDate = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const totalEstimatedCost = orderItems.reduce(
    (sum, it) => sum + (it.orderQty || 0) * (it.estimatedUnitCost || 0),
    0
  );

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      {/* Exact Print Stylesheet */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #active-printable-po,
          #active-printable-po * {
            visibility: visible !important;
          }
          #active-printable-po {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 auto !important;
            padding: 12mm !important;
            background: #ffffff !important;
            color: #0f172a !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
        }
      `}</style>

      <div
        className="relative w-full max-w-3xl max-h-[92vh] flex flex-col bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Control Bar */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 shrink-0">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100">
              <ClipboardDocumentListIcon className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Procurement & Stock Replenishment Requisition
              </h3>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {requisitionNumber} &bull; {orderItems.length} items flagged
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsPreviewMode(!isPreviewMode)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              {isPreviewMode ? "Edit Quantities" : "Document Preview"}
            </button>
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
            >
              <PrinterIcon className="w-4 h-4" />
              <span>Print PO</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded-lg transition ml-1"
              title="Close"
            >
              <XMarkIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto p-4 sm:p-6 bg-slate-100/70 dark:bg-slate-800/70 flex justify-center">
          <div
            id="active-printable-po"
            ref={printRef}
            className="w-full max-w-[700px] bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-slate-200 dark:border-slate-800 text-xs leading-relaxed text-slate-900 dark:text-white"
          >
            {/* Header Letterhead */}
            <div className="flex justify-between items-start pb-5 border-b-2 border-slate-900">
              <div>
                <h1 className="text-xl font-bold uppercase tracking-tight text-slate-900 dark:text-white">
                  SalesmanPro Institutional Operations
                </h1>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{departmentName}</p>
                <div className="mt-2 inline-block px-3 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-[10px] font-bold uppercase tracking-wider border border-slate-200 dark:border-slate-800">
                  Official Purchase Order & Stock Requisition
                </div>
              </div>

              <div className="text-right">
                <div className="text-2xl font-black uppercase text-slate-900 dark:text-white">REQUISITION</div>
                <div className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300 mt-1">
                  NO: {requisitionNumber}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Date: {currentDate}</div>
              </div>
            </div>

            {/* Requisition Meta 2-Column Grid */}
            <div className="my-5 grid grid-cols-2 gap-4 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block">
                  Department / Origin
                </span>
                <span className="font-bold text-slate-900 dark:text-white mt-0.5 block">{departmentName}</span>
                <span className="text-slate-600 dark:text-slate-300 block text-[11px] mt-0.5">
                  Receiving Bay: Central Linen & Provisions Store
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block">
                  Procurement Status
                </span>
                <div className="mt-0.5 space-y-0.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Order Priority:</span>
                    <span className="font-bold text-amber-700 dark:text-amber-300">Urgent (Stock Threshold Depleted)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Target Delivery:</span>
                    <span className="text-slate-800 dark:text-slate-100 font-medium">Within 3 Working Days</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Itemized Table */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden mb-5">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">Item Specification</th>
                    <th className="py-2.5 px-3 text-center">In Stock</th>
                    <th className="py-2.5 px-3 text-center">Min Level</th>
                    <th className="py-2.5 px-3 text-center">Order Qty</th>
                    <th className="py-2.5 px-3 text-right">Est. Unit (KES)</th>
                    <th className="py-2.5 px-3 text-right">Total (KES)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {orderItems.length > 0 ? (
                    orderItems.map((item, idx) => (
                      <tr key={idx} className={idx % 2 === 0 ? "bg-white dark:bg-slate-900" : "bg-slate-50/50 dark:bg-slate-950/50"}>
                        <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">
                          {item.item || item.name}
                          <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-normal">
                            SKU: {item.dbId?.slice(-6).toUpperCase() || "GEN-SKU"}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-center font-mono font-medium text-rose-600 dark:text-rose-400">
                          {item.stock} {item.unit || "units"}
                        </td>
                        <td className="py-2 px-3 text-center font-mono text-slate-500 dark:text-slate-400">
                          {item.min ?? 5}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {!isPreviewMode ? (
                            <input
                              type="number"
                              min="1"
                              value={item.orderQty}
                              onChange={(e) => updateQty(item.dbId, parseInt(e.target.value) || 0)}
                              className="w-16 px-1.5 py-0.5 border border-slate-300 dark:border-slate-700 rounded text-center font-mono font-bold text-slate-900 dark:text-white"
                            />
                          ) : (
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              {item.orderQty} {item.unit || "units"}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          {!isPreviewMode ? (
                            <input
                              type="number"
                              min="0"
                              value={item.estimatedUnitCost}
                              onChange={(e) => updateUnitCost(item.dbId, parseFloat(e.target.value) || 0)}
                              className="w-20 px-1.5 py-0.5 border border-slate-300 dark:border-slate-700 rounded text-right font-mono text-slate-900 dark:text-white"
                            />
                          ) : (
                            (item.estimatedUnitCost || 0).toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                            })
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                          {((item.orderQty || 0) * (item.estimatedUnitCost || 0)).toLocaleString(
                            undefined,
                            { minimumFractionDigits: 2 }
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400 italic">
                        No items currently below minimum threshold.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Totals & Inspection Grid */}
            <div className="grid grid-cols-2 gap-6 pt-2">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-2">
                <p className="font-bold text-slate-700 dark:text-slate-200 uppercase">Receiving Quality Checklist</p>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <input type="checkbox" readOnly className="rounded border-slate-300 dark:border-slate-700" />
                    <span>Inspection against delivery packing slip & seal</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="checkbox" readOnly className="rounded border-slate-300 dark:border-slate-700" />
                    <span>Physical count & specification compliance check</span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <span>Total Line Items:</span>
                  <span className="font-mono font-semibold">{orderItems.length}</span>
                </div>
                <div className="flex justify-between py-2 border-t-2 border-slate-900 text-sm font-black text-slate-900 dark:text-white">
                  <span>ESTIMATED COMMITMENT:</span>
                  <span className="font-mono">
                    KES {totalEstimatedCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            {/* Dual Authorization Signatures */}
            <div className="pt-8 mt-6 border-t border-slate-200 dark:border-slate-800">
              <div className="grid grid-cols-2 gap-8 text-center text-slate-500 dark:text-slate-400 text-[11px]">
                <div>
                  <div className="border-b border-slate-400 pb-8 mb-1"></div>
                  <span className="font-semibold text-slate-700 dark:text-slate-200 block">
                    Requisitioned By (Storekeeper / Warden)
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">Signature & Date</span>
                </div>
                <div>
                  <div className="border-b border-slate-400 pb-8 mb-1"></div>
                  <span className="font-semibold text-slate-700 dark:text-slate-200 block">
                    Approved By (Bursar / Operations Director)
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">Official Stamp & Date</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            Cancel
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              <PrinterIcon className="w-4 h-4" />
              <span>Print Order</span>
            </button>
            <button
              disabled={loading || orderItems.length === 0}
              onClick={handleSubmit}
              className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition disabled:opacity-40"
            >
              {loading ? "Submitting..." : "Approve & Submit Requisition"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
