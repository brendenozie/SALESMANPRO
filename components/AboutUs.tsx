"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CpuChipIcon,
  ChatBubbleLeftRightIcon,
  BuildingStorefrontIcon,
  ChartBarIcon,
  CheckCircleIcon,
  ArrowRightIcon,
  BoltIcon,
  QrCodeIcon,
  BanknotesIcon,
  PrinterIcon,
  ArrowTrendingUpIcon,
} from "@heroicons/react/24/outline";

interface ModuleMetric {
  label: string;
  value: string;
}

interface ProductTabItem {
  id: string;
  label: string;
  shortTag: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  title: string;
  description: string;
  metrics: ModuleMetric[];
}

const TABS: ProductTabItem[] = [
  {
    id: "ai-studio",
    label: "Storefront & Catalog AI",
    shortTag: "Catalog & Campaigns",
    icon: CpuChipIcon,
    title: "Generate campaigns and listings directly from live stock.",
    description:
      "Draft product copy, pricing tiers, and promotional links using real-time item availability—so you never promote out-of-stock SKUs or manually copy catalog details.",
    metrics: [
      { label: "Stock Awareness", value: "Live SKU & Tier Sync" },
      { label: "Campaign Output", value: "Copy, Pricing & Checkout Links" },
      { label: "Storefront Handoff", value: "Direct to Cart & Checkout" },
    ],
  },
  {
    id: "whatsapp",
    label: "WhatsApp Checkout",
    shortTag: "Chat to Order",
    icon: ChatBubbleLeftRightIcon,
    title: "Move customers from WhatsApp inquiry to paid checkout.",
    description:
      "Share item details and pricing in chat, confirm order quantities, trigger M-PESA STK Push prompts, and record payment status without manual back-and-forth.",
    metrics: [
      { label: "Order Capture", value: "Item, Qty & Delivery Slot" },
      { label: "Payment Flow", value: "M-PESA STK & Till Matching" },
      { label: "Order Status", value: "Instant Confirmation Receipt" },
    ],
  },
  {
    id: "pos-inventory",
    label: "Counter POS & Receipt",
    shortTag: "Register & Stock",
    icon: BuildingStorefrontIcon,
    title: "Ring up counter sales and print receipts in seconds.",
    description:
      "Scan items at the register, collect M-PESA or cash, decrement store stock immediately, and route a clean receipt to your thermal printer or customer.",
    metrics: [
      { label: "Counter Checkout", value: "Barcode, Cash & M-PESA" },
      { label: "Receipt Output", value: "80mm Thermal & Digital" },
      { label: "Inventory Ledger", value: "Automatic Stock Deduction" },
    ],
  },
  {
    id: "analytics",
    label: "Margins & Reconciliation",
    shortTag: "Net Profit Ledger",
    icon: ChartBarIcon,
    title: "See true net profit after stock cost, fees, and delivery.",
    description:
      "Track gross collections alongside item cost, M-PESA and gateway charges, and rider or courier costs so every sale reflects actual margin.",
    metrics: [
      { label: "Cost Accounting", value: "COGS & Promo Deductions" },
      { label: "Payment Fees", value: "Gateway & Settlement Audit" },
      { label: "Channel View", value: "POS Counter vs. Storefront" },
    ],
  },
];

function formatKes(amount: number): string {
  return `KES ${amount.toLocaleString("en-KE")}`;
}

