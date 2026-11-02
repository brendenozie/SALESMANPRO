"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import toast, { Toaster } from "react-hot-toast";
import {
  HiShieldCheck,
  HiOutlineCreditCard,
  HiDevicePhoneMobile,
  HiCheckCircle,
  HiExclamationCircle,
  HiClipboardDocument,
  HiClipboardDocumentCheck,
  HiArrowPath,
  HiAcademicCap,
  HiBuildingOffice2,
  HiPrinter,
} from "react-icons/hi2";

export interface SchoolFeeCheckoutProps {
  initialData: {
    linkId: string;
    code: string;
    status: string;
    allowPartial: boolean;
    minimumAmount: number;
    currency: string;
    academicYear: string;
    term: string;
    title?: string | null;
    school: {
      id: string;
      name: string;
      logo?: string | null;
      phone?: string | null;
      email?: string | null;
      address?: string | null;
    };
    student: {
      id: string;
      name: string;
      admissionNumber: string;
      currentClass: string;
    };
    invoice: {
      id: string;
      invoiceNumber: string;
      dueDate?: string | null;
      totalDue: number;
      amountPaid: number;
      balance: number;
      items: Array<{
        name: string;
        amount: number;
        description?: string | null;
      }>;
    };
    paymentGateways: {
      mpesa: {
        enabled: boolean;
        paybillNumber: string;
        accountReference: string;
      };
      paystack: {
        enabled: boolean;
      };
      card: {
        enabled: boolean;
      };
    };
  };
}

