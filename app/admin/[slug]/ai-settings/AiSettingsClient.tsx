"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Toaster, toast } from "react-hot-toast";
import {
  SparklesIcon,
  BoltIcon,
  CreditCardIcon,
  PhoneIcon,
  BanknotesIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  ClockIcon,
  DocumentTextIcon,
  ChatBubbleLeftRightIcon,
  CpuChipIcon,
  UserGroupIcon,
  ArrowTopRightOnSquareIcon,
  ShieldCheckIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/outline";

interface Package {
  id: string;
  name: string;
  credits: number;
  priceKes?: number;
  price?: number;
  currency?: string;
  badge?: string;
  isPopular?: boolean;
  popular?: boolean;
  features?: string[];
}

interface Transaction {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number;
  status: string;
  description?: string;
  createdAt: string;
}

interface Props {
  companyId: string;
  storeSlug: string;
  storeName: string;
  initialCreditBalance: number;
  userEmail: string;
}

const FALLBACK_PACKAGES: Package[] = [
  {
    id: "pkg_starter",
    name: "Starter Pack",
    credits: 10000,
    priceKes: 500,
    features: ["~1,000 WhatsApp Replies", "~200 Invoices Audited", "~500 Outreach Copy Drafts"],
  },
  {
    id: "pkg_growth",
    name: "Growth Bundle",
    credits: 50000,
    priceKes: 2000,
    popular: true,
    isPopular: true,
    badge: "Most Popular",
    features: ["~5,000 WhatsApp Replies", "~1,000 Invoices Audited", "~2,500 Outreach Copy Drafts", "Priority Mascot Processing"],
  },
  {
    id: "pkg_scale",
    name: "Scale Enterprise",
    credits: 200000,
    priceKes: 7000,
    badge: "High Volume",
    features: ["~20,000 WhatsApp Replies", "~4,000 Invoices Audited", "~10,000 Outreach Copy Drafts", "High Concurrency Execution"],
  },
];

export default function AiSettingsClient({
  companyId,
  storeSlug,
  storeName,
  initialCreditBalance,
  userEmail,
}: Props) {
  const [balance, setBalance] = useState<number>(initialCreditBalance);
  const [packages, setPackages] = useState<Package[]>(FALLBACK_PACKAGES);
  const [selectedPackage, setSelectedPackage] = useState<Package>(FALLBACK_PACKAGES[1]);
  const [paymentMethod, setPaymentMethod] = useState<"MPESA" | "PAYSTACK">("MPESA");
  const [paymentPhone, setPaymentPhone] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loadingLedger, setLoadingLedger] = useState(true);

  // Fetch live balance and Super Admin packages
  const fetchCreditsInfo = async () => {
    try {
      const res = await fetch(`/api/ai/credits?companyId=${companyId}`);
      if (res.ok) {
        const data = await res.json();
        if (typeof data.balance === "number") {
          setBalance(data.balance);
        }
        if (Array.isArray(data.packages) && data.packages.length > 0) {
          const mapped: Package[] = data.packages.map((p: any) => ({
            id: p.id,
            name: p.name,
            credits: p.credits,
            priceKes: p.priceKes || (p.price && p.currency === "KES" ? p.price : (p.price || 0) * 130),
            isPopular: p.isPopular || p.popular,
            popular: p.isPopular || p.popular,
            badge: p.badge,
            features: p.features || [],
          }));
          setPackages(mapped);
          setSelectedPackage(mapped.find((p) => p.isPopular) || mapped[0]);
        }
      }
    } catch (err) {
      console.error("Failed to load credits info:", err);
    }
  };

  // Fetch transaction history
  const fetchTransactions = async () => {
    setLoadingLedger(true);
    try {
      const res = await fetch(`/api/ai/credits/transactions?companyId=${companyId}&limit=10`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.transactions)) {
          setTransactions(data.transactions);
        }
      }
    } catch (err) {
      console.error("Failed to load credit transactions:", err);
    } finally {
      setLoadingLedger(false);
    }
  };

  useEffect(() => {
    fetchCreditsInfo();
    fetchTransactions();
  }, [companyId]);

  // Handle top-up execution
  const handleTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (paymentMethod === "MPESA" && !paymentPhone.trim()) {
      toast.error("Please enter a Safaricom M-Pesa phone number");
      return;
    }

    setIsProcessing(true);
    try {
      const res = await fetch("/api/ai/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          packageId: selectedPackage.id,
          phone: paymentPhone.trim(),
          paymentMethod,
          customCredits: selectedPackage.credits,
          currency: "KES",
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || data.message || "Failed to initiate top-up. Try again.");
        return;
      }

      // If Paystack, redirect to authorization URL
      if (paymentMethod === "PAYSTACK" && data.authorizationUrl) {
        toast.success("Redirecting to Paystack secure checkout...");
        window.location.href = data.authorizationUrl;
        return;
      }

      // If M-Pesa, inform user of STK push
      toast.success(
        data.message || `M-Pesa STK Push sent to ${paymentPhone}. Enter your PIN on your phone to complete!`
      );
      fetchCreditsInfo();
      fetchTransactions();
    } catch (err: any) {
      toast.error(err.message || "Payment initiation failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  const getPackagePrice = (pkg: Package) => {
    return pkg.priceKes || 0;
  };

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-[#07090e] text-slate-900 dark:text-slate-100 p-4 md:p-8 font-sans">
      <Toaster position="top-right" />

      <div className="max-w-6xl mx-auto space-y-8">
        {/* Navigation & Breadcrumb */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Link
                href={`/admin/${storeSlug}`}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                {storeName} Admin
              </Link>
              <span className="text-slate-400 text-xs">/</span>
              <span className="text-xs font-semibold text-slate-500">AI Wallet & Settings</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
              <SparklesIcon className="w-7 h-7 text-indigo-500" />
              AI Credits & Infrastructure
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Manage your store&apos;s shared AI token balance powering WhatsApp Concierge, OCR Document Intelligence, Mascot Agents, and Outreach Campaigns.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => {
                fetchCreditsInfo();
                fetchTransactions();
              }}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition text-slate-600 dark:text-slate-300"
              title="Refresh Balance"
            >
              <ArrowPathIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* AI Credit Balance & Capacity Banner */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Balance Card */}
          <div className="lg:col-span-1 rounded-3xl bg-gradient-to-br from-indigo-900 via-indigo-950 to-slate-950 border border-indigo-500/30 p-6 shadow-xl text-white relative overflow-hidden flex flex-col justify-between">
            <div className="absolute -top-12 -right-12 w-40 h-40 bg-indigo-500/20 rounded-full blur-2xl pointer-events-none" />

            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-[10px] font-black uppercase tracking-widest bg-indigo-500/30 text-indigo-200 px-2.5 py-0.5 rounded-md border border-indigo-400/20">
                  Shared AI Wallet
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                    balance > 500
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                      : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${balance > 500 ? "bg-emerald-400" : "bg-amber-400"}`}
                  />
                  {balance > 500 ? "Active & Healthy" : "Low Balance"}
                </span>
              </div>

              <div className="mt-4">
                <span className="text-xs text-indigo-200/80 font-semibold block">Available AI Balance</span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-4xl sm:text-5xl font-black tracking-tight text-white">
                    {balance.toLocaleString()}
                  </span>
                  <span className="text-sm font-bold text-indigo-300">Credits</span>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-indigo-500/20 mt-6">
              <p className="text-xs text-indigo-100/70 leading-relaxed">
                Tokens automatically deduct on generation or OCR extraction. Top-ups reflect immediately upon payment confirmation.
              </p>
            </div>
          </div>

          {/* Real-time Workload Capacity Grid */}
          <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 mb-2">
                <ChatBubbleLeftRightIcon className="w-5 h-5" />
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  WhatsApp
                </span>
              </div>
              <div>
                <span className="text-xl font-black text-slate-900 dark:text-white">
                  ~{Math.floor(balance / 10).toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">Automated Replies (10 cr/msg)</span>
              </div>
              <Link
                href={`/admin/${storeSlug}/whatsapp`}
                className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 mt-3 inline-flex items-center gap-1 hover:underline"
              >
                Open Concierge →
              </Link>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 mb-2">
                <DocumentTextIcon className="w-5 h-5" />
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Documents
                </span>
              </div>
              <div>
                <span className="text-xl font-black text-slate-900 dark:text-white">
                  ~{Math.floor(balance / 50).toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">Invoices & Receipts (50 cr/doc)</span>
              </div>
              <Link
                href={`/admin/${storeSlug}/documents-ai`}
                className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 mt-3 inline-flex items-center gap-1 hover:underline"
              >
                Scan Documents →
              </Link>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
              <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400 mb-2">
                <UserGroupIcon className="w-5 h-5" />
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Outreach
                </span>
              </div>
              <div>
                <span className="text-xl font-black text-slate-900 dark:text-white">
                  ~{Math.floor(balance / 15).toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">Campaigns Drafted (15 cr/copy)</span>
              </div>
              <Link
                href={`/admin/${storeSlug}/salesleads`}
                className="text-[11px] font-bold text-purple-600 dark:text-purple-400 mt-3 inline-flex items-center gap-1 hover:underline"
              >
                Outreach Centre →
              </Link>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
              <div className="flex items-center gap-2 text-cyan-600 dark:text-cyan-400 mb-2">
                <CpuChipIcon className="w-5 h-5" />
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Mascot Tasks
                </span>
              </div>
              <div>
                <span className="text-xl font-black text-slate-900 dark:text-white">
                  ~{Math.floor(balance / 20).toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-500 block mt-0.5">Autonomous Tasks (20 cr/action)</span>
              </div>
              <Link
                href={`/admin/${storeSlug}/mascot`}
                className="text-[11px] font-bold text-cyan-600 dark:text-cyan-400 mt-3 inline-flex items-center gap-1 hover:underline"
              >
                Mascot Ops →
              </Link>
            </div>
          </div>
        </div>

        {/* Top-Up Section */}
        <section className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 shadow-sm">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="p-2 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl">
                <BanknotesIcon className="w-5 h-5" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Refill AI Credit Wallet</h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Select an AI package configured for your store. Pay instantly using Safaricom M-Pesa STK Push or Paystack (Debit/Credit Cards, Bank Transfer, Apple Pay).
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mt-6">
            {/* Package Picker */}
            <div className="lg:col-span-2 space-y-3">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
                1. Choose Credit Bundle
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {packages.map((pkg) => {
                  const isSelected = selectedPackage.id === pkg.id;
                  const price = getPackagePrice(pkg);
                  return (
                    <div
                      key={pkg.id}
                      onClick={() => setSelectedPackage(pkg)}
                      className={`relative p-4 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between ${
                        isSelected
                          ? "border-indigo-600 dark:border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/40 ring-2 ring-indigo-600/30 shadow-md"
                          : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30"
                      }`}
                    >
                      {pkg.badge && (
                        <span className="absolute -top-2.5 right-3 text-[9px] font-black uppercase tracking-wider bg-indigo-600 text-white px-2 py-0.5 rounded-full shadow-sm">
                          {pkg.badge}
                        </span>
                      )}

                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">{pkg.name}</span>
                          <CheckCircleIcon
                            className={`w-5 h-5 ${isSelected ? "text-indigo-600 dark:text-indigo-400" : "text-slate-300 dark:text-slate-700"}`}
                          />
                        </div>
                        <div className="text-2xl font-black text-indigo-700 dark:text-indigo-300">
                          {pkg.credits.toLocaleString()}
                          <span className="text-xs font-semibold text-slate-500 block">AI Credits</span>
                        </div>
                      </div>

                      <div className="pt-4 mt-3 border-t border-slate-200 dark:border-slate-800">
                        <span className="text-base font-black text-slate-900 dark:text-white">
                          KES {price.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Package features */}
              {selectedPackage.features && selectedPackage.features.length > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800/80 mt-3">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    What&apos;s included in {selectedPackage.name}:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {selectedPackage.features.map((feat, idx) => (
                      <div key={idx} className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                        <span className="text-emerald-500 font-bold">✓</span>
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Payment Initiation Box */}
            <div className="lg:col-span-1 rounded-2xl p-5 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block mb-3">
                  2. Select Payment Gateway
                </label>

                {/* Gateway Switcher */}
                <div className="grid grid-cols-2 gap-2 p-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700/60 mb-4">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("MPESA")}
                    className={`py-2 px-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                      paymentMethod === "MPESA"
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <PhoneIcon className="w-4 h-4" />
                    M-Pesa
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("PAYSTACK")}
                    className={`py-2 px-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                      paymentMethod === "PAYSTACK"
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <CreditCardIcon className="w-4 h-4" />
                    Paystack
                  </button>
                </div>

                {paymentMethod === "MPESA" ? (
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Safaricom Phone Number
                      </label>
                      <input
                        type="text"
                        placeholder="2547XXXXXXXX or 07XXXXXXXX"
                        value={paymentPhone}
                        onChange={(e) => setPaymentPhone(e.target.value)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Instant STK Push will trigger on your phone. Enter your Safaricom PIN to complete the transaction.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900 dark:text-indigo-300">
                        <CreditCardIcon className="w-4 h-4 text-indigo-600" />
                        Paystack Hosted Checkout
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                        Pay with Debit/Credit Card (Visa, Mastercard), Apple Pay, or Bank Transfer. You will be redirected securely.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                        Cards
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                        Apple Pay
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                        Bank Transfer
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-5 mt-5 border-t border-slate-200 dark:border-slate-700/60">
                <button
                  type="button"
                  onClick={handleTopUp}
                  disabled={isProcessing}
                  className={`w-full py-3 px-4 rounded-xl text-xs font-black shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 text-white ${
                    paymentMethod === "MPESA"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : "bg-indigo-600 hover:bg-indigo-700"
                  }`}
                >
                  {isProcessing ? (
                    <>
                      <ArrowPathIcon className="w-4 h-4 animate-spin" />
                      {paymentMethod === "MPESA" ? "Sending Prompt..." : "Opening Paystack..."}
                    </>
                  ) : (
                    <>
                      {paymentMethod === "MPESA"
                        ? `Pay KES ${getPackagePrice(selectedPackage).toLocaleString()} via M-Pesa`
                        : `Pay KES ${getPackagePrice(selectedPackage).toLocaleString()} with Paystack →`}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Recent Ledger Transactions */}
        <section className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 shadow-sm">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Recent AI Credit Transactions</h3>
              <p className="text-xs text-slate-500">Immutable ledger of top-ups, usage deductions, and bonuses.</p>
            </div>
            <button
              onClick={fetchTransactions}
              className="text-xs text-indigo-600 dark:text-indigo-400 font-bold hover:underline"
            >
              Refresh Ledger
            </button>
          </div>

          {loadingLedger ? (
            <div className="p-8 text-center text-xs text-slate-500">
              <ArrowPathIcon className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-500" />
              Loading transactions...
            </div>
          ) : transactions.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
              No transactions recorded yet. Purchase your first credit package above!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase tracking-wider font-bold">
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3">Amount</th>
                    <th className="py-2.5 px-3">Balance After</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-3 text-slate-500">
                        {new Date(tx.createdAt).toLocaleDateString([], {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-900 dark:text-white">{tx.type}</td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-400 max-w-xs truncate">
                        {tx.description || "Credit update"}
                      </td>
                      <td className="py-3 px-3 font-extrabold">
                        <span className={tx.amount >= 0 ? "text-emerald-600" : "text-rose-500"}>
                          {tx.amount >= 0 ? `+${tx.amount.toLocaleString()}` : tx.amount.toLocaleString()}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-700 dark:text-slate-300">
                        {tx.balanceAfter !== undefined ? tx.balanceAfter.toLocaleString() : "—"}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            tx.status === "COMPLETED"
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                              : tx.status === "PENDING"
                              ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                              : "bg-rose-500/10 text-rose-500"
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
