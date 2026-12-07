"use client";

import React, { useState, useRef, useEffect } from "react";
import QRCode from "qrcode";
import {
  XMarkIcon,
  PrinterIcon,
  ArrowDownTrayIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ClockIcon,
  BuildingStorefrontIcon,
  DocumentTextIcon,
  ShareIcon,
  ClipboardDocumentCheckIcon,
} from "@heroicons/react/24/outline";
import {
  formatWhatsAppReceiptText,
  buildWhatsAppShareUrl,
  WhatsAppReceiptInput,
  normalizeReceiptData,
} from "@/lib/receipts/whatsappReceiptFormatter";
import { extractSelectedVariantMeta } from "@/lib/products/variant-engine";

interface OrderReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  receiptData: WhatsAppReceiptInput;
}

type ReceiptFormat = "THERMAL" | "A4";

export default function OrderReceiptModal({
  isOpen,
  onClose,
  receiptData,
}: OrderReceiptModalProps) {
  const [format, setFormat] = useState<ReceiptFormat>("THERMAL");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const receiptRef = useRef<HTMLDivElement>(null);
  const data = normalizeReceiptData(receiptData);
  const [targetPhone, setTargetPhone] = useState<string>(
    data.storePhone || data.customerPhone || ""
  );
  const [showPhoneInput, setShowPhoneInput] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    const tracking = data.trackingNumber || "SALESMANPRO";
    const verificationUrl = `https://salesmanpro.store/verify/receipt/${tracking}`;
    QRCode.toDataURL(verificationUrl, {
      width: 160,
      margin: 1,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => {});
  }, [isOpen, data.trackingNumber]);

  if (!isOpen) return null;

  const currency = data.currency || "KES";
  const isPaid = data.isPaid;
  const paymentStatusUpper = (data.paymentStatus || "").toUpperCase();
  const isFailed = paymentStatusUpper === "FAILED" || paymentStatusUpper === "CANCELLED";
  const isCOD =
    (data.paymentOption || "").toLowerCase() === "cod" ||
    (data.paymentMethod || "").toLowerCase().includes("cash") ||
    paymentStatusUpper.includes("CASH");

  // Format WhatsApp message
  const handleSendWhatsApp = () => {
    const text = formatWhatsAppReceiptText(data);
    const url = buildWhatsAppShareUrl(targetPhone, text);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleCopyWhatsAppText = () => {
    const text = formatWhatsAppReceiptText(data);
    navigator.clipboard.writeText(text);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  // Direct print function
  const handlePrint = () => {
    window.print();
  };

  // Download receipt as standalone HTML file
  const handleDownload = () => {
    if (!receiptRef.current) return;
    const contents = receiptRef.current.innerHTML;
    const isA4 = format === "A4";
    const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Receipt #${data.trackingNumber} - ${data.storeName}</title>
  <style>
    @page {
      size: ${isA4 ? "A4 portrait" : "80mm auto"};
      margin: ${isA4 ? "15mm" : "4mm"};
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: ${isA4 ? "24px" : "12px"};
      font-size: ${isA4 ? "12px" : "11px"};
      line-height: 1.4;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    table { width: 100%; border-collapse: collapse; }
    hr { border: none; border-top: 1px dashed #cbd5e1; margin: 10px 0; }
  </style>
</head>
<body>
  ${contents}
</body>
</html>`;

    const blob = new Blob([fullHtml], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Receipt_${data.trackingNumber}_${format}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const formattedDate = new Date(data.createdAt).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const formattedTime = new Date(data.createdAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      {/* Dynamic Print Stylesheet for exact hardware fidelity */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #active-printable-receipt,
          #active-printable-receipt * {
            visibility: visible !important;
          }
          #active-printable-receipt {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: ${format === "A4" ? "100%" : "80mm"} !important;
            margin: 0 auto !important;
            padding: ${format === "A4" ? "14mm" : "4mm"} !important;
            background: #ffffff !important;
            color: #0f172a !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          @page {
            size: ${format === "A4" ? "A4 portrait" : "80mm auto"};
            margin: ${format === "A4" ? "10mm" : "2mm"};
          }
        }
      `}</style>

      <div
        className="relative w-full max-w-2xl max-h-[92vh] flex flex-col bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Control Bar (Clean, Minimal, Institutional) */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50 shrink-0">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-slate-200 text-slate-800">
              <BuildingStorefrontIcon className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Commercial Sales Receipt
              </h3>
              <p className="text-[11px] font-mono text-slate-500">
                #{data.trackingNumber}
              </p>
            </div>
          </div>

          {/* Format Switcher: Thermal 80mm vs Standard A4 */}
          <div className="flex items-center bg-slate-200/80 p-0.5 rounded-lg text-xs font-semibold">
            <button
              onClick={() => setFormat("THERMAL")}
              className={`px-3 py-1 rounded-md transition ${
                format === "THERMAL"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Thermal 80mm
            </button>
            <button
              onClick={() => setFormat("A4")}
              className={`px-3 py-1 rounded-md transition ${
                format === "A4"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              A4 Commercial
            </button>
          </div>

          {/* Action Icons */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={handlePrint}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-lg transition"
              title="Print Document"
            >
              <PrinterIcon className="w-4 h-4" />
            </button>
            <button
              onClick={handleDownload}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-lg transition"
              title="Download Document"
            >
              <ArrowDownTrayIcon className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-200 rounded-lg transition ml-1"
              title="Close"
            >
              <XMarkIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Receipt Body */}
        <div className="overflow-y-auto p-4 sm:p-6 bg-slate-100/70 flex justify-center">
          <div
            id="active-printable-receipt"
            ref={receiptRef}
            className={`w-full bg-white text-slate-900 shadow-sm border border-slate-200 transition-all ${
              format === "THERMAL"
                ? "max-w-[340px] p-5 font-mono text-[11px] leading-relaxed"
                : "max-w-[620px] p-8 font-sans text-xs leading-relaxed"
            }`}
          >
            {/* ===================== THERMAL 80MM LAYOUT ===================== */}
            {format === "THERMAL" ? (
              <div className="space-y-3">
                {/* Header */}
                <div className="text-center pb-2 border-b border-dashed border-slate-300">
                  <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
                    {data.storeName}
                  </h2>
                  {data.storeAddress && (
                    <p className="text-[10px] text-slate-600 mt-0.5">{data.storeAddress}</p>
                  )}
                  {data.storePhone && (
                    <p className="text-[10px] text-slate-600 mt-0.5">TEL: {data.storePhone}</p>
                  )}
                  <div className="mt-1 text-[9px] font-bold uppercase tracking-widest text-slate-500">
                    TAX / CASH RECEIPT
                  </div>
                </div>

                {/* Metadata */}
                <div className="text-[10px] space-y-0.5 text-slate-600 py-1 border-b border-dashed border-slate-300">
                  <div className="flex justify-between">
                    <span>RECEIPT NO:</span>
                    <span className="font-bold text-slate-900">{data.trackingNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>DATE / TIME:</span>
                    <span>
                      {formattedDate} {formattedTime}
                    </span>
                  </div>
                  {data.orderNumber && (
                    <div className="flex justify-between">
                      <span>ORDER REF:</span>
                      <span className="font-bold">{data.orderNumber}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>PAYMENT:</span>
                    <span className="font-bold uppercase">
                      {data.paymentMethod || data.paymentOption || "DIRECT"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>STATUS:</span>
                    <span className="font-bold text-slate-900">
                      {isPaid ? "PAID" : isFailed ? "FAILED" : isCOD ? "COD PENDING" : "PENDING"}
                    </span>
                  </div>
                </div>

                {/* Line Items Table */}
                <div className="py-1 border-b border-dashed border-slate-300">
                  <table className="w-full text-[10px]">
                    <thead>
                      <tr className="border-b border-dashed border-slate-300 text-slate-500 font-bold">
                        <th className="text-left pb-1">ITEM</th>
                        <th className="text-center pb-1">QTY</th>
                        <th className="text-right pb-1">RATE</th>
                        <th className="text-right pb-1">TOTAL</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-dashed divide-slate-200">
                      {data.items.map((item, idx) => (
                        <tr key={idx} className="align-top">
                          <td className="py-1 pr-1">
                            <div className="font-bold text-slate-900">{item.name}</div>
                            {(() => {
                              const vMeta = extractSelectedVariantMeta(item.selectedOptions);
                              if (!vMeta.label && !vMeta.sku) return null;
                              return (
                                <div className="text-[9px] text-slate-500">
                                  {vMeta.label}
                                  {vMeta.sku ? ` (SKU: ${vMeta.sku})` : ""}
                                </div>
                              );
                            })()}
                          </td>
                          <td className="py-1 text-center font-bold">{item.quantity}</td>
                          <td className="py-1 text-right">{item.price.toLocaleString()}</td>
                          <td className="py-1 text-right font-bold">
                            {(item.totalPrice ?? item.price * (item.quantity || 1)).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Totals */}
                <div className="space-y-1 text-[10px] text-slate-700 py-1 border-b border-dashed border-slate-300">
                  <div className="flex justify-between">
                    <span>SUBTOTAL:</span>
                    <span>
                      {currency} {data.pricing.subtotal.toLocaleString()}
                    </span>
                  </div>
                  {data.pricing.discount ? (
                    <div className="flex justify-between text-slate-600">
                      <span>DISCOUNT:</span>
                      <span>
                        -{currency} {data.pricing.discount.toLocaleString()}
                      </span>
                    </div>
                  ) : null}
                  {data.pricing.shipping ? (
                    <div className="flex justify-between">
                      <span>DELIVERY:</span>
                      <span>
                        {currency} {data.pricing.shipping.toLocaleString()}
                      </span>
                    </div>
                  ) : null}
                  {data.pricing.tax ? (
                    <div className="flex justify-between">
                      <span>TAX (INCL. 16%):</span>
                      <span>
                        {currency} {data.pricing.tax.toLocaleString()}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex justify-between text-xs font-black text-slate-900 pt-1 border-t border-slate-900">
                    <span>TOTAL AMOUNT:</span>
                    <span>
                      {currency} {data.pricing.total.toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* QR Code & Fiscal / Verification Notice */}
                <div className="pt-2 text-center space-y-2">
                  {qrDataUrl && (
                    <div className="flex justify-center">
                      <img
                        src={qrDataUrl}
                        alt="Verification QR"
                        className="w-24 h-24 border border-slate-200 p-1"
                      />
                    </div>
                  )}
                  <p className="text-[9px] text-slate-500 uppercase tracking-widest">
                    Scan to Verify Digital Authenticity
                  </p>
                  <p className="text-[9px] text-slate-400">
                    Thank you for your business.
                    <br />
                    SalesmanPro Unified Point of Sale
                  </p>
                </div>
              </div>
            ) : (
              /* ===================== A4 COMMERCIAL INVOICE / RECEIPT ===================== */
              <div className="space-y-6">
                {/* Formal Letterhead Header */}
                <div className="flex justify-between items-start pb-5 border-b-2 border-slate-900">
                  <div>
                    <h1 className="text-xl font-bold uppercase tracking-tight text-slate-900">
                      {data.storeName}
                    </h1>
                    {data.storeAddress && (
                      <p className="text-xs text-slate-600 mt-0.5">{data.storeAddress}</p>
                    )}
                    <p className="text-xs text-slate-600">
                      {data.storePhone ? `Tel: ${data.storePhone}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-black uppercase text-slate-900">
                      OFFICIAL RECEIPT
                    </div>
                    <div className="text-xs font-mono font-bold text-slate-600 mt-1">
                      NO: {data.trackingNumber}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">Date: {formattedDate}</div>
                  </div>
                </div>

                {/* Metadata 2-Column Grid */}
                <div className="grid grid-cols-2 gap-4 p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">
                      Customer / Recipient
                    </span>
                    <span className="font-bold text-slate-900 block mt-0.5">
                      {data.customerName || "Walk-in Retail Customer"}
                    </span>
                    {data.customerPhone && (
                      <span className="text-slate-600 block text-[11px] mt-0.5">
                        Tel: {data.customerPhone}
                      </span>
                    )}
                    {data.destinationAddress && (
                      <span className="text-slate-600 block text-[11px] mt-0.5">
                        Address: {data.destinationAddress}
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">
                      Transaction & Settlement
                    </span>
                    <div className="mt-0.5 space-y-0.5 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Method:</span>
                        <span className="font-semibold text-slate-900">
                          {data.paymentMethod || data.paymentOption || "Electronic / Cash"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Settlement:</span>
                        <span
                          className={`font-bold ${
                            isPaid
                              ? "text-emerald-700"
                              : isFailed
                              ? "text-rose-700"
                              : "text-amber-700"
                          }`}
                        >
                          {isPaid
                            ? "Completed"
                            : isFailed
                            ? "Failed"
                            : isCOD
                            ? "Cash On Delivery"
                            : "Pending"}
                        </span>
                      </div>
                      {data.orderNumber && (
                        <div className="flex justify-between">
                          <span className="text-slate-500">Order Ref:</span>
                          <span className="font-mono text-slate-900">{data.orderNumber}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Itemized Table */}
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Item Description</th>
                        <th className="py-2.5 px-3 text-center">Qty</th>
                        <th className="py-2.5 px-3 text-right">Unit Price</th>
                        <th className="py-2.5 px-3 text-right">Total ({currency})</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {data.items.map((item, idx) => (
                        <tr key={idx} className={idx % 2 === 0 ? "bg-white" : "bg-slate-50/50"}>
                          <td className="py-2 px-3">
                            <span className="font-semibold text-slate-900 block">{item.name}</span>
                            {(() => {
                              const vMeta = extractSelectedVariantMeta(item.selectedOptions);
                              if (!vMeta.label && !vMeta.sku) return null;
                              return (
                                <span className="text-[10px] text-slate-500 block">
                                  {vMeta.label}
                                  {vMeta.sku ? ` • SKU: ${vMeta.sku}` : ""}
                                </span>
                              );
                            })()}
                          </td>
                          <td className="py-2 px-3 text-center font-mono font-medium">
                            {item.quantity}
                          </td>
                          <td className="py-2 px-3 text-right font-mono">
                            {item.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                            {(item.totalPrice ?? item.price * (item.quantity || 1)).toLocaleString(
                              undefined,
                              { minimumFractionDigits: 2 }
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Summary & Sign-off Grid */}
                <div className="grid grid-cols-2 gap-6 pt-2">
                  <div className="flex flex-col justify-between">
                    <div className="text-[11px] text-slate-500">
                      <p className="font-bold text-slate-700 uppercase mb-1">Official Verification</p>
                      <p>
                        This transaction is registered in the SalesmanPro audit registry. All goods
                        received in good order.
                      </p>
                    </div>

                    {/* Stamp & Seal Area */}
                    <div className="pt-6">
                      <div className="border-b border-slate-400 pb-6 text-center text-[10px] text-slate-400 uppercase">
                        Authorized Cashier / Stamp
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between py-1 border-b border-slate-100 text-slate-600">
                      <span>Subtotal:</span>
                      <span className="font-mono">
                        {currency} {data.pricing.subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    {data.pricing.discount ? (
                      <div className="flex justify-between py-1 border-b border-slate-100 text-slate-600">
                        <span>Discount:</span>
                        <span className="font-mono">
                          -{currency} {data.pricing.discount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    ) : null}
                    {data.pricing.shipping ? (
                      <div className="flex justify-between py-1 border-b border-slate-100 text-slate-600">
                        <span>Delivery & Handling:</span>
                        <span className="font-mono">
                          {currency} {data.pricing.shipping.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    ) : null}
                    {data.pricing.tax ? (
                      <div className="flex justify-between py-1 border-b border-slate-100 text-slate-600">
                        <span>Value Added Tax (16%):</span>
                        <span className="font-mono">
                          {currency} {data.pricing.tax.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex justify-between py-2 border-t-2 border-slate-900 text-sm font-black text-slate-900">
                      <span>TOTAL CLEARED:</span>
                      <span className="font-mono">
                        {currency} {data.pricing.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer disclaimer */}
                <div className="pt-4 border-t border-slate-200 text-center text-[10px] text-slate-400">
                  Official statutory commercial document generated by {data.storeName} via
                  SalesmanPro Unified Dispatch.
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Actions Bar */}
        <div className="p-4 border-t border-slate-200 bg-white space-y-2 shrink-0">
          {showPhoneInput ? (
            <div className="flex items-center gap-2">
              <input
                type="tel"
                value={targetPhone}
                onChange={(e) => setTargetPhone(e.target.value)}
                placeholder="Recipient phone (e.g. 254712345678)"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
              <button
                type="button"
                onClick={handleSendWhatsApp}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition"
              >
                Send
              </button>
              <button
                type="button"
                onClick={() => setShowPhoneInput(false)}
                className="p-2 text-slate-400 hover:text-slate-600"
              >
                <XMarkIcon className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
                >
                  <PrinterIcon className="w-4 h-4" />
                  <span>Print {format === "THERMAL" ? "Receipt" : "A4"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
                >
                  <ArrowDownTrayIcon className="w-4 h-4" />
                  <span>Export HTML</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyWhatsAppText}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
                  title="Copy text summary"
                >
                  {isCopied ? (
                    <>
                      <ClipboardDocumentCheckIcon className="w-4 h-4 text-emerald-600" />
                      <span className="text-emerald-700">Copied!</span>
                    </>
                  ) : (
                    <>
                      <DocumentTextIcon className="w-4 h-4" />
                      <span>Copy Text</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowPhoneInput(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
                >
                  <ShareIcon className="w-4 h-4" />
                  <span>WhatsApp</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
