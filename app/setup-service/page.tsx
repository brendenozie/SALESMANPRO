"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  BoltIcon,
  CheckCircleIcon,
  ClockIcon,
  DocumentArrowUpIcon,
  ShieldCheckIcon,
  ArrowLeftIcon,
  CreditCardIcon,
  SparklesIcon,
  BuildingStorefrontIcon,
  UserIcon,
  EnvelopeIcon,
  PhoneIcon,
  ClipboardDocumentCheckIcon,
  CheckIcon,
  RocketLaunchIcon,
} from "@heroicons/react/24/outline";
import { LAUNCH_PACKAGES } from "@/lib/subscriptions/subscription-plans";

export default function SetupServicePage() {
  const [selectedPkg, setSelectedPkg] = useState<string>(
    LAUNCH_PACKAGES.find((p) => p.isPopular)?.id ||
    LAUNCH_PACKAGES[0]?.id ||
    "pkg_assisted_launch"
  );
  const [businessName, setBusinessName] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [catalogUrl, setCatalogUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"MPESA" | "PAYSTACK">("MPESA");
  const [mpesaPhone, setMpesaPhone] = useState("");
  const [stkCheckoutId, setStkCheckoutId] = useState<string | null>(null);
  const [stkStatusMessage, setStkStatusMessage] = useState<string | null>(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedTicket, setCopiedTicket] = useState(false);
  const [ticketResult, setTicketResult] = useState<{
    ticketNumber: string;
    slaDeadline: string;
    packageName: string;
  } | null>(null);

  const activePkg =
    LAUNCH_PACKAGES.find((p) => p.id === selectedPkg) || LAUNCH_PACKAGES[0];

  const handleCopyTicket = () => {
    if (!ticketResult?.ticketNumber) return;
    navigator.clipboard.writeText(ticketResult.ticketNumber);
    setCopiedTicket(true);
    setTimeout(() => setCopiedTicket(false), 2000);
  };

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopPolling();
  }, [stopPolling]);

  const verifyAndCreateTicket = useCallback(
    async (
      method: "MPESA" | "PAYSTACK",
      reference: string,
      overrides?: {
        packageId?: string;
        businessName?: string;
        name?: string;
        email?: string;
        phone?: string;
        catalogUrl?: string;
        notes?: string;
      }
    ): Promise<"PAID" | "PENDING" | "FAILED"> => {
      const pkgId = overrides?.packageId || selectedPkg;
      const pkgObj = LAUNCH_PACKAGES.find((p) => p.id === pkgId) || activePkg;
      const res = await fetch("/api/public/concierge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "assisted_setup",
          packageId: pkgId,
          businessName: overrides?.businessName ?? businessName,
          name: overrides?.name ?? name,
          email: overrides?.email ?? email,
          phone: overrides?.phone ?? phone,
          catalogUrl: overrides?.catalogUrl ?? catalogUrl,
          notes: overrides?.notes ?? notes,
          paymentMethod: method,
          paymentReference: reference,
        }),
      });
      const data = await res.json();

      if (res.status === 202 || data.pending) {
        return "PENDING";
      }
      if (!res.ok || !data.success) {
        setError(data.error || "Payment verification failed.");
        return "FAILED";
      }

      sessionStorage.removeItem("setup_service_pending");
      setStkCheckoutId(null);
      setStkStatusMessage(null);
      setTicketResult({
        ticketNumber: data.ticketNumber,
        slaDeadline: data.slaDeadline,
        packageName: data.package?.displayName || pkgObj.displayName,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return "PAID";
    },
    [selectedPkg, activePkg, businessName, name, email, phone, catalogUrl, notes]
  );

  // Handle Paystack redirect callback (?reference=...)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("reference") || params.get("trxref");
    if (!ref) return;

    let saved: Record<string, any> = {};
    try {
      const raw = sessionStorage.getItem("setup_service_pending");
      if (raw) saved = JSON.parse(raw);
    } catch { }

    if (saved.packageId) setSelectedPkg(saved.packageId);
    if (saved.businessName) setBusinessName(saved.businessName);
    if (saved.name) setName(saved.name);
    if (saved.email) setEmail(saved.email);
    if (saved.phone) setPhone(saved.phone);
    if (saved.catalogUrl) setCatalogUrl(saved.catalogUrl);
    if (saved.notes) setNotes(saved.notes);
    setPaymentMethod("PAYSTACK");

    setVerifyingPayment(true);
    verifyAndCreateTicket("PAYSTACK", ref, saved)
      .catch(() => setError("Could not verify Paystack payment. Please try again."))
      .finally(() => {
        setVerifyingPayment(false);
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, "", cleanUrl);
      });
  }, [verifyAndCreateTicket]);

  const startMpesaPolling = (checkoutId: string) => {
    stopPolling();
    let attempts = 0;
    const maxAttempts = 25;
    pollTimerRef.current = setInterval(async () => {
      attempts += 1;
      try {
        const status = await verifyAndCreateTicket("MPESA", checkoutId);
        if (status === "PAID" || status === "FAILED" || attempts >= maxAttempts) {
          stopPolling();
          if (attempts >= maxAttempts && status === "PENDING") {
            setStkStatusMessage(
              "Still waiting for M-PESA confirmation. Once you enter your PIN, click 'Verify Payment Now'."
            );
          }
        }
      } catch {
        // Keep polling on transient network blip
      }
    }, 3000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
        const res = await fetch("/api/public/concierge/pay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            packageId: selectedPkg,
            businessName,
            name,
            email,
            phone,
            mpesaPhone: mpesaPhone || phone,
            catalogUrl,
            notes,
            paymentMethod,
          }),
        });
        const data = await res.json();
        if(!res.ok || !data.success) {
      setError(data.error || "Could not initiate payment.");
      return;
    }

    if (data.provider === "PAYSTACK" && data.authorizationUrl) {
      sessionStorage.setItem(
        "setup_service_pending",
        JSON.stringify({
          packageId: selectedPkg,
          businessName,
          name,
          email,
          phone,
          catalogUrl,
          notes,
        })
      );
      window.location.href = data.authorizationUrl;
      return;
    }

    if (data.provider === "MPESA" && data.checkoutRequestId) {
      setStkCheckoutId(data.checkoutRequestId);
      setStkStatusMessage(
        data.message || "M-PESA STK Push sent. Enter your M-PESA PIN on your phone."
      );
      startMpesaPolling(data.checkoutRequestId);
    }
  } catch {
    setError("Network error while initiating payment. Please try again.");
  } finally {
    setSubmitting(false);
  }
};

