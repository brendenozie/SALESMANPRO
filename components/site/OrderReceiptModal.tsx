"use client";

import React, { useState, useRef } from "react";
import {
  XMarkIcon,
  PrinterIcon,
  ArrowDownTrayIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ClockIcon,
  MapPinIcon,
  PhoneIcon,
  BuildingStorefrontIcon,
} from "@heroicons/react/24/outline";
import {
  formatWhatsAppReceiptText,
  buildWhatsAppShareUrl,
  WhatsAppReceiptInput,
  normalizeReceiptData,
} from "@/lib/receipts/whatsappReceiptFormatter";

interface OrderReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  receiptData: WhatsAppReceiptInput;
}

export default function OrderReceiptModal({
  isOpen,
  onClose,
  receiptData,
}: OrderReceiptModalProps) {
  const receiptRef = useRef<HTMLDivElement>(null);
  const data = normalizeReceiptData(receiptData);
  const [targetPhone, setTargetPhone] = useState<string>(
    data.storePhone || data.customerPhone || ""
  );
  const [showPhoneInput, setShowPhoneInput] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);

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
    if (!receiptRef.current) {
      window.print();
      return;
    }

    const printContents = receiptRef.current.innerHTML;
    const printWindow = window.open("", "_blank", "width=420,height=650");
    if (!printWindow) {
      window.print();
      return;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Receipt #${data.trackingNumber}</title>
          <style>
            @page {
              size: 80mm auto;
              margin: 4mm;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
              color: #0f172a;
              background: #fff;
              margin: 0;
              padding: 12px;
              font-size: 12px;
              line-height: 1.35;
            }
            .no-print { display: none !important; }
            hr { border: none; border-top: 1px dashed #94a3b8; margin: 10px 0; }
            .text-center { text-align: center; }
            .font-bold { font-weight: 700; }
            .font-mono { font-family: monospace; }
            .flex-between { display: flex; justify-content: space-between; margin-bottom: 3px; }
            .badge {
              display: inline-block;
              padding: 3px 8px;
              font-weight: 800;
              font-size: 11px;
              border-radius: 4px;
              margin: 6px 0;
              text-transform: uppercase;
            }
            .badge-paid { background: #dcfce7; color: #166534; border: 1px solid #86efac; }
            .badge-pending { background: #fef3c7; color: #92400e; border: 1px solid #fde68a; }
            .badge-failed { background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5; }
          </style>
        </head>
        <body>
          ${printContents}
          <script>
            window.onload = function() {
              window.focus();
              window.print();
              setTimeout(function() { window.close(); }, 500);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Download receipt as standalone HTML file
  const handleDownload = () => {
    if (!receiptRef.current) return;
    const contents = receiptRef.current.innerHTML;
    const fullHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Receipt #${data.trackingNumber} - ${data.storeName}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      max-width: 420px;
      margin: 30px auto;
      padding: 24px;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      color: #0f172a;
      box-shadow: 0 10px 25px rgba(0,0,0,0.05);
    }
    hr { border: none; border-top: 1px dashed #cbd5e1; margin: 12px 0; }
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
    a.download = `Receipt_${data.trackingNumber}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg max-h-[92vh] flex flex-col bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Action Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 shrink-0">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <BuildingStorefrontIcon className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Commercial Order Receipt
              </h3>
              <p className="text-[11px] font-mono text-slate-500">
                #{data.trackingNumber}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={handlePrint}
              className="p-2 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl transition"
              title="Print Receipt"
            >
              <PrinterIcon className="w-5 h-5" />
            </button>
            <button
              onClick={handleDownload}
              className="p-2 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl transition"
              title="Download Receipt HTML"
            >
              <ArrowDownTrayIcon className="w-5 h-5" />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl transition ml-1"
              title="Close Modal"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Receipt Preview */}
        <div className="overflow-y-auto p-4 sm:p-6 bg-slate-100/60 dark:bg-slate-950/60 flex justify-center">
          <div
            ref={receiptRef}
            className="w-full max-w-[360px] bg-white text-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 text-xs font-sans leading-relaxed"
          >
            {/* Header / Store Brand */}
            <div className="text-center mb-3">
              <h2 className="text-lg font-black tracking-tight uppercase text-slate-900 mb-0.5">
                {data.storeName}
              </h2>
              {data.storeAddress && (
                <p className="text-[11px] text-slate-500 leading-tight">
                  {data.storeAddress}
                </p>
              )}
              {data.storePhone && (
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                  Tel: {data.storePhone}
                </p>
              )}
              <div className="inline-block mt-2 px-2.5 py-0.5 bg-slate-100 rounded-full text-[10px] font-bold text-slate-600 uppercase tracking-wider">
                Sales Receipt & Tax Voucher
              </div>
            </div>

            <hr className="border-t border-dashed border-slate-300 my-3" />

            {/* Prominent Payment Completion or Incomplete Banner */}
            <div className="mb-3.5">
              {isPaid ? (
                <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl text-center text-emerald-800 space-y-0.5">
                  <div className="flex items-center justify-center gap-1.5 font-black text-xs uppercase tracking-wide">
                    <CheckCircleIcon className="w-4 h-4 text-emerald-600" />
                    <span>Payment Completed</span>
                  </div>
                  <p className="text-[10px] text-emerald-700 font-medium">
                    Settled via{" "}
                    <strong>
                      {data.paymentMethod || data.paymentOption || "Gateway"}
                    </strong>
                    {data.isEscrowSecured && " • Protected by Ghuba Escrow"}
                  </p>
                </div>
              ) : isFailed ? (
                <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-xl text-center text-rose-800 space-y-0.5">
                  <div className="flex items-center justify-center gap-1.5 font-black text-xs uppercase tracking-wide">
                    <ExclamationCircleIcon className="w-4 h-4 text-rose-600" />
                    <span>Payment Incomplete / Failed</span>
                  </div>
                  <p className="text-[10px] text-rose-700 font-medium">
                    This order was not successfully paid. Amount due:{" "}
                    <strong>
                      {currency} {data.pricing.total.toLocaleString()}
                    </strong>
                  </p>
                </div>
              ) : isCOD ? (
                <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-xl text-center text-amber-900 space-y-0.5">
                  <div className="flex items-center justify-center gap-1.5 font-black text-xs uppercase tracking-wide">
                    <ClockIcon className="w-4 h-4 text-amber-600" />
                    <span>Cash on Delivery (Pending)</span>
                  </div>
                  <p className="text-[10px] text-amber-800 font-medium">
                    Amount Due Upon Handover:{" "}
                    <strong className="text-slate-900">
                      {currency} {data.pricing.total.toLocaleString()}
                    </strong>
                  </p>
                </div>
              ) : (
                <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-xl text-center text-amber-900 space-y-0.5">
                  <div className="flex items-center justify-center gap-1.5 font-black text-xs uppercase tracking-wide">
                    <ClockIcon className="w-4 h-4 text-amber-600" />
                    <span>Payment Pending Confirmation</span>
                  </div>
                  <p className="text-[10px] text-amber-800 font-medium">
                    Awaiting authorization / M-Pesa PIN prompt completion.
                  </p>
                </div>
              )}
            </div>

            {/* Meta Information */}
            <div className="space-y-1 text-[11px] text-slate-600 mb-3">
              <div className="flex justify-between">
                <span>Receipt / Tracking #:</span>
                <span className="font-mono font-bold text-slate-900">
                  {data.trackingNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Date & Time:</span>
                <span>
                  {new Date(data.createdAt).toLocaleDateString()}{" "}
                  {new Date(data.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              {data.orderNumber && (
                <div className="flex justify-between">
                  <span>Order Ref:</span>
                  <span className="font-mono font-semibold">
                    {data.orderNumber}
                  </span>
                </div>
              )}
              {data.destinationAddress && (
                <div className="pt-1 border-t border-slate-100 mt-1">
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">
                    Delivery To:
                  </span>
                  <span className="text-slate-700 leading-tight block">
                    {data.destinationAddress}
                  </span>
                </div>
              )}
            </div>

            <hr className="border-t border-dashed border-slate-300 my-3" />

            {/* Line Items Table */}
            <div className="mb-3">
              <div className="flex justify-between font-bold text-[10px] uppercase text-slate-400 pb-1 mb-1 border-b border-slate-100">
                <span className="flex-1">Item</span>
                <span className="w-10 text-center">Qty</span>
                <span className="w-16 text-right">Price</span>
                <span className="w-16 text-right">Total</span>
              </div>

              <div className="space-y-1.5">
                {data.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-[11px] items-start">
                    <div className="flex-1 pr-2">
                      <p className="font-semibold text-slate-800 leading-tight">
                        {item.name}
                      </p>
                      {item.selectedOptions && (
                        <p className="text-[10px] text-slate-400">
                          {typeof item.selectedOptions === "object"
                            ? Object.values(item.selectedOptions).join(", ")
                            : String(item.selectedOptions)}
                        </p>
                      )}
                    </div>
                    <span className="w-10 text-center font-mono text-slate-600">
                      x{item.quantity}
                    </span>
                    <span className="w-16 text-right font-mono text-slate-600">
                      {currency} {item.price.toLocaleString()}
                    </span>
                    <span className="w-16 text-right font-mono font-bold text-slate-900">
                      {currency}{" "}
                      {(item.totalPrice ?? item.price * (item.quantity || 1)).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <hr className="border-t border-dashed border-slate-300 my-3" />

            {/* Financial Breakdown */}
            <div className="space-y-1 text-[11px] mb-3">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal:</span>
                <span className="font-mono">
                  {currency} {data.pricing.subtotal.toLocaleString()}
                </span>
              </div>
              {data.pricing.discount && data.pricing.discount > 0 && (
                <div className="flex justify-between text-rose-600">
                  <span>Discount:</span>
                  <span className="font-mono">
                    -{currency} {data.pricing.discount.toLocaleString()}
                  </span>
                </div>
              )}
              {data.pricing.shipping && data.pricing.shipping > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Delivery Fee:</span>
                  <span className="font-mono">
                    {currency} {data.pricing.shipping.toLocaleString()}
                  </span>
                </div>
              )}
              {data.pricing.tax && data.pricing.tax > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Tax:</span>
                  <span className="font-mono">
                    {currency} {data.pricing.tax.toLocaleString()}
                  </span>
                </div>
              )}

              <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-2 border-t-2 border-slate-900 mt-1">
                <span>TOTAL AMOUNT:</span>
                <span className="font-mono">
                  {currency} {data.pricing.total.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Footer Notice */}
            <div className="text-center pt-3 border-t border-dashed border-slate-300 text-[10px] text-slate-400 space-y-1">
              <p className="font-bold text-slate-700">THANK YOU FOR YOUR PATRONAGE!</p>
              <p>Powered by SalesmanPro & Ghuba Retail OS</p>
              <p className="font-mono text-[9px]">
                Authentication Signature: {data.trackingNumber.slice(-8)}
              </p>
            </div>
          </div>
        </div>

        {/* Bottom WhatsApp & Export Controls */}
        <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 shrink-0">
          {showPhoneInput ? (
            <div className="flex items-center gap-2">
              <input
                type="tel"
                value={targetPhone}
                onChange={(e) => setTargetPhone(e.target.value)}
                placeholder="Enter recipient phone (e.g. 254712345678)"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="button"
                onClick={handleSendWhatsApp}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wide transition shadow-sm"
              >
                Send
              </button>
              <button
                type="button"
                onClick={() => setShowPhoneInput(false)}
                className="p-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <XMarkIcon className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-2.5">
              <button
                type="button"
                onClick={handleSendWhatsApp}
                className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition shadow-md shadow-emerald-600/20"
              >
                <span className="text-base">💬</span>
                <span>Send to WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={handleCopyWhatsAppText}
                className="w-full sm:w-auto py-3 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition"
                title="Copy WhatsApp Message"
              >
                {isCopied ? "✓ Copied!" : "Copy WA Text"}
              </button>

              <button
                type="button"
                onClick={() => setShowPhoneInput(true)}
                className="w-full sm:w-auto py-3 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-xs transition"
                title="Specify custom WhatsApp number"
              >
                Different Phone
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
