"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  XMarkIcon,
  SparklesIcon,
  CheckBadgeIcon,
  CubeIcon,
  ArrowRightIcon,
  ShieldCheckIcon,
  BoltIcon,
  CreditCardIcon,
  ReceiptPercentIcon,
  DocumentTextIcon,
  ArrowTopRightOnSquareIcon,
  DevicePhoneMobileIcon,
  CheckCircleIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";
import { toast } from "react-hot-toast";

export interface CapacityPackage {
  id: string;
  name: string;
  slug: string;
  listingSlots: number;
  price: number;
  currency: string;
  isActive: boolean;
  isPromotional?: boolean;
  promoPrice?: number | null;
  description?: string | null;
  features: string[];
}

interface GhubaCapacityUpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  storeSlug?: string;
  currentSlots: number;
  activeCount: number;
  purchasedSlots: number;
}

export default function GhubaCapacityUpgradeModal({
  isOpen,
  onClose,
  onSuccess,
  storeSlug,
  currentSlots,
  activeCount,
  purchasedSlots,
}: GhubaCapacityUpgradeModalProps) {
  const [packages, setPackages] = useState<CapacityPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPackageId, setSelectedPackageId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"MPESA" | "PAYSTACK">("MPESA");
  const [mpesaPhone, setMpesaPhone] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [stkPending, setStkPending] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const [activeReference, setActiveReference] = useState<string | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"packages" | "compare">("packages");

  useEffect(() => {
    if (!isOpen) return;
    let isMounted = true;

    // Reset transaction states
    setIsProcessing(false);
    setStkPending(false);
    setPaymentSuccess(false);
    setCountdown(60);
    setActiveReference(null);
    setError(null);

    // Pre-fill phone from localStorage if previously used
    try {
      const savedPhone =
        localStorage.getItem("ghuba_checkout_phone") ||
        localStorage.getItem("sp_checkout_phone");
      if (savedPhone) setMpesaPhone(savedPhone);
    } catch { }

    async function loadPackages() {
      try {
        setLoading(true);
        const res = await fetch("/api/ghuba/seller/capacity/packages", { credentials: "include" });
        const data = await res.json();
        if (isMounted && data.packages && Array.isArray(data.packages)) {
          setPackages(data.packages);
          if (data.packages.length > 0) {
            setSelectedPackageId(data.packages[0].id);
          }
        }
      } catch (err: any) {
        console.error("Failed to load capacity packages:", err);
        setError("Could not load packages. Please try again.");
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadPackages();
  }, [isOpen]);

  // STK Push Countdown Timer
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (stkPending && countdown > 0 && !paymentSuccess) {
      timer = setInterval(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [stkPending, countdown, paymentSuccess]);

  // Real-time verification polling for M-Pesa STK Prompt
  useEffect(() => {
    let pollInterval: NodeJS.Timeout;
    if (stkPending && activeReference && !paymentSuccess) {
      pollInterval = setInterval(async () => {
        try {
          const res = await fetch(
            `/api/ghuba/seller/capacity/verify?reference=${encodeURIComponent(activeReference)}&format=json`
          );
          if (res.ok) {
            const data = await res.json();
            if (data.success && data.status === "COMPLETED") {
              setPaymentSuccess(true);
              setStkPending(false);
              toast.success(`Payment verified! Added ${data.slotsGranted} listing slots!`, {
                icon: "🎉",
                duration: 6000,
              });

              if (typeof navigator !== "undefined" && navigator.vibrate) {
                try {
                  navigator.vibrate([40, 60, 40, 60, 80]);
                } catch { }
              }

              setTimeout(() => {
                onSuccess?.();
                onClose();
              }, 2200);
            } else if (data.status === "FAILED") {
              setStkPending(false);
              setError(data.error || "M-Pesa payment prompt was not completed.");
            }
          }
        } catch (pollErr) {
          console.warn("[Capacity Poll Error]:", pollErr);
        }
      }, 2500);
    }
    return () => clearInterval(pollInterval);
  }, [stkPending, activeReference, paymentSuccess, onSuccess, onClose]);

  const sanitizePhone = (val: string) => {
    let cleaned = val.replace(/\D/g, "");
    if (cleaned.startsWith("0")) {
      cleaned = "254" + cleaned.slice(1);
    } else if (cleaned.startsWith("+254")) {
      cleaned = cleaned.slice(1);
    } else if ((cleaned.startsWith("7") || cleaned.startsWith("1")) && cleaned.length === 9) {
      cleaned = "254" + cleaned;
    }
    return cleaned;
  };

  const handleInitiatePurchase = async () => {
    if (!selectedPackageId) return;
    setIsProcessing(true);
    setError(null);

    const isMpesa = paymentMethod === "MPESA";
    const formattedPhone = sanitizePhone(mpesaPhone);

    if (isMpesa) {
      if (!formattedPhone || formattedPhone.length !== 12 || !formattedPhone.startsWith("254")) {
        setError("Please enter a valid Safaricom phone number (e.g. 0712345678 or 0112345678)");
        setIsProcessing(false);
        return;
      }
      try {
        localStorage.setItem("ghuba_checkout_phone", mpesaPhone);
      } catch { }
    }

    try {
      const res = await fetch("/api/ghuba/seller/capacity/purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          packageId: selectedPackageId,
          paymentMethod,
          phone: formattedPhone,
          mpesaPhone: formattedPhone,
          returnUrl: `${window.location.origin}/api/ghuba/seller/capacity/verify`,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to initialize payment gateway.");
      }

      if (isMpesa) {
        // M-Pesa STK Prompt Sent
        setActiveReference(data.reference);
        setStkPending(true);
        setCountdown(60);
        toast.success("M-Pesa STK Prompt sent! Enter your PIN on your phone.", {
          icon: "📱",
          duration: 6000,
        });

        if (typeof navigator !== "undefined" && navigator.vibrate) {
          try {
            navigator.vibrate([30, 50, 30]);
          } catch { }
        }
      } else if (data.authorizationUrl) {
        // Redirect to Paystack secure card checkout
        window.location.href = data.authorizationUrl;
      } else {
        throw new Error("No authorization URL returned by payment gateway.");
      }
    } catch (err: any) {
      console.error("Purchase error:", err);
      setError(err?.message || "An unexpected payment error occurred.");
    } finally {
      setIsProcessing(false);
    }
  };

  if (!isOpen) return null;

  const selectedPkg = packages.find((p) => p.id === selectedPackageId) || packages[0];
  const effectivePrice = selectedPkg
    ? (selectedPkg.isPromotional && selectedPkg.promoPrice ? selectedPkg.promoPrice : selectedPkg.price)
    : 0;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/80 backdrop-blur-sm transition-opacity"
        />

        {/* Modal Dialog */}
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 30, scale: 0.98 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="relative w-full sm:max-w-3xl bg-white dark:bg-zinc-900 rounded-t-[2rem] sm:rounded-3xl shadow-2xl border-t sm:border border-zinc-200 dark:border-zinc-800 flex flex-col z-10 max-h-[92vh] overflow-hidden"
        >
          {/* Header */}
          <div className="px-6 py-5 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-900/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
                <CubeIcon className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-zinc-900 dark:text-white">
                  Expand Marketplace Capacity
                </h3>
                <p className="text-xs text-zinc-500">
                  Currently using <strong className="text-zinc-800 dark:text-zinc-200">{activeCount}</strong> of{" "}
                  <strong className="text-zinc-800 dark:text-zinc-200">{currentSlots}</strong> slots (
                  {purchasedSlots > 0 ? `${purchasedSlots} purchased` : "10 free included"})
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="flex border-b border-zinc-100 dark:border-zinc-800 px-6 bg-white dark:bg-zinc-900 text-xs font-bold">
            <button
              onClick={() => setActiveTab("packages")}
              className={`py-3 px-4 border-b-2 transition-colors ${activeTab === "packages"
                  ? "border-amber-500 text-amber-600 dark:text-amber-400"
                  : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                }`}
            >
              Capacity Packages
            </button>
            <button
              onClick={() => setActiveTab("compare")}
              className={`py-3 px-4 border-b-2 transition-colors ${activeTab === "compare"
                  ? "border-amber-500 text-amber-600 dark:text-amber-400"
                  : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                }`}
            >
              All-In-One Business Store
            </button>
          </div>

          {/* Modal Body */}
          <div className="p-6 overflow-y-auto max-h-[62vh] space-y-6">
            {error && (
              <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300 text-xs font-semibold flex items-center justify-between">
                <span>{error}</span>
                <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700 ml-2">
                  <XMarkIcon className="w-4 h-4" />
                </button>
              </div>
            )}

            {paymentSuccess ? (
              <div className="py-12 px-6 text-center space-y-4 animate-in fade-in zoom-in-95 duration-300">
                <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-500 mx-auto flex items-center justify-center">
                  <CheckCircleIcon className="w-10 h-10" />
                </div>
                <h4 className="text-xl font-black text-zinc-900 dark:text-white">
                  Payment Confirmed!
                </h4>
                <p className="text-sm text-zinc-500 max-w-sm mx-auto">
                  Your new marketplace listing capacity has been activated immediately.
                </p>
              </div>
            ) : stkPending ? (
              /* M-Pesa STK Prompt Countdown & Verification Screen */
              <div className="py-8 px-6 rounded-3xl bg-zinc-900 border border-amber-500/30 text-white space-y-6 text-center animate-in fade-in duration-200">
                <div className="relative mx-auto w-16 h-16 flex items-center justify-center">
                  <span className="absolute inset-0 rounded-full bg-amber-500/20 animate-ping" />
                  <div className="relative w-14 h-14 rounded-full bg-amber-500 text-black flex items-center justify-center shadow-lg shadow-amber-500/30">
                    <DevicePhoneMobileIcon className="w-7 h-7" />
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-lg font-black text-white">
                    Check Your Phone for M-Pesa PIN
                  </h4>
                  <p className="text-xs text-zinc-300 max-w-sm mx-auto leading-relaxed">
                    Safaricom STK Prompt sent to <strong className="text-amber-400 font-mono">{mpesaPhone}</strong> for{" "}
                    <strong className="text-white">KES {effectivePrice.toLocaleString()}</strong>.
                  </p>
                </div>

                <div className="flex items-center justify-center gap-3">
                  <div className="text-2xl font-black font-mono text-amber-400 bg-black/50 px-4 py-2 rounded-xl border border-white/10">
                    {countdown}s
                  </div>
                  <div className="flex items-center gap-2 text-xs font-bold text-zinc-400">
                    <ArrowPathIcon className="w-4 h-4 animate-spin text-amber-400" />
                    <span>Auto-verifying payment...</span>
                  </div>
                </div>

                <div className="pt-2 flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setStkPending(false);
                      setIsProcessing(false);
                    }}
                    className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-300"
                  >
                    Change Phone / Cancel
                  </button>
                  {countdown === 0 && (
                    <button
                      type="button"
                      onClick={handleInitiatePurchase}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs font-black text-black"
                    >
                      Resend STK Prompt
                    </button>
                  )}
                </div>
              </div>
            ) : activeTab === "packages" ? (
              <div className="space-y-6">
                {/* 1. Package Grid Selection */}
                {loading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {[1, 2, 3].map((n) => (
                      <div key={n} className="h-44 rounded-2xl bg-zinc-100 dark:bg-zinc-800 animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {packages.map((pkg) => {
                      const isSelected = pkg.id === selectedPackageId;
                      const price = pkg.isPromotional && pkg.promoPrice ? pkg.promoPrice : pkg.price;

                      return (
                        <div
                          key={pkg.id}
                          onClick={() => setSelectedPackageId(pkg.id)}
                          className={`relative cursor-pointer rounded-2xl p-5 border-2 transition-all flex flex-col justify-between ${isSelected
                              ? "border-amber-500 bg-amber-50/30 dark:bg-amber-500/10 shadow-lg shadow-amber-500/10"
                              : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-900"
                            }`}
                        >
                          {pkg.isPromotional && (
                            <div className="absolute -top-3 right-4 bg-gradient-to-r from-amber-500 to-orange-500 text-black text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-md">
                              Promo
                            </div>
                          )}

                          <div className="space-y-2">
                            <h4 className="font-black text-sm text-zinc-900 dark:text-white">
                              {pkg.name}
                            </h4>
                            <div className="flex items-baseline gap-1">
                              <span className="text-2xl font-black text-zinc-900 dark:text-white">
                                +{pkg.listingSlots}
                              </span>
                              <span className="text-xs font-bold text-zinc-500">Listings</span>
                            </div>

                            <p className="text-[11px] text-zinc-500 leading-snug">
                              {pkg.description || `Expands your Ghuba marketplace limit by +${pkg.listingSlots} active product listings.`}
                            </p>
                          </div>

                          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800/80 mt-4 flex items-baseline justify-between">
                            <div>
                              <span className="text-xs font-bold text-zinc-400 block -mb-1">
                                One-Time
                              </span>
                              <span className="text-base font-black text-amber-600 dark:text-amber-400">
                                {pkg.currency} {price.toLocaleString()}
                              </span>
                            </div>

                            <div
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${isSelected
                                  ? "border-amber-500 bg-amber-500 text-white"
                                  : "border-zinc-300 dark:border-zinc-700"
                                }`}
                            >
                              {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 2. Payment Method Selector */}
                {selectedPkg && (
                  <div className="p-5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-700/60 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Select Payment Method
                      </span>
                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full flex items-center gap-1">
                        <ShieldCheckIcon className="w-3.5 h-3.5" />
                        Ghuba Verified
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Option 1: M-Pesa Express (Default) */}
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("MPESA")}
                        className={`p-3.5 rounded-xl border text-left transition-all flex items-center justify-between ${paymentMethod === "MPESA"
                            ? "border-emerald-500 bg-emerald-50/40 dark:bg-emerald-500/10 ring-2 ring-emerald-500/20"
                            : "border-zinc-200 dark:border-zinc-700/80 hover:border-zinc-300 dark:hover:border-zinc-600 bg-white dark:bg-zinc-800"
                          }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-black text-xs">
                            M
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-xs text-zinc-900 dark:text-white">
                                M-Pesa Express
                              </span>
                              <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded bg-emerald-500 text-white">
                                Default
                              </span>
                            </div>
                            <span className="text-[10px] text-zinc-500 block">
                              Instant STK prompt to your phone
                            </span>
                          </div>
                        </div>

                        <div
                          className={`w-4 h-4 rounded-full border flex items-center justify-center ${paymentMethod === "MPESA"
                              ? "border-emerald-500 bg-emerald-500 text-white"
                              : "border-zinc-300 dark:border-zinc-600"
                            }`}
                        >
                          {paymentMethod === "MPESA" && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                      </button>

                      {/* Option 2: Card / Bank (Paystack) */}
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("PAYSTACK")}
                        className={`p-3.5 rounded-xl border text-left transition-all flex items-center justify-between ${paymentMethod === "PAYSTACK"
                            ? "border-blue-500 bg-blue-50/40 dark:bg-blue-500/10 ring-2 ring-blue-500/20"
                            : "border-zinc-200 dark:border-zinc-700/80 hover:border-zinc-300 dark:hover:border-zinc-600 bg-white dark:bg-zinc-800"
                          }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                            <CreditCardIcon className="w-5 h-5" />
                          </div>
                          <div>
                            <span className="font-bold text-xs text-zinc-900 dark:text-white block">
                              Credit / Debit Card
                            </span>
                            <span className="text-[10px] text-zinc-500 block">
                              Visa, Mastercard (Paystack)
                            </span>
                          </div>
                        </div>

                        <div
                          className={`w-4 h-4 rounded-full border flex items-center justify-center ${paymentMethod === "PAYSTACK"
                              ? "border-blue-500 bg-blue-500 text-white"
                              : "border-zinc-300 dark:border-zinc-600"
                            }`}
                        >
                          {paymentMethod === "PAYSTACK" && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                      </button>
                    </div>

                    {/* M-Pesa Phone Input Field */}
                    {paymentMethod === "MPESA" && (
                      <div className="pt-2 border-t border-zinc-200/60 dark:border-zinc-700/60 space-y-2">
                        <label className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300 flex items-center justify-between">
                          <span>M-Pesa Safaricom Phone Number</span>
                          <span className="text-[10px] text-zinc-400">Target for STK Prompt</span>
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                            <DevicePhoneMobileIcon className="w-4 h-4" />
                          </div>
                          <input
                            type="tel"
                            value={mpesaPhone}
                            onChange={(e) => setMpesaPhone(e.target.value)}
                            placeholder="0712 345 678 or 0112 345 678"
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-bold text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                          />
                        </div>
                        <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                          A prompt will appear automatically on this phone asking for your M-Pesa PIN.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* 3. Capacity Preview Summary */}
                {selectedPkg && (
                  <div className="p-4 rounded-2xl bg-zinc-100/80 dark:bg-zinc-800/60 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-zinc-900 dark:text-white block">
                        New Capacity Preview
                      </span>
                      <span className="text-zinc-500">
                        {currentSlots} current slots + {selectedPkg.listingSlots} purchased slots ={" "}
                        <strong className="text-amber-600 dark:text-amber-400">
                          {currentSlots + selectedPkg.listingSlots} Total Listing Capacity
                        </strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                      <ShieldCheckIcon className="w-4 h-4" />
                      <span>Instant Activation</span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Compare with SalesmanPro Business Tab */
              <div className="space-y-5">
                <div className="p-5 rounded-2xl bg-gradient-to-br from-zinc-900 to-zinc-950 text-white space-y-3">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-[10px] font-bold uppercase tracking-wider">
                    <SparklesIcon className="w-3.5 h-3.5" />
                    Complete Business Solution
                    Powered by SalesmanPro
                  </div>
                  <h4 className="text-lg font-black">
                    Looking for More than Just Marketplace Slots?
                    Advanced ERP, Accounting, Website Builder &amp; POS
                  </h4>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    SalesmanPro transforms your single-channel marketplace store into an omnichannel business operating physical POS counters, an independent online storefront, and automated financial accounting.
                    Ghuba handles your marketplace listings, capacity slots, and orders. For full website customization, accounting, financial reports, staff permissions, multi-branch inventory, and counter POS, continue on SalesmanPro.
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                    <thead className="bg-zinc-100 dark:bg-zinc-800/80 font-bold text-zinc-700 dark:text-zinc-200">
                      <tr>
                        <th className="p-3">Feature</th>
                        <th className="p-3">Ghuba Capacity Only</th>
                        <th className="p-3 text-amber-600 dark:text-amber-400">SalesmanPro Starter</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      <tr>
                        <td className="p-3 font-medium">Marketplace Listings</td>
                        <td className="p-3">Included + Purchased</td>
                        <td className="p-3 font-bold text-emerald-600">25 to Unlimited</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-medium">Personal Store Website & Domain</td>
                        <td className="p-3 text-zinc-400">❌ Marketplace only</td>
                        <td className="p-3 font-bold text-emerald-600">✅ Custom .co.ke domain</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-medium">Barcode Counter POS</td>
                        <td className="p-3 text-zinc-400">❌ Not included</td>
                        <td className="p-3 font-bold text-emerald-600">✅ Full Touch POS</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-medium">M-Pesa Till Sync & Invoicing</td>
                        <td className="p-3 text-zinc-400">❌ Not included</td>
                        <td className="p-3 font-bold text-emerald-600">✅ Automated receipts</td>
                      </tr>
                      <tr>
                        <td className="p-3 font-medium">Multi-Staff Permissions</td>
                        <td className="p-3 text-zinc-400">❌ Single login</td>
                        <td className="p-3 font-bold text-emerald-600">✅ 3 to 10+ staff logins</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="text-center pt-2">
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <a
                      href={`/api/auth/handover?target=https://salesmanpro.store/stores`}
                      className="inline-flex items-center gap-2 text-xs font-bold text-amber-600 hover:text-amber-500 underline"
                      href="/api/auth/handover?target=https://salesmanpro.store"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold transition-colors"
                    >
                      View SalesmanPro Subscription Plans
                      Continue on SalesmanPro Web
                      <ArrowTopRightOnSquareIcon className="w-3.5 h-3.5" />
                    </a>
                    <a
                      href="https://salesmanpro.store/signin"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white text-xs font-semibold hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                    >
                      Sign In
                    </a>
                    <a
                      href="https://salesmanpro.store/download-mobile/app-release.apk"
                      download="SalesmanPro.apk"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/10 transition-colors"
                    >
                      Get App (.apk)
                    </a>
                  </div>
                </div>
            )}
              </div>

          {/* Footer Actions */}
            {!stkPending && !paymentSuccess && (
              <div className="px-6 py-4 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="text-xs text-zinc-500">
                  {paymentMethod === "MPESA" ? "Secured via Safaricom Daraja M-Pesa" : "Secured by 256-bit SSL & Paystack"}
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 font-semibold text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    onClick={handleInitiatePurchase}
                    disabled={isProcessing || !selectedPackageId}
                    className={`w-full sm:w-auto px-6 py-2.5 rounded-xl font-black text-xs shadow-md transition-all flex items-center justify-center gap-2 ${paymentMethod === "MPESA"
                        ? "bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-500/20"
                        : "bg-amber-500 hover:bg-amber-600 text-zinc-950 shadow-amber-500/20"
                      } disabled:opacity-50`}
                  >
                    {isProcessing ? (
                      <>
                        <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        <span>{paymentMethod === "MPESA" ? "Sending STK Prompt..." : "Connecting Gateway..."}</span>
                      </>
                    ) : (
                      <>
                        <span>
                          {paymentMethod === "MPESA"
                            ? `Pay KES ${effectivePrice.toLocaleString()} with M-Pesa`
                            : `Pay ${selectedPkg?.currency || "KES"} ${effectivePrice.toLocaleString()} with Card`}
                        </span>
                        <ArrowRightIcon className="w-4 h-4 stroke-[3]" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