return (
  <div className="relative min-h-screen bg-slate-50 dark:bg-[#07090E] text-slate-900 dark:text-white overflow-hidden transition-colors duration-300">
    {/* Background Lighting & Tech Grid (Matches HeroSection) */}
    <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800c_1px,transparent_1px),linear-gradient(to_bottom,#8080800c_1px,transparent_1px)] bg-[size:28px_28px] pointer-events-none" />
    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] sm:w-[950px] h-[420px] bg-gradient-to-tr from-orange-500/20 via-amber-500/10 to-transparent dark:from-orange-500/15 dark:via-amber-500/5 blur-[140px] pointer-events-none rounded-full" />

    <div className="relative z-10 max-w-6xl mx-auto pt-10 sm:pt-14 pb-20 px-4 sm:px-6 lg:px-8">
      {/* Top Navigation Bar */}
      <div className="flex items-center justify-between gap-4 mb-10">
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-orange-600 dark:hover:text-orange-400 hover:border-orange-500/30 backdrop-blur-md transition-all shadow-sm"
        >
          <ArrowLeftIcon className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>Back to Home</span>
        </Link>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Onboarding Team Online</span>
        </div>
      </div>

      {/* Hero Header */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="max-w-3xl mb-10 sm:mb-12"
      >
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-orange-500/20 bg-orange-500/10 text-orange-600 dark:text-orange-400 text-xs font-bold uppercase tracking-widest backdrop-blur-md mb-4">
          <BoltIcon className="w-3.5 h-3.5" />
          <span>2-Hour Express Workspace Launch</span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.12]">
          Let our onboarding team{" "}
          <span className="relative inline-block">
            <span className="relative z-10 bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600 bg-clip-text text-transparent">
              build it for you.
            </span>
            <span className="absolute bottom-1 left-0 w-full h-3 bg-orange-500/20 dark:bg-orange-500/25 -rotate-1 rounded-sm pointer-events-none" />
          </span>
        </h1>

        <p className="mt-4 text-slate-600 dark:text-slate-400 text-base sm:text-lg leading-relaxed">
          Share your spreadsheet, PDF price list, or existing records. Pick a setup package below and we’ll import your catalogue, configure M-PESA checkout, and hand over a ready-to-run workspace within{" "}
          <span className="font-semibold text-slate-900 dark:text-slate-200">
            2 hours
          </span>
          .
        </p>

        {/* Compact 3-Step Process Strip */}
        {!ticketResult && (
          <div className="mt-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                step: "01",
                title: "Select Package",
                desc: "Choose the launch tier that fits your catalogue size",
              },
              {
                step: "02",
                title: "Share Records",
                desc: "Paste items or drop a Google Sheet / Drive link",
              },
              {
                step: "03",
                title: "Live in 2 Hours",
                desc: "Verified checkout & ready-to-sell storefront",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="p-3.5 rounded-2xl bg-white/70 dark:bg-[#0E131F]/80 border border-slate-200/80 dark:border-slate-800/80 backdrop-blur-md flex items-start gap-3"
              >
                <span className="px-2 py-0.5 rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400 font-mono text-[11px] font-black">
                  {item.step}
                </span>
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {item.desc}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </motion.div>

      <AnimatePresence mode="wait">
        {ticketResult ? (
          /* ─── Confirmation State ─── */
          <motion.div
            key="confirmation"
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="relative max-w-2xl mx-auto rounded-3xl bg-white/95 dark:bg-[#0A0E17]/95 border border-emerald-500/30 p-8 sm:p-12 shadow-2xl backdrop-blur-2xl text-center space-y-6 overflow-hidden"
          >
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500" />

            <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/10">
              <CheckCircleIcon className="w-9 h-9 stroke-[2]" />
            </div>

            <div className="space-y-2">
              <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-extrabold uppercase tracking-wider">
                Urgent Priority Dispatched
              </span>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                2-Hour Assisted Setup Confirmed!
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
                Your request for{" "}
                <strong className="text-slate-900 dark:text-white">
                  {ticketResult.packageName}
                </strong>{" "}
                is now live in our onboarding queue.
              </p>
            </div>

            {/* Copyable Ticket Box */}
            <div className="inline-flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-left">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Ticket Reference
                </div>
                <div className="font-mono text-sm sm:text-base font-black text-slate-900 dark:text-white">
                  {ticketResult.ticketNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyTicket}
                className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-orange-500 transition cursor-pointer"
                title="Copy Ticket Reference"
              >
                {copiedTicket ? (
                  <CheckIcon className="w-4 h-4 text-emerald-500" />
                ) : (
                  <ClipboardDocumentCheckIcon className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* SLA Deadline Pill */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto flex items-center justify-center gap-2.5">
              <ClockIcon className="w-4 h-4 text-orange-500 flex-shrink-0" />
              <span>
                Target completion before{" "}
                <strong className="text-slate-900 dark:text-white">
                  {new Date(ticketResult.slaDeadline).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </strong>{" "}
                · Updates sent via WhatsApp &amp; Email.
              </span>
            </div>

            <div className="pt-2">
              <Link
                href="/"
                className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold shadow-lg shadow-orange-600/25 transition-all"
              >
                <span>Return to SalesmanPro</span>
              </Link>
            </div>
          </motion.div>
        ) : (
          /* ─── Two-Column Main Form ─── */
          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            {/* ─── Left Column: Step 1 Package Selection ─── */}
            <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-8">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center text-[11px] font-black">
                    1
                  </span>
                  Choose Setup Package
                </h2>
                <span className="text-[11px] font-semibold text-slate-400">
                  One-time fee
                </span>
              </div>

              <div className="space-y-3.5">
                {LAUNCH_PACKAGES.map((pkg) => {
                  const isSelected = selectedPkg === pkg.id;
                  return (
                    <div key={pkg.id} className="relative group">
                      {isSelected && (
                        <div className="absolute -inset-0.5 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 opacity-30 blur-md pointer-events-none" />
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedPkg(pkg.id)}
                        className={`relative w-full text-left p-5 rounded-2xl border transition-all duration-200 cursor-pointer ${isSelected
                          ? "border-orange-500 bg-white dark:bg-[#0E131F] shadow-xl"
                          : "border-slate-200/90 dark:border-slate-800 bg-white/80 dark:bg-[#0A0E17]/80 hover:border-slate-300 dark:hover:border-slate-700 backdrop-blur-xl"
                          }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            {/* Custom Radio Indicator */}
                            <div
                              className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors ${isSelected
                                ? "border-orange-500 bg-orange-500"
                                : "border-slate-300 dark:border-slate-700"
                                }`}
                            >
                              {isSelected && (
                                <div className="w-2 h-2 rounded-full bg-white" />
                              )}
                            </div>

                            <div>
                              <div className="font-bold text-base text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                                <span>{pkg.displayName}</span>
                                {pkg.isPopular && (
                                  <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-full bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm">
                                    Most Popular
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {pkg.tagline}
                              </div>
                            </div>
                          </div>

                          <div className="text-right flex-shrink-0">
                            <div className="font-black text-lg text-orange-600 dark:text-orange-400 tracking-tight">
                              {pkg.currency} {pkg.price.toLocaleString()}
                            </div>
                            <div className="text-[10px] font-medium text-slate-400">
                              one-time
                            </div>
                          </div>
                        </div>

                        <ul className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800/80 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                          {pkg.deliverables.map((f) => (
                            <li key={f} className="flex items-start gap-2">
                              <CheckCircleIcon className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                              <span>{f}</span>
                            </li>
                          ))}
                        </ul>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* SLA Guarantee Callout */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-orange-500/10 via-amber-500/5 to-transparent border border-orange-500/20 flex items-start gap-3 text-xs">
                <div className="p-2 rounded-xl bg-orange-500/15 text-orange-600 dark:text-orange-400 flex-shrink-0">
                  <ClockIcon className="w-4 h-4 stroke-[2.2]" />
                </div>
                <div className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  <strong className="text-slate-900 dark:text-white block mb-0.5">
                    2-Hour Turnaround Guarantee
                  </strong>
                  Once submitted, your ticket routes straight to our senior onboarding engineers for immediate setup.
                </div>
              </div>
            </div>

            {/* ─── Right Column: Steps 2 & 3 Form Card ─── */}
            <div className="lg:col-span-7 relative">
              <div className="relative rounded-3xl bg-white/95 dark:bg-[#0A0E17]/90 border border-slate-200/80 dark:border-slate-800/80 p-6 sm:p-8 shadow-2xl backdrop-blur-2xl space-y-7 overflow-hidden ring-1 ring-white/20 dark:ring-white/5">
                {/* Top Specular Highlight Sheen */}
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/50 dark:via-white/20 to-transparent pointer-events-none" />

                {/* Step 2 Header */}
                <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800/80">
                  <h2 className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center text-[11px] font-black">
                      2
                    </span>
                    Business Details &amp; Catalogue
                  </h2>
                  <SparklesIcon className="w-4 h-4 text-orange-500" />
                </div>

                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400"
                  >
                    {error}
                  </motion.div>
                )}

                {/* Business & Contact Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Business / Store Name *
                    </label>
                    <div className="relative">
                      <BuildingStorefrontIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="e.g. Nairobi Fresh Mart"
                        className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Your Full Name *
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Jane Wanjiku"
                        className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Work Email *
                    </label>
                    <div className="relative">
                      <EnvelopeIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@business.co.ke"
                        className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      WhatsApp / Phone *
                    </label>
                    <div className="relative">
                      <PhoneIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+254 7XX XXX XXX"
                        className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition"
                      />
                    </div>
                  </div>
                </div>

                {/* Catalogue URL */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                    <DocumentArrowUpIcon className="w-4 h-4 text-orange-500" />
                    <span>
                      Records / Product List Link (Google Sheet, Drive, Excel, or PDF)
                    </span>
                  </label>
                  <input
                    type="url"
                    value={catalogUrl}
                    onChange={(e) => setCatalogUrl(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/..."
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition"
                  />
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Notes or Paste Items Directly{" "}
                    <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Share preferred brand colors, M-PESA Paybill/Till number, or paste your product names & prices here..."
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition resize-none"
                  />
                </div>

                {/* Step 3: Payment Section */}
                <div className="pt-6 border-t border-slate-100 dark:border-slate-800/80 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center text-[11px] font-black">
                        3
                      </span>
                      Setup Fee Payment
                    </h2>
                    <div className="px-3 py-1 rounded-full bg-orange-500/10 border border-orange-500/20 text-xs font-black text-orange-600 dark:text-orange-400">
                      Total: {activePkg.currency} {activePkg.price.toLocaleString()}
                    </div>
                  </div>

                  {/* Method Toggle */}
                  <div className="grid grid-cols-2 gap-3 p-1.5 rounded-2xl bg-slate-100 dark:bg-[#121824] border border-slate-200/70 dark:border-slate-800">
                    {(
                      [
                        { id: "MPESA", label: "M-PESA Express (STK)" },
                        { id: "PAYSTACK", label: "Card / Paystack" },
                      ] as const
                    ).map((method) => {
                      const active = paymentMethod === method.id;
                      return (
                        <button
                          key={method.id}
                          type="button"
                          onClick={() => {
                            setPaymentMethod(method.id);
                            setError(null);
                          }}
                          className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${active
                            ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                            : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
                            }`}
                        >
                          <CreditCardIcon
                            className={`w-4 h-4 ${active ? "text-orange-500" : "text-slate-400"
                              }`}
                          />
                          <span>{method.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {paymentMethod === "MPESA" ? (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                          M-PESA Phone Number (for STK Push) *
                        </label>
                        <input
                          type="tel"
                          required
                          value={mpesaPhone || phone}
                          onChange={(e) => setMpesaPhone(e.target.value)}
                          placeholder="e.g. 0712 345 678 or 254712345678"
                          className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-base sm:text-sm font-mono font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 transition"
                        />
                      </div>

                      {stkCheckoutId && (
                        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-3">
                          <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                            <span>{stkStatusMessage}</span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={verifyingPayment}
                              onClick={async () => {
                                setVerifyingPayment(true);
                                setError(null);
                                try {
                                  await verifyAndCreateTicket("MPESA", stkCheckoutId);
                                } finally {
                                  setVerifyingPayment(false);
                                }
                              }}
                              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
                            >
                              {verifyingPayment ? "Verifying..." : "I've Paid — Verify Now"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                stopPolling();
                                setStkCheckoutId(null);
                                setStkStatusMessage(null);
                              }}
                              className="px-3.5 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#121824] border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                      {verifyingPayment
                        ? "Verifying your Paystack payment and creating your 2-hour setup ticket..."
                        : "You will be securely redirected to Paystack Checkout to complete payment via Card, Bank Transfer, or Mobile Money."}
                    </div>
                  )}
                </div>

                {/* Submit CTA */}
                <div className="space-y-3 pt-1">
                  <button
                    type="submit"
                    disabled={submitting || verifyingPayment || Boolean(stkCheckoutId)}
                    className="w-full py-4 px-6 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white font-bold text-sm tracking-wide shadow-lg shadow-orange-600/25 hover:shadow-orange-600/40 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 disabled:opacity-60 disabled:pointer-events-none flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RocketLaunchIcon className="w-4 h-4 stroke-[2.2]" />
                    <span>
                      {verifyingPayment
                        ? "Verifying Payment..."
                        : submitting
                          ? "Initiating Payment..."
                          : stkCheckoutId
                            ? "Waiting for M-PESA PIN..."
                            : `Pay & Confirm 2-Hour Setup (${activePkg.currency} ${activePkg.price.toLocaleString()})`}
                    </span>
                  </button>

                  <div className="flex items-center justify-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <ShieldCheckIcon className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                    <span>
                      Routed directly to SalesmanPro Onboarding Support with a 2-hour SLA
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </form>
        )}
      </AnimatePresence>
    </div>
  </div>
);
}