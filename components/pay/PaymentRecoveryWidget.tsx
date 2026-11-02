"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  DevicePhoneMobileIcon,
  CreditCardIcon,
  TruckIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  XCircleIcon,
  ExclamationTriangleIcon,
  ClockIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";

export interface PaymentRecoveryWidgetProps {
  orderId: string;
  trackingNumber: string;
  initialPaymentStatus: string;
  totalAmount: number;
  currency?: string | null;
  customerPhone?: string | null;
  customerEmail?: string | null;
  storeSlug?: string | null;
  storeName?: string | null;
  onPaymentSuccess?: (data: any) => void;
  onRestoreCart?: () => void;
}

export default function PaymentRecoveryWidget({
  orderId,
  trackingNumber,
  initialPaymentStatus,
  totalAmount,
  currency = "KES",
  customerPhone = "",
  customerEmail = "",
  storeSlug,
  storeName,
  onPaymentSuccess,
  onRestoreCart,
}: PaymentRecoveryWidgetProps) {
  const [paymentStatus, setPaymentStatus] = useState<string>(
    initialPaymentStatus?.toUpperCase() || "PENDING"
  );
  const [selectedMethod, setSelectedMethod] = useState<"mpesa" | "paystack" | "cod">("mpesa");
  const [phone, setPhone] = useState<string>(customerPhone || "");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number>(0);
  const [isPolling, setIsPolling] = useState<boolean>(false);

  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Sync initial status if prop updates
  useEffect(() => {
    if (initialPaymentStatus) {
      setPaymentStatus(initialPaymentStatus.toUpperCase());
    }
  }, [initialPaymentStatus]);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);

  // Poll status endpoint
  const startStatusPolling = (refId: string) => {
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    setIsPolling(true);
    setCountdown(60);

    const startTime = Date.now();

    pollIntervalRef.current = setInterval(async () => {
      try {
        const elapsed = (Date.now() - startTime) / 1000;
        setCountdown((prev) => Math.max(0, 60 - Math.floor(elapsed)));

        const res = await fetch(`/api/shop/orders/status?orderId=${encodeURIComponent(refId)}`, {
          cache: "no-store",
        });

        if (res.ok) {
          const json = await res.json();
          if (json.isPaid) {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            setIsPolling(false);
            setPaymentStatus("COMPLETED");
            setSuccessMessage("Payment confirmed! Your order is now paid and confirmed.");
            if (onPaymentSuccess) onPaymentSuccess(json);
            return;
          }

          if (json.isCancelled) {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            setIsPolling(false);
            setPaymentStatus("CANCELLED");
            setErrorMessage(
              "Your payment was cancelled on your device. No funds were deducted. You can try again or choose another payment method."
            );
            return;
          }

          if (json.isExpired || elapsed >= 65) {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            setIsPolling(false);
            setPaymentStatus("EXPIRED");
            setErrorMessage(
              "The M-Pesa prompt timed out. Please verify your phone number and try again."
            );
            return;
          }

          if (json.isFailed) {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            setIsPolling(false);
            setPaymentStatus("FAILED");
            setErrorMessage(
              json.customerMessage || "We couldn't complete your payment. Please try another method."
            );
            return;
          }
        }
      } catch (err) {
        console.warn("[PaymentRecoveryWidget] Status poll error:", err);
      }
    }, 2500);
  };

  const handleRetryPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const payload: any = {
        orderId: trackingNumber || orderId,
        paymentOption: selectedMethod,
        phone: phone.replace(/\D/g, ""),
        mpesaPhone: phone.replace(/\D/g, ""),
        email: customerEmail,
        idempotencyKey: `RETRY-${orderId}-${Date.now()}`,
      };

      if (selectedMethod === "mpesa") {
        const cleanPhone = phone.replace(/\D/g, "");
        if (!cleanPhone || cleanPhone.length < 9) {
          throw new Error("Please enter a valid Safaricom phone number (e.g. 2547XXXXXXXX or 07XXXXXXXX).");
        }
      }

      const res = await fetch("/api/shop/orders/pay", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": payload.idempotencyKey,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (data.isAlreadyPaid) {
          setPaymentStatus("COMPLETED");
          setSuccessMessage("This order has already been paid and confirmed!");
          if (onPaymentSuccess) onPaymentSuccess(data);
          return;
        }
        throw new Error(data.error || data.message || "Failed to initialize payment retry.");
      }

      // If online card gateway returns authorization URL
      if (data.authorizationUrl || data.approveLink) {
        window.location.href = data.authorizationUrl || data.approveLink;
        return;
      }

      if (selectedMethod === "cod") {
        setPaymentStatus("PENDING");
        setSuccessMessage(
          "Payment method switched to Cash on Delivery. Please have the exact payment ready upon delivery."
        );
        if (onPaymentSuccess) onPaymentSuccess(data);
        return;
      }

      // If M-Pesa STK push
      if (selectedMethod === "mpesa") {
        setPaymentStatus("INITIATED");
        startStatusPolling(trackingNumber || orderId);
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Unable to process payment attempt. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isPaid = paymentStatus === "COMPLETED" || paymentStatus === "PAID";
  const isCancelled = paymentStatus === "CANCELLED";
  const isExpired = paymentStatus === "EXPIRED";
  const isFailed = paymentStatus === "FAILED" || isExpired || isCancelled;

  if (isPaid) {
    return (
      <div className="p-4 sm:p-5 rounded-2xl border bg-emerald-500/10 border-emerald-500/30 text-emerald-950 dark:text-emerald-300 backdrop-blur-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
            <CheckCircleIcon className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div>
            <p className="font-black uppercase tracking-wider text-sm">Payment Verified & Settled</p>
            <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
              Full payment of <strong>{currency} {totalAmount.toLocaleString()}</strong> has been safely confirmed for Order #{trackingNumber}.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-lg space-y-4">
      {/* 1. Status Alert Header */}
      <div className="flex items-start gap-3">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            isCancelled
              ? "bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400"
              : isExpired
              ? "bg-orange-500/10 border border-orange-500/30 text-orange-600 dark:text-orange-400"
              : isFailed
              ? "bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400"
              : "bg-blue-500/10 border border-blue-500/30 text-blue-600 dark:text-blue-400"
          }`}
        >
          {isCancelled ? (
            <XCircleIcon className="w-6 h-6" />
          ) : isExpired ? (
            <ClockIcon className="w-6 h-6" />
          ) : isFailed ? (
            <ExclamationTriangleIcon className="w-6 h-6" />
          ) : (
            <ArrowPathIcon className="w-6 h-6 animate-spin" />
          )}
        </div>
        <div className="flex-1">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-extrabold text-sm uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
              {isCancelled
                ? "Payment Cancelled by Customer"
                : isExpired
                ? "Payment Request Expired"
                : isFailed
                ? "Payment Incomplete / Failed"
                : "Payment Awaiting Action"}
            </h4>
            <span className="text-xs font-black px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300">
              {currency} {totalAmount.toLocaleString()}
            </span>
          </div>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
            {isCancelled
              ? "Your payment was cancelled. No successful payment has been confirmed. You can try again or choose another payment method below."
              : isExpired
              ? "This payment request has expired. You can safely start a new payment attempt."
              : isFailed
              ? "We couldn't complete your payment. Please check your payment method or choose another option below."
              : "Waiting for your confirmation. Please check your phone for the M-Pesa STK prompt."}
          </p>
        </div>
      </div>

      {/* 2. Active Polling / Countdown State */}
      {isPolling && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ArrowPathIcon className="w-4 h-4 text-amber-500 animate-spin" />
              <span className="text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wide">
                Prompt Sent • Checking for PIN Confirmation
              </span>
            </div>
            <span className="text-xs font-black text-amber-600 dark:text-amber-400">
              {countdown}s remaining
            </span>
          </div>
          <p className="text-[11px] text-amber-700 dark:text-amber-300">
            Please enter your M-Pesa PIN on your phone (<strong>{phone}</strong>). This screen will automatically update the moment your payment is verified.
          </p>
        </div>
      )}

      {/* Error or Success feedback */}
      {errorMessage && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-700 dark:text-rose-400 flex items-start gap-2">
          <ExclamationTriangleIcon className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-700 dark:text-emerald-400 flex items-start gap-2">
          <CheckCircleIcon className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* 3. Payment Method Options */}
      {!isPolling && (
        <form onSubmit={handleRetryPayment} className="space-y-3 pt-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            Select Payment Recovery Option:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setSelectedMethod("mpesa")}
              className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition ${
                selectedMethod === "mpesa"
                  ? "bg-emerald-500/10 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-bold shadow-xs"
                  : "bg-zinc-50 dark:bg-zinc-800/50 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400"
              }`}
            >
              <DevicePhoneMobileIcon className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <p className="text-xs font-bold leading-none">M-Pesa Express</p>
                <p className="text-[10px] text-zinc-500 mt-1">Instant STK Push</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedMethod("paystack")}
              className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition ${
                selectedMethod === "paystack"
                  ? "bg-blue-500/10 border-blue-500 text-blue-900 dark:text-blue-200 font-bold shadow-xs"
                  : "bg-zinc-50 dark:bg-zinc-800/50 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400"
              }`}
            >
              <CreditCardIcon className="w-5 h-5 text-blue-600 shrink-0" />
              <div>
                <p className="text-xs font-bold leading-none">Card / Paystack</p>
                <p className="text-[10px] text-zinc-500 mt-1">Visa, Master, Amex</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSelectedMethod("cod")}
              className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition ${
                selectedMethod === "cod"
                  ? "bg-amber-500/10 border-amber-500 text-amber-900 dark:text-amber-200 font-bold shadow-xs"
                  : "bg-zinc-50 dark:bg-zinc-800/50 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400"
              }`}
            >
              <TruckIcon className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <p className="text-xs font-bold leading-none">Cash on Delivery</p>
                <p className="text-[10px] text-zinc-500 mt-1">Pay on Arrival</p>
              </div>
            </button>
          </div>

          {/* M-Pesa Phone Input if M-Pesa selected */}
          {selectedMethod === "mpesa" && (
            <div className="pt-2">
              <label
                htmlFor="retry-phone"
                className="block text-[11px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1"
              >
                M-Pesa Safaricom Line
              </label>
              <input
                id="retry-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="2547XXXXXXXX or 07XXXXXXXX"
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider transition shadow-md flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <ArrowPathIcon className="w-4 h-4 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <>
                  <ShieldCheckIcon className="w-4 h-4" />
                  <span>
                    {selectedMethod === "mpesa"
                      ? "Send M-Pesa Prompt Now"
                      : selectedMethod === "paystack"
                      ? "Proceed to Card Payment"
                      : "Switch to Cash on Delivery"}
                  </span>
                </>
              )}
            </button>

            {onRestoreCart && (
              <button
                type="button"
                onClick={onRestoreCart}
                className="py-3 px-4 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-bold text-xs uppercase tracking-wider transition"
              >
                Edit Cart
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

