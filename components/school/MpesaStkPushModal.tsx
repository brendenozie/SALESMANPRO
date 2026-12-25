"use client";

import React, { useState } from "react";
import {
  HiXMark,
  HiDevicePhoneMobile,
  HiCheckCircle,
  HiExclamationTriangle,
  HiArrowPath,
  HiShieldCheck,
} from "react-icons/hi2";

interface MpesaStkPushModalProps {
  isOpen: boolean;
  onClose: () => void;
  payLinkCode: string;
  studentName: string;
  defaultPhone?: string;
  defaultAmount: number;
  currency?: string;
  onPaymentSuccess?: () => void;
}

export default function MpesaStkPushModal({
  isOpen,
  onClose,
  payLinkCode,
  studentName,
  defaultPhone = "",
  defaultAmount,
  currency = "KES",
  onPaymentSuccess,
}: MpesaStkPushModalProps) {
  const [phone, setPhone] = useState(defaultPhone);
  const [amount, setAmount] = useState<number | string>(defaultAmount || 1000);
  const [status, setStatus] = useState<"IDLE" | "SENDING" | "PROMPTED" | "SUCCESS" | "ERROR">("IDLE");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [checkoutRequestId, setCheckoutRequestId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleInitiateStk = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("SENDING");
    setErrorMessage(null);

    let cleanPhone = phone.trim().replace(/[\s\-\+\(\)]/g, "");
    if (cleanPhone.startsWith("0")) cleanPhone = `254${cleanPhone.slice(1)}`;
    if (!cleanPhone.startsWith("254") && cleanPhone.length === 9) cleanPhone = `254${cleanPhone}`;

    if (!cleanPhone.startsWith("254") || cleanPhone.length !== 12) {
      setErrorMessage("Please enter a valid Safaricom phone number (e.g. 0712 345 678).");
      setStatus("ERROR");
      return;
    }

    const payNum = Number(amount);
    if (isNaN(payNum) || payNum <= 0) {
      setErrorMessage("Please enter a valid payment amount.");
      setStatus("ERROR");
      return;
    }

    try {
      const res = await fetch("/api/pay/fee/stk-push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: payLinkCode,
          phoneNumber: cleanPhone,
          amount: payNum,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setStatus("PROMPTED");
        setCheckoutRequestId(data.data?.CheckoutRequestID || data.data?.checkoutRequestId || null);
      } else {
        setStatus("ERROR");
        setErrorMessage(data.message || "Failed to trigger M-Pesa STK Push prompt.");
      }
    } catch (err: any) {
      setStatus("ERROR");
      setErrorMessage(err?.message || "Network error communicating with M-Pesa gateway.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md shadow-2xl text-slate-900 dark:text-white overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-950/40">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/20">
              <HiDevicePhoneMobile className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Lipa na M-Pesa Online</h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">School Fee Settlement for {studentName}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <HiXMark className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          {status === "PROMPTED" ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto animate-pulse">
                <HiDevicePhoneMobile className="w-9 h-9" />
              </div>
              <div className="space-y-1">
                <h4 className="text-base font-bold text-slate-900 dark:text-white">M-Pesa Prompt Dispatched!</h4>
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  Please check your phone <strong>{phone}</strong> and enter your <strong>M-Pesa PIN</strong> to complete payment.
                </p>
                {checkoutRequestId && (
                  <p className="text-[10px] font-mono text-slate-500 pt-1">
                    Req ID: {checkoutRequestId}
                  </p>
                )}
              </div>
              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (onPaymentSuccess) onPaymentSuccess();
                    onClose();
                  }}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-lg shadow-emerald-900/30"
                >
                  I Have Entered My PIN
                </button>
                <button
                  type="button"
                  onClick={() => setStatus("IDLE")}
                  className="w-full py-2 rounded-xl text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 text-xs transition"
                >
                  Resend or Change Number
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleInitiateStk} className="space-y-4">
              {errorMessage && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-800/80 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                  <HiExclamationTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-700 dark:text-rose-400" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  M-Pesa Phone Number
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    placeholder="0712 345 678"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full pl-3 pr-3 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white text-sm font-mono focus:border-emerald-500 outline-none"
                  />
                </div>
                <span className="text-[11px] text-slate-500 mt-1 block">
                  The Safaricom line that will receive the M-Pesa PIN prompt.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Amount to Pay ({currency})
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white text-sm font-mono font-bold focus:border-emerald-500 outline-none"
                />
              </div>

              <div className="p-3 rounded-xl bg-slate-50/60 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 text-[11px] text-slate-600 dark:text-slate-400">
                <HiShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400 flex-shrink-0" />
                <span>Instant STK push verified through Safaricom Daraja API.</span>
              </div>

              <button
                type="submit"
                disabled={status === "SENDING"}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold transition shadow-lg shadow-emerald-900/40 flex items-center justify-center gap-2"
              >
                {status === "SENDING" ? (
                  <>
                    <HiArrowPath className="w-4 h-4 animate-spin" />
                    <span>Contacting Safaricom...</span>
                  </>
                ) : (
                  <>
                    <span>Send M-Pesa PIN Prompt</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