export function SchoolFeeCheckoutClient({ initialData }: SchoolFeeCheckoutProps) {
  const { school, student, invoice, paymentGateways, code, allowPartial, minimumAmount, currency } = initialData;

  const [activeTab, setActiveTab] = useState<"mpesa" | "paybill" | "card">("mpesa");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [payAmount, setPayAmount] = useState<number>(invoice.balance);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPolling, setIsPolling] = useState(false);
  const [checkoutRequestId, setCheckoutRequestId] = useState<string | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState<{
    receiptNumber: string;
    amountPaid: number;
    balance: number;
    isFullyPaid: boolean;
  } | null>(invoice.balance <= 0 ? {
    receiptNumber: "CLEARED",
    amountPaid: invoice.amountPaid,
    balance: 0,
    isFullyPaid: true,
  } : null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const pollingTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Clean up polling timer on unmount
  useEffect(() => {
    return () => {
      if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);
    };
  }, []);

  const copyToClipboard = (text: string, fieldName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    toast.success(`Copied ${fieldName} to clipboard!`);
    setTimeout(() => setCopiedField(null), 2500);
  };

  const startPolling = (requestId: string) => {
    setIsPolling(true);
    let attempts = 0;
    const maxAttempts = 24; // 24 * 2.5s = 60 seconds

    if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);

    pollingTimerRef.current = setInterval(async () => {
      attempts++;
      try {
        const res = await fetch(
          `/api/pay/fee/status?code=${encodeURIComponent(code)}&checkoutRequestId=${encodeURIComponent(requestId)}`,
        );
        const data = await res.json();

        if (data.success && data.data) {
          if (data.data.status === "COMPLETED") {
            if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);
            setIsPolling(false);
            setPaymentSuccess({
              receiptNumber: data.data.receiptNumber,
              amountPaid: data.data.amountPaid,
              balance: data.data.balance,
              isFullyPaid: data.data.isFullyPaid,
            });
            toast.success("Payment confirmed! School fee ledger updated.");
            return;
          }

          if (data.data.status === "FAILED") {
            if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);
            setIsPolling(false);
            setPaymentError(
              data.data.reason || "M-Pesa payment prompt was cancelled or expired.",
            );
            return;
          }
        }
      } catch (err) {
        console.warn("Polling error:", err);
      }

      if (attempts >= maxAttempts) {
        if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);
        setIsPolling(false);
        setPaymentError(
          "We have not yet received confirmation from M-Pesa. If money was deducted, your balance will automatically update in 60 seconds.",
        );
      }
    }, 2500);
  };

  const handleMpesaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentError(null);

    // Validate phone number
    const cleanPhone = phoneNumber.replace(/[\s\-\+]/g, "");
    if (!cleanPhone || cleanPhone.length < 9) {
      setPaymentError("Please provide a valid Safaricom phone number (e.g. 0712345678).");
      return;
    }

    if (payAmount < minimumAmount) {
      setPaymentError(`Minimum payment amount is ${currency} ${minimumAmount.toLocaleString()}.`);
      return;
    }

    if (!allowPartial && payAmount < invoice.balance) {
      setPaymentError(`This invoice requires the full balance of ${currency} ${invoice.balance.toLocaleString()}.`);
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch("/api/pay/fee/stk-push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          phoneNumber: cleanPhone,
          amount: payAmount,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to initiate M-Pesa STK push");
      }

      const reqId = data.data.checkoutRequestId;
      setCheckoutRequestId(reqId);
      toast.success("M-Pesa prompt sent! Check your phone.");
      startPolling(reqId);
    } catch (err: any) {
      console.error("STK push error:", err);
      setPaymentError(err.message || "Unable to send M-Pesa prompt. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-10 px-4 sm:px-6 lg:px-8 flex flex-col items-center">
      <Toaster position="top-center" />

      {/* Main Container */}
      <div className="w-full max-w-4xl space-y-6">
        {/* Top Header Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 relative z-10">
            <div className="flex items-center gap-4">
              {school.logo ? (
                <div className="relative w-16 h-16 rounded-2xl overflow-hidden border border-slate-700 bg-slate-800">
                  <Image
                    src={school.logo}
                    alt={school.name}
                    fill
                    className="object-cover"
                  />
                </div>
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <HiBuildingOffice2 className="w-8 h-8" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                    {school.name}
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <HiShieldCheck className="w-3.5 h-3.5" />
                    Verified
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Official School Fee Statement • {initialData.academicYear} ({initialData.term})
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <span className="text-xs font-medium text-slate-400 uppercase tracking-wider block">
                Invoice Number
              </span>
              <span className="text-sm font-mono font-semibold text-slate-200">
                {invoice.invoiceNumber}
              </span>
            </div>
          </div>

          {/* Student Profile Ribbon */}
          <div className="mt-6 pt-6 border-t border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <span className="text-slate-400 block">Student Name</span>
              <span className="font-semibold text-slate-200 text-sm mt-0.5 flex items-center gap-1.5">
                <HiAcademicCap className="w-4 h-4 text-emerald-400" />
                {student.name}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Admission Number</span>
              <span className="font-semibold text-slate-200 text-sm mt-0.5 font-mono">
                {student.admissionNumber}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Class / Stream</span>
              <span className="font-semibold text-slate-200 text-sm mt-0.5">
                {student.currentClass}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Invoice Status</span>
              <span
                className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold mt-0.5 ${
                  paymentSuccess?.isFullyPaid || invoice.balance <= 0
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : invoice.amountPaid > 0
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                    : "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                }`}
              >
                {paymentSuccess?.isFullyPaid || invoice.balance <= 0
                  ? "Fully Paid"
                  : invoice.amountPaid > 0
                  ? "Partially Paid"
                  : "Unpaid"}
              </span>
            </div>
          </div>
        </div>

        {/* Payment Confirmation Banner if Already Paid */}
        {paymentSuccess && (
          <div className="bg-emerald-950/60 border border-emerald-500/40 rounded-3xl p-6 text-center space-y-3 shadow-xl">
            <div className="w-14 h-14 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto border border-emerald-500/30">
              <HiCheckCircle className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-emerald-300">
              {paymentSuccess.isFullyPaid
                ? "School Fees Fully Settled!"
                : "Payment Successfully Credited"}
            </h2>
            <p className="text-xs text-emerald-200/80 max-w-lg mx-auto">
              Receipt Reference: <strong className="font-mono text-white">{paymentSuccess.receiptNumber}</strong>.
              Your official student fee ledger has been updated automatically.
            </p>
            <div className="pt-2 flex justify-center gap-3">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700/60 hover:bg-emerald-600 text-white text-xs font-medium transition"
              >
                <HiPrinter className="w-4 h-4" />
                Print Receipt
              </button>
            </div>
          </div>
        )}

        {/* Two-Column Layout: Fee Breakdown + Payment Gateway */}
        {(!paymentSuccess || !paymentSuccess.isFullyPaid) && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column: Fee Breakdown (5 Cols) */}
            <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl flex flex-col justify-between">
              <div>
                <h3 className="text-base font-semibold text-white mb-4">
                  Fee Statement Summary
                </h3>

                <div className="space-y-3 divide-y divide-slate-800 text-xs">
                  {invoice.items.length > 0 ? (
                    invoice.items.map((item, idx) => (
                      <div key={idx} className="pt-3 first:pt-0 flex justify-between items-center">
                        <div>
                          <span className="font-medium text-slate-200 block">{item.name}</span>
                          {item.description && (
                            <span className="text-[11px] text-slate-500 block">{item.description}</span>
                          )}
                        </div>
                        <span className="font-mono text-slate-300 font-semibold">
                          {currency} {item.amount.toLocaleString()}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="py-2 text-slate-400 italic">
                      Standard Term Fee
                    </div>
                  )}
                </div>

                <div className="mt-6 pt-4 border-t border-slate-800 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-400">
                    <span>Total Term Fees</span>
                    <span className="font-mono font-medium text-slate-300">
                      {currency} {invoice.totalDue.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-400">
                    <span>Amount Paid to Date</span>
                    <span className="font-mono font-medium">
                      - {currency} {invoice.amountPaid.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-3 border-t border-slate-800 text-sm font-bold text-white">
                    <span>Current Balance Due</span>
                    <span className="font-mono text-emerald-400 text-base">
                      {currency} {invoice.balance.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              {/* School Support Info */}
              <div className="mt-6 pt-4 border-t border-slate-800/80 text-[11px] text-slate-500 space-y-1">
                {school.phone && <div>School Bursar: <span className="text-slate-400 font-mono">{school.phone}</span></div>}
                {school.email && <div>Support: <span className="text-slate-400">{school.email}</span></div>}
                <div>All payments are encrypted and issued with official school receipts.</div>
              </div>
            </div>

            {/* Right Column: Payment Tabs & Form (7 Cols) */}
            <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl">
              {/* Payment Method Selector Tabs */}
              <div className="flex rounded-2xl bg-slate-950 p-1 border border-slate-800 mb-6">
                <button
                  type="button"
                  onClick={() => setActiveTab("mpesa")}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold transition ${
                    activeTab === "mpesa"
                      ? "bg-emerald-600 text-white shadow-lg"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <HiDevicePhoneMobile className="w-4 h-4" />
                  M-Pesa Express
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("paybill")}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold transition ${
                    activeTab === "paybill"
                      ? "bg-emerald-600 text-white shadow-lg"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <HiBuildingOffice2 className="w-4 h-4" />
                  M-Pesa Paybill
                </button>
                {paymentGateways.card.enabled && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("card")}
                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold transition ${
                      activeTab === "card"
                        ? "bg-emerald-600 text-white shadow-lg"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <HiOutlineCreditCard className="w-4 h-4" />
                    Card / Bank
                  </button>
                )}
              </div>

              {/* Error Alert */}
              {paymentError && (
                <div className="mb-6 bg-rose-500/10 border border-rose-500/30 rounded-2xl p-4 flex items-start gap-3 text-rose-300 text-xs">
                  <HiExclamationCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-rose-400" />
                  <div>
                    <strong className="block font-semibold">Payment Alert</strong>
                    <span>{paymentError}</span>
                  </div>
                </div>
              )}

              {/* Tab 1: M-Pesa Express (STK Push) */}
              {activeTab === "mpesa" && (
                <div>
                  {isPolling ? (
                    <div className="py-10 text-center space-y-4">
                      <div className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/30 rounded-full flex items-center justify-center mx-auto text-emerald-400 animate-spin">
                        <HiArrowPath className="w-8 h-8" />
                      </div>
                      <h4 className="text-lg font-bold text-white">
                        Enter M-Pesa PIN on Your Phone
                      </h4>
                      <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                        A prompt has been sent to your phone for{" "}
                        <strong className="text-emerald-400">{currency} {payAmount.toLocaleString()}</strong>.
                        Please unlock your phone, enter your PIN, and this page will automatically confirm your receipt.
                      </p>
                      <div className="pt-2 text-[11px] text-slate-500 font-mono">
                        Request ID: {checkoutRequestId?.slice(0, 16)}...
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleMpesaSubmit} className="space-y-5">
                      {/* Amount to Pay */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                          Amount to Pay ({currency})
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min={minimumAmount}
                            max={invoice.balance}
                            value={payAmount}
                            onChange={(e) => setPayAmount(Number(e.target.value))}
                            disabled={!allowPartial}
                            className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 text-sm font-semibold text-white focus:outline-none focus:border-emerald-500 transition disabled:opacity-70 disabled:cursor-not-allowed"
                            required
                          />
                          {!allowPartial && (
                            <span className="absolute right-4 top-3 text-[11px] text-slate-500 font-medium">
                              Full Balance Required
                            </span>
                          )}
                        </div>
                        {allowPartial && (
                          <div className="flex justify-between items-center mt-1.5 text-[11px] text-slate-400">
                            <span>Minimum: {currency} {minimumAmount.toLocaleString()}</span>
                            <button
                              type="button"
                              onClick={() => setPayAmount(invoice.balance)}
                              className="text-emerald-400 hover:underline font-semibold"
                            >
                              Pay Full Balance ({currency} {invoice.balance.toLocaleString()})
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Phone Number Input */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                          M-Pesa Phone Number
                        </label>
                        <div className="relative">
                          <input
                            type="tel"
                            placeholder="e.g. 0712 345 678 or 2547..."
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-emerald-500 transition"
                            required
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">
                          You will receive an instant Lipa Na M-Pesa prompt on this handset.
                        </p>
                      </div>

                      {/* Submit Button */}
                      <button
                        type="submit"
                        disabled={isSubmitting || payAmount <= 0}
                        className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white font-semibold text-sm transition shadow-lg shadow-emerald-900/30 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isSubmitting ? (
                          <>
                            <HiArrowPath className="w-5 h-5 animate-spin" />
                            Sending Prompt...
                          </>
                        ) : (
                          <>
                            <HiDevicePhoneMobile className="w-5 h-5" />
                            Pay {currency} {payAmount.toLocaleString()} with M-Pesa
                          </>
                        )}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Tab 2: Manual Paybill */}
              {activeTab === "paybill" && (
                <div className="space-y-6 text-xs">
                  <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 space-y-4">
                    <div className="flex justify-between items-center">
                      <div>
                        <span className="text-slate-400 block text-[11px]">M-Pesa Business Number (Paybill)</span>
                        <span className="text-lg font-mono font-bold text-white tracking-wider">
                          {paymentGateways.mpesa.paybillNumber}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(paymentGateways.mpesa.paybillNumber, "Paybill Number")}
                        className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                      >
                        {copiedField === "Paybill Number" ? (
                          <HiClipboardDocumentCheck className="w-5 h-5 text-emerald-400" />
                        ) : (
                          <HiClipboardDocument className="w-5 h-5" />
                        )}
                      </button>
                    </div>

                    <div className="pt-3 border-t border-slate-800 flex justify-between items-center">
                      <div>
                        <span className="text-slate-400 block text-[11px]">Account Number (Student Reference)</span>
                        <span className="text-lg font-mono font-bold text-emerald-400 tracking-wider">
                          {paymentGateways.mpesa.accountReference}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(paymentGateways.mpesa.accountReference, "Account Number")}
                        className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                      >
                        {copiedField === "Account Number" ? (
                          <HiClipboardDocumentCheck className="w-5 h-5 text-emerald-400" />
                        ) : (
                          <HiClipboardDocument className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Step by Step Instructions */}
                  <div className="space-y-2.5">
                    <h5 className="font-semibold text-slate-200">How to Pay via Paybill:</h5>
                    <ol className="list-decimal list-inside space-y-1.5 text-slate-400 leading-relaxed text-xs">
                      <li>Open the M-Pesa menu or Safaricom App on your phone.</li>
                      <li>Select <strong>Lipa Na M-Pesa</strong> &rarr; <strong>Paybill</strong>.</li>
                      <li>Enter Business No: <strong className="font-mono text-slate-200">{paymentGateways.mpesa.paybillNumber}</strong>.</li>
                      <li>Enter Account No: <strong className="font-mono text-emerald-400">{paymentGateways.mpesa.accountReference}</strong>.</li>
                      <li>Enter the fee amount you wish to pay.</li>
                      <li>Enter your M-Pesa PIN and confirm the transaction.</li>
                    </ol>
                  </div>

                  <div className="bg-slate-800/40 border border-slate-800 rounded-xl p-3 text-[11px] text-slate-400">
                    Paybill payments are automatically matched to this student and reconciled within 60 seconds of Safaricom confirmation.
                  </div>
                </div>
              )}

              {/* Tab 3: Card / Paystack */}
              {activeTab === "card" && paymentGateways.card.enabled && (
                <div className="py-8 text-center space-y-4">
                  <div className="w-14 h-14 bg-indigo-500/10 text-indigo-400 rounded-full flex items-center justify-center mx-auto border border-indigo-500/20">
                    <HiOutlineCreditCard className="w-7 h-7" />
                  </div>
                  <h4 className="text-base font-bold text-white">
                    Debit / Credit Card Payment
                  </h4>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                    Visa, Mastercard, and International bank cards are processed securely via encrypted payment gateways.
                  </p>
                  <button
                    type="button"
                    onClick={() => toast("Card payment checkout will initialize.", { icon: "💳" })}
                    className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition shadow-lg shadow-indigo-900/30"
                  >
                    Proceed to Card Checkout ({currency} {invoice.balance.toLocaleString()})
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer Security Badges */}
        <div className="pt-4 text-center text-xs text-slate-500 space-y-1">
          <div className="flex items-center justify-center gap-2">
            <HiShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>256-Bit Bank Grade SSL Encryption • Direct Reconciliation with Safaricom Daraja</span>
          </div>
          <div>Powered by SalesmanPro School Operating System</div>
        </div>
      </div>
    </div>
  );
}