export default function ProductTabs() {
  const [activeTab, setActiveTab] = useState("ai-studio");
  const [stkTriggered, setStkTriggered] = useState(false);

  const current = TABS.find((tab) => tab.id === activeTab) || TABS[0];
  const CurrentIcon = current.icon;

  const handleTabChange = (id: string) => {
    setActiveTab(id);
    setStkTriggered(false);
  };

  return (
    <section
      id="platform"
      className="py-24 lg:py-32 px-6 lg:px-12 bg-[#FAF9F6] dark:bg-[#090C12] text-slate-950 dark:text-slate-50 border-b border-slate-200/80 dark:border-slate-800/80 transition-colors duration-200"
    >
      <div className="max-w-7xl mx-auto">
        {/* Section Header */}
        <div className="max-w-2xl mb-12 space-y-3 text-left">
          <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#EA580C]">
            Platform Workflows
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-black tracking-[-0.03em] leading-[1.1] text-slate-950 dark:text-white">
            One operating system from{" "}
            <span className="underline decoration-[#EA580C] decoration-[3px] underline-offset-[5px]">
              checkout to ledger.
            </span>
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            Switch between storefront checkout, WhatsApp ordering, counter POS, and net margin tracking to see how each workflow connects.
          </p>
        </div>

        {/* Tab Bar */}
        <div
          role="tablist"
          aria-label="SalesmanPro product workflows"
          className="flex items-center gap-2 overflow-x-auto pb-3 no-scrollbar mb-8"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleTabChange(tab.id)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap border transition-colors cursor-pointer ${isActive
                    ? "bg-slate-950 text-white border-slate-950 dark:bg-white dark:text-slate-950 dark:border-white"
                    : "bg-white dark:bg-[#111622] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600"
                  }`}
              >
                <Icon
                  className={`w-4 h-4 ${isActive ? "text-[#EA580C]" : "text-slate-400 dark:text-slate-500"
                    }`}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Workflow Stage */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-white dark:bg-[#0D121C] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 sm:p-8 lg:p-10 shadow-xs"
          >
            {/* Left Narrative & Key Specs */}
            <div className="lg:col-span-5 flex flex-col justify-between space-y-6 text-left">
              <div className="space-y-3.5">
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#EA580C]">
                  <CurrentIcon className="w-4 h-4" />
                  <span>{current.shortTag}</span>
                </div>

                <h3 className="text-2xl sm:text-[1.75rem] font-black tracking-[-0.02em] text-slate-950 dark:text-white leading-[1.18]">
                  {current.title}
                </h3>

                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {current.description}
                </p>
              </div>

              <div className="space-y-2.5 pt-4 border-t border-slate-200/80 dark:border-slate-800">
                {current.metrics.map((metric) => (
                  <div
                    key={metric.label}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#131926] border border-slate-200/70 dark:border-slate-800 text-xs"
                  >
                    <span className="font-semibold text-slate-500 dark:text-slate-400">
                      {metric.label}
                    </span>
                    <span className="font-bold text-slate-950 dark:text-white flex items-center gap-1.5 text-right">
                      <CheckCircleIcon className="w-4 h-4 text-[#EA580C] flex-shrink-0" />
                      <span>{metric.value}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Interactive Product Use-Case Panel */}
            <div className="lg:col-span-7 bg-[#FAF9F6] dark:bg-[#090D16] border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col justify-between min-h-[380px]">
              {/* Panel Header */}
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800 mb-5">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                  <span className="ml-2 text-xs font-mono font-semibold text-slate-600 dark:text-slate-400">
                    salesmanpro / {activeTab}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>Active Workflow</span>
                </span>
              </div>

              {/* Tab-Specific Use Case */}
              <div className="flex-1 flex flex-col justify-center">
                {activeTab === "ai-studio" && (
                  <div className="space-y-4 text-xs">
                    <div className="p-4 rounded-xl bg-white dark:bg-[#111724] border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                        <span>STOREFRONT PROMO DRAFT</span>
                        <span className="font-bold text-slate-700 dark:text-slate-300">
                          24 units in stock
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-950 dark:text-white">
                        SoundX ANC Wireless Earphones — 10% Weekend Storefront Offer
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Pulls live price ({formatKes(3600)} vs {formatKes(4000)}) and attaches a direct checkout link for M-PESA STK or rider delivery.
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-white dark:bg-[#111724] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                          Generated Checkout Link
                        </div>
                        <div className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          store.salesmanpro.co.ke/p/soundx-anc?promo=WKND10
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-50 dark:bg-orange-950/50 border border-orange-200 dark:border-orange-900/60 text-[#EA580C] font-bold text-[11px] self-start sm:self-center">
                        <BoltIcon className="w-3.5 h-3.5" />
                        <span>Ready to Share</span>
                      </span>
                    </div>
                  </div>
                )}

                {activeTab === "whatsapp" && (
                  <div className="space-y-3.5 text-xs">
                    <div className="p-3.5 rounded-xl rounded-tl-xs bg-white dark:bg-[#111724] border border-slate-200 dark:border-slate-800 max-w-md">
                      <div className="text-[10px] font-mono font-bold text-slate-400 mb-1">
                        BUYER · +254 712 *** 490
                      </div>
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        Is the Kilimani 2BR viewing slot open tomorrow at 10 AM? Can I pay the KES 1,000 booking fee now?
                      </p>
                    </div>

                    <div className="p-4 rounded-xl rounded-tr-xs bg-slate-950 dark:bg-[#151C2C] text-white ml-auto max-w-lg space-y-3">
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                        <span>SALESMANPRO WHATSAPP FLOW</span>
                        <span className="text-emerald-400 font-bold">SLOT RESERVED</span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-200">
                        Viewing slot confirmed for tomorrow, 10:00 AM. Sending M-PESA STK Push for{" "}
                        <span className="font-mono font-bold text-white">{formatKes(1000)}</span> to{" "}
                        <span className="font-mono">254712***490</span>.
                      </p>
                      <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-300">
                          <BanknotesIcon className="w-4 h-4 text-[#EA580C]" />
                          <span>
                            {stkTriggered
                              ? "STK Prompt Sent · Awaiting PIN"
                              : "Ready to Trigger STK Push"}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setStkTriggered((prev) => !prev)}
                          className="px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          {stkTriggered ? "Reset" : "Send STK"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "pos-inventory" && (
                  <div className="space-y-3.5 text-xs">
                    <div className="p-4 rounded-xl bg-white dark:bg-[#111724] border border-slate-200 dark:border-slate-800 space-y-3">
                      <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-2 font-bold text-slate-950 dark:text-white">
                          <QrCodeIcon className="w-4 h-4 text-[#EA580C]" />
                          <span>Register #01 · Open Ticket</span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-500">
                          #POS-1094
                        </span>
                      </div>

                      <div className="flex items-center justify-between py-1">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            Nike Air Max 90 (Size 42)
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            SKU NK-42 · Qty 1 · 3 units left after sale
                          </div>
                        </div>
                        <div className="font-mono font-bold text-slate-950 dark:text-white tabular-nums">
                          {formatKes(8500)}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2.5 border-t border-dashed border-slate-200 dark:border-slate-800">
                        <span className="font-semibold text-slate-600 dark:text-slate-400">
                          Ticket Total
                        </span>
                        <span className="text-base font-mono font-black text-slate-950 dark:text-white tabular-nums">
                          {formatKes(8500)}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-[#EA580C] text-white font-bold flex items-center justify-center gap-2">
                        <BoltIcon className="w-4 h-4" />
                        <span>Charge via M-PESA Till</span>
                      </div>
                      <div className="p-3 rounded-xl bg-white dark:bg-[#111724] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-bold flex items-center justify-center gap-2">
                        <PrinterIcon className="w-4 h-4 text-[#EA580C]" />
                        <span>Print 80mm Receipt</span>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "analytics" && (
                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-3 gap-3">
                      <div className="p-3.5 rounded-xl bg-white dark:bg-[#111724] border border-slate-200 dark:border-slate-800">
                        <div className="text-[10px] font-mono uppercase text-slate-400">
                          Gross Sales
                        </div>
                        <div className="text-base sm:text-lg font-mono font-black text-slate-950 dark:text-white mt-1 tabular-nums">
                          KES 248.5K
                        </div>
                        <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5 flex items-center gap-1">
                          <ArrowTrendingUpIcon className="w-3 h-3" />
                          <span>+18.4%</span>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-white dark:bg-[#111724] border border-slate-200 dark:border-slate-800">
                        <div className="text-[10px] font-mono uppercase text-slate-400">
                          Net Profit
                        </div>
                        <div className="text-base sm:text-lg font-mono font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                          KES 104.2K
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          41.9% net margin
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-white dark:bg-[#111724] border border-slate-200 dark:border-slate-800">
                        <div className="text-[10px] font-mono uppercase text-slate-400">
                          Fees &amp; Rider
                        </div>
                        <div className="text-base sm:text-lg font-mono font-black text-slate-950 dark:text-white mt-1 tabular-nums">
                          KES 20.3K
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Auto-reconciled
                        </div>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-white dark:bg-[#111724] border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>Gross Collected (POS + Storefront)</span>
                        <span className="font-mono font-bold text-slate-950 dark:text-white tabular-nums">
                          {formatKes(248500)}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>Cost of Goods Sold (COGS)</span>
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                          - {formatKes(124000)}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>M-PESA &amp; Courier Costs</span>
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                          - {formatKes(20300)}
                        </span>
                      </div>
                      <div className="flex justify-between font-extrabold text-slate-950 dark:text-white pt-2 border-t border-slate-200 dark:border-slate-800">
                        <span>Net Profit Retained</span>
                        <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {formatKes(104200)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Panel Footer */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs mt-5">
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  Connected across web, POS &amp; mobile
                </span>
                <a
                  href="#interactive-demo"
                  className="font-bold text-[#EA580C] hover:text-[#C2410C] inline-flex items-center gap-1"
                >
                  <span>Explore Live Demo</span>
                  <ArrowRightIcon className="w-3.5 h-3.5 stroke-[2.5]" />
                </a>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}