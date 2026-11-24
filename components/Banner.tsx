"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useSession } from "next-auth/react";
import Link from "next/link";
import {
  CheckCircleIcon,
  ShoppingBagIcon,
  ArrowRightIcon,
  PlayIcon,
  BoltIcon,
  ShieldCheckIcon,
  AcademicCapIcon,
  HomeModernIcon,
  TicketIcon,
  TruckIcon,
  BuildingOffice2Icon,
  LifebuoyIcon,
  XMarkIcon,
  PrinterIcon,
  ComputerDesktopIcon,
  GlobeAltIcon,
  QrCodeIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";

interface WorkflowItem {
  sku: string;
  name: string;
  meta: string;
  qty: number;
  unitPrice: number;
}

interface SectorWorkflow {
  id: string;
  label: string;
  headlineSector: string;
  businessOption: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  channelLabel: string;
  terminalName: string;
  referenceCode: string;
  customerLabel: string;
  paymentChannel: string;
  settlementNote: string;
  items: WorkflowItem[];
  optionalAddon: WorkflowItem;
}

const SECTOR_WORKFLOWS: SectorWorkflow[] = [
  {
    id: "retail",
    label: "Retail POS",
    headlineSector: "retail counters",
    businessOption: "Retail / Online Store",
    icon: ShoppingBagIcon,
    channelLabel: "Counter #02 · Westlands",
    terminalName: "POS Register",
    referenceCode: "RCP-8921",
    customerLabel: "Walk-in · 0712 *** 678",
    paymentChannel: "M-PESA Till #884910",
    settlementNote: "Stock deducted & receipt queued for 80mm thermal printer",
    items: [
      { sku: "NK-42", name: "Nike Air Max 90 (Size 42)", meta: "Footwear · Shelf B4", qty: 1, unitPrice: 8500 },
      { sku: "SC-03", name: "Crew Athletic Socks (3-Pack)", meta: "Accessories · Bin 12", qty: 2, unitPrice: 950 },
    ],
    optionalAddon: { sku: "CL-01", name: "Sneaker Care Kit", meta: "Upsell · Counter", qty: 1, unitPrice: 1200 },
  },
  {
    id: "storefront",
    label: "Online Storefront",
    headlineSector: "online storefronts",
    businessOption: "Retail / Online Store",
    icon: GlobeAltIcon,
    channelLabel: "store.salesmanpro.co.ke",
    terminalName: "Web Checkout",
    referenceCode: "ORD-4418",
    customerLabel: "Mercy K. · Kilimani Dispatch",
    paymentChannel: "M-PESA Express STK",
    settlementNote: "Rider dispatch link sent via WhatsApp automatically",
    items: [
      { sku: "KB-87", name: "Keychron K2 Mechanical Keyboard", meta: "In Stock · Nairobi Hub", qty: 1, unitPrice: 14500 },
      { sku: "DL-01", name: "Same-Day Nairobi Rider", meta: "Zone A Delivery", qty: 1, unitPrice: 350 },
    ],
    optionalAddon: { sku: "WR-02", name: "2-Year Device Cover", meta: "Protection Plan", qty: 1, unitPrice: 1500 },
  },
  {
    id: "school",
    label: "School Fees",
    headlineSector: "schools & academies",
    businessOption: "School / Institution",
    icon: AcademicCapIcon,
    channelLabel: "Bursar Desk · Term 3",
    terminalName: "Fee Ledger",
    referenceCode: "FEE-2041",
    customerLabel: "James Mwangi · Adm #2041",
    paymentChannel: "Paybill 400200 · Acc 2041",
    settlementNote: "Student balance updated & parent SMS receipt dispatched",
    items: [
      { sku: "TM3-T", name: "Term 3 Tuition Balance", meta: "Grade 6 East", qty: 1, unitPrice: 14500 },
      { sku: "TM3-L", name: "Hot Lunch & Transport", meta: "Full Term", qty: 1, unitPrice: 4200 },
    ],
    optionalAddon: { sku: "EX-04", name: "Science Lab Levy", meta: "Annual Fee", qty: 1, unitPrice: 1800 },
  },
  {
    id: "realestate",
    label: "Real Estate",
    headlineSector: "property portfolios",
    businessOption: "Real Estate / Property Management",
    icon: HomeModernIcon,
    channelLabel: "Kilimani Heights · Unit B4",
    terminalName: "Tenant Billing",
    referenceCode: "INV-0914",
    customerLabel: "David Ochieng · Lease #118",
    paymentChannel: "M-PESA Paybill · Unit B4",
    settlementNote: "Rent ledger cleared & tax invoice emailed to tenant",
    items: [
      { sku: "RNT-3B", name: "Monthly Rent · 3BR Apartment", meta: "November 2026", qty: 1, unitPrice: 85000 },
      { sku: "SVC-01", name: "Service Charge & Security", meta: "Fixed Monthly", qty: 1, unitPrice: 5500 },
    ],
    optionalAddon: { sku: "PRK-2", name: "Reserved Basement Bay #14", meta: "Additional Slot", qty: 1, unitPrice: 3000 },
  },
  {
    id: "gym",
    label: "Gyms & Fitness",
    headlineSector: "gyms & studios",
    businessOption: "Gym / Fitness Studio",
    icon: ComputerDesktopIcon,
    channelLabel: "Front Desk · QR Turnstile",
    terminalName: "Member Desk",
    referenceCode: "MEM-6102",
    customerLabel: "Brian Otieno · Member #428",
    paymentChannel: "M-PESA STK Push",
    settlementNote: "30-day QR gate access unlocked immediately",
    items: [
      { sku: "PLT-30", name: "Monthly Platinum Membership", meta: "Unlimited Gym + Sauna", qty: 1, unitPrice: 6500 },
      { sku: "LKR-01", name: "Dedicated Locker Rental", meta: "30 Days", qty: 1, unitPrice: 1000 },
    ],
    optionalAddon: { sku: "PT-01", name: "1-on-1 Assessment Session", meta: "Coach Mutua", qty: 1, unitPrice: 2000 },
  },
  {
    id: "hotel",
    label: "Hotels",
    headlineSector: "hotels & stays",
    businessOption: "Hotel / Hospitality",
    icon: BuildingOffice2Icon,
    channelLabel: "Reception · Room #304",
    terminalName: "Front Office",
    referenceCode: "BKG-4190",
    customerLabel: "Sarah Njoroge · 2 Nights",
    paymentChannel: "Direct Web Booking · Till",
    settlementNote: "Room key activated · 0% OTA commission paid",
    items: [
      { sku: "DLX-02", name: "Deluxe King Suite (2 Nights)", meta: "Bed & Breakfast", qty: 2, unitPrice: 12000 },
      { sku: "TRF-01", name: "JKIA Airport Pickup", meta: "Confirmed Driver", qty: 1, unitPrice: 2500 },
    ],
    optionalAddon: { sku: "LCO-01", name: "Late Checkout (4:00 PM)", meta: "Room #304", qty: 1, unitPrice: 3000 },
  },
  {
    id: "events",
    label: "Events",
    headlineSector: "live events",
    businessOption: "Events & Ticketing",
    icon: TicketIcon,
    channelLabel: "Gate A · Carnivore Grounds",
    terminalName: "Box Office",
    referenceCode: "TKT-0482",
    customerLabel: "Kevin Kamau · 2 Passes",
    paymentChannel: "M-PESA Express",
    settlementNote: "Encrypted QR passes sent to WhatsApp & email",
    items: [
      { sku: "VIP-01", name: "VIP Lounge Pass · Jazz Night", meta: "Includes Welcome Drink", qty: 2, unitPrice: 4200 },
      { sku: "PRK-VIP", name: "VIP Gate Parking Pass", meta: "1 Vehicle", qty: 1, unitPrice: 1000 },
    ],
    optionalAddon: { sku: "MERCH-1", name: "Limited Festival Tote", meta: "Collect at Gate A", qty: 1, unitPrice: 1500 },
  },
  {
    id: "logistics",
    label: "Logistics",
    headlineSector: "delivery fleets",
    businessOption: "Logistics & Fleet",
    icon: TruckIcon,
    channelLabel: "Dispatch Hub · CBD",
    terminalName: "Waybill POS",
    referenceCode: "WBL-7734",
    customerLabel: "Sender: TechMart · To: Karen",
    paymentChannel: "M-PESA Collect on Dispatch",
    settlementNote: "Assigned to Rider John K. (KMF 412P) · Live tracking active",
    items: [
      { sku: "EXP-15", name: "Express Parcel Dispatch (12 km)", meta: "Insured up to KES 50,000", qty: 1, unitPrice: 650 },
      { sku: "POD-01", name: "OTP Signature Proof of Delivery", meta: "SMS Verification", qty: 1, unitPrice: 100 },
    ],
    optionalAddon: { sku: "PKG-02", name: "Tamper-Proof Security Seal", meta: "Parcel #7734", qty: 1, unitPrice: 150 },
  },
];

function formatKes(amount: number): string {
  return `KES ${amount.toLocaleString("en-KE")}`;
}

export default function HeroSection() {
  const { data: session } = useSession();

  const [activeIdx, setActiveIdx] = useState(0);
  const [addonAdded, setAddonAdded] = useState(false);
  const [checkoutState, setCheckoutState] = useState<"settled" | "stk_sent">("settled");
  const [isPaused, setIsPaused] = useState(false);
  const settleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Live Walkthrough Modal State
  const [showWalkthroughModal, setShowWalkthroughModal] = useState(false);
  const [wtName, setWtName] = useState("");
  const [wtEmail, setWtEmail] = useState("");
  const [wtPhone, setWtPhone] = useState("");
  const [wtBusinessType, setWtBusinessType] = useState("Retail / Online Store");
  const [wtPreferredTime, setWtPreferredTime] = useState("");
  const [wtNotes, setWtNotes] = useState("");
  const [wtSubmitting, setWtSubmitting] = useState(false);
  const [wtError, setWtError] = useState<string | null>(null);
  const [wtTicketNumber, setWtTicketNumber] = useState<string | null>(null);

  const simulateStkSettlement = (delayMs = 1300) => {
    if (settleTimeoutRef.current) clearTimeout(settleTimeoutRef.current);
    setCheckoutState("stk_sent");
    settleTimeoutRef.current = setTimeout(() => {
      setCheckoutState("settled");
    }, delayMs);
  };

  useEffect(() => {
    if (isPaused || showWalkthroughModal) return;

    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % SECTOR_WORKFLOWS.length);
      setAddonAdded(false);
      simulateStkSettlement(1200);
    }, 6000);

    return () => clearInterval(timer);
  }, [isPaused, showWalkthroughModal]);

  useEffect(() => {
    return () => {
      if (settleTimeoutRef.current) clearTimeout(settleTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (!showWalkthroughModal) return;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowWalkthroughModal(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showWalkthroughModal]);

  const handleSectorSelect = (index: number) => {
    setActiveIdx(index);
    setAddonAdded(false);
    simulateStkSettlement(900);
  };

  const handleToggleAddon = () => {
    setAddonAdded((prev) => !prev);
    simulateStkSettlement(850);
  };

  const handleSignIn = () => {
    const authUrl = new URL("https://auth.salesmanpro.store/signin");
    authUrl.searchParams.set("callbackUrl", window.location.origin);
    window.location.href = authUrl.toString();
  };

  const openWalkthroughModal = () => {
    setWtTicketNumber(null);
    setWtError(null);
    setWtBusinessType(SECTOR_WORKFLOWS[activeIdx].businessOption);
    setShowWalkthroughModal(true);
  };

  const handleWalkthroughSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWtError(null);
    setWtSubmitting(true);
    try {
      const res = await fetch("/api/public/concierge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "walkthrough",
          name: wtName,
          email: wtEmail,
          phone: wtPhone,
          businessType: wtBusinessType,
          preferredTime: wtPreferredTime,
          notes: wtNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setWtError(data.error || "Failed to book walkthrough.");
        return;
      }
      setWtTicketNumber(data.ticketNumber);
      setWtName("");
      setWtEmail("");
      setWtPhone("");
      setWtPreferredTime("");
      setWtNotes("");
    } catch {
      setWtError("Network error while booking walkthrough.");
    } finally {
      setWtSubmitting(false);
    }
  };

  const workflow = SECTOR_WORKFLOWS[activeIdx];
  const WorkflowIcon = workflow.icon;
  const displayedItems = addonAdded
    ? [...workflow.items, workflow.optionalAddon]
    : workflow.items;
  const totalAmount = displayedItems.reduce(
    (sum, item) => sum + item.qty * item.unitPrice,
    0
  );

  return (
    <section className="relative pt-28 pb-20 lg:pt-36 lg:pb-28 px-6 lg:px-12 bg-[#FAF9F6] dark:bg-[#090C12] text-slate-950 dark:text-slate-50 border-b border-slate-200/80 dark:border-slate-800/80 transition-colors duration-200">
      {/* Subtle architectural dot matrix */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] dark:bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:24px_24px] opacity-60 pointer-events-none"
      />

      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center relative z-10">
        {/* ─── Left Column: Brand Identity, Clear Hierarchy & Primary CTA ─── */}
        <div className="lg:col-span-6 space-y-7 text-left">
          {/* Brand Wordmark Lockup */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-950 dark:bg-white text-white dark:text-slate-950 flex items-center justify-center font-black text-base tracking-tighter shadow-xs">
              SP
            </div>
            <div className="flex items-baseline gap-2.5">
              <span className="text-base font-extrabold tracking-tight text-slate-950 dark:text-white">
                SalesmanPro
              </span>
              <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                |
              </span>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                POS, Storefront &amp; M-PESA Operations
              </span>
            </div>
          </div>

          {/* Primary Headline */}
          <div className="space-y-4">
            <h1 className="text-4xl sm:text-5xl lg:text-[3.35rem] font-black tracking-[-0.03em] leading-[1.08] text-slate-950 dark:text-white">
              Sell at the counter and online from{" "}
              <span className="underline decoration-[#EA580C] decoration-[4px] underline-offset-[6px]">
                one system.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 font-normal leading-relaxed max-w-xl">
              Built for{" "}
              <AnimatePresence mode="wait">
                <motion.span
                  key={workflow.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="font-bold text-slate-950 dark:text-white"
                >
                  {workflow.headlineSector}
                </motion.span>
              </AnimatePresence>
              . Ring up walk-in sales, convert online checkouts, reconcile M-PESA
              payments automatically, and keep inventory synced in real time.
            </p>
          </div>

          {/* Primary & Secondary CTAs */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-1">
            {!session ? (
              <button
                type="button"
                onClick={handleSignIn}
                className="px-7 py-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] active:bg-[#9A3412] text-white font-bold text-sm tracking-tight shadow-md shadow-orange-950/15 hover:shadow-lg hover:shadow-orange-950/20 transition-all duration-150 flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <span>Create Free Workspace</span>
                <ArrowRightIcon className="w-4 h-4 stroke-[2.5]" />
              </button>
            ) : (
              <Link
                href="/dashboards"
                className="px-7 py-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] active:bg-[#9A3412] text-white font-bold text-sm tracking-tight shadow-md shadow-orange-950/15 hover:shadow-lg hover:shadow-orange-950/20 transition-all duration-150 flex items-center justify-center gap-2.5"
              >
                <span>Open Your Workspace</span>
                <ArrowRightIcon className="w-4 h-4 stroke-[2.5]" />
              </Link>
            )}

            <button
              type="button"
              onClick={openWalkthroughModal}
              className="px-6 py-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-slate-950 dark:hover:border-slate-400 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-semibold text-sm transition-colors duration-150 flex items-center justify-center gap-2 cursor-pointer"
            >
              <PlayIcon className="w-4 h-4 text-[#EA580C] fill-[#EA580C]" />
              <span>Book a 1-on-1 Demo</span>
            </button>
          </div>

          {/* Assisted Setup Strip */}
          <div className="p-4 rounded-xl bg-white dark:bg-[#111622] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 max-w-xl">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-orange-50 dark:bg-orange-950/50 border border-orange-200/80 dark:border-orange-900/60 text-[#EA580C] flex items-center justify-center flex-shrink-0 mt-0.5">
                <LifebuoyIcon className="w-4 h-4 stroke-[2.2]" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-950 dark:text-white">
                  Launch your catalogue in 2 hours
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug mt-0.5">
                  Send your price list or stock sheet—we configure your POS, storefront, and M-PESA checkout for you.
                </p>
              </div>
            </div>
            <Link
              href="/setup-service"
              className="text-xs font-bold text-[#EA580C] hover:text-[#C2410C] whitespace-nowrap pl-12 sm:pl-0 flex items-center gap-1"
            >
              <span>Assisted Setup</span>
              <ArrowRightIcon className="w-3.5 h-3.5 stroke-[2.5]" />
            </Link>
          </div>

          {/* Grounded Proof Points */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-1.5">
              <BoltIcon className="w-4 h-4 text-[#EA580C]" />
              <span>Direct M-PESA Till &amp; Paybill STK</span>
            </div>
            <div className="flex items-center gap-1.5">
              <PrinterIcon className="w-4 h-4 text-[#EA580C]" />
              <span>80mm Thermal Receipt Ready</span>
            </div>
            <div className="flex items-center gap-1.5">
              <ShieldCheckIcon className="w-4 h-4 text-[#EA580C]" />
              <span>Offline-Capable POS</span>
            </div>
          </div>
        </div>

        {/* ─── Right Column: Live Product Use-Case Terminal ─── */}
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className="lg:col-span-6 w-full max-w-2xl mx-auto lg:mr-0"
        >
          {/* Workflow Switcher Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-3 no-scrollbar">
            {SECTOR_WORKFLOWS.map((item, idx) => {
              const active = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSectorSelect(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${active
                      ? "bg-slate-950 text-white border-slate-950 dark:bg-white dark:text-slate-950 dark:border-white"
                      : "bg-white dark:bg-[#111622] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600"
                    }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Hardware/Browser Frame */}
          <div className="rounded-2xl bg-white dark:bg-[#0D121C] border border-slate-300/90 dark:border-slate-800 shadow-xl shadow-slate-950/5 dark:shadow-black/40 overflow-hidden">
            {/* Window Top Bar */}
            <div className="px-4 py-3 bg-slate-100/90 dark:bg-[#131926] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
                <span className="ml-2 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <WorkflowIcon className="w-3.5 h-3.5 text-[#EA580C]" />
                  <span>{workflow.terminalName}</span>
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 hidden sm:inline">
                  {workflow.channelLabel}
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>Synced</span>
                </span>
              </div>
            </div>

            {/* Active POS / Checkout Body */}
            <AnimatePresence mode="wait">
              <motion.div
                key={workflow.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="p-5 sm:p-6 space-y-5"
              >
                {/* Transaction Context Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-dashed border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Reference #{workflow.referenceCode}
                    </div>
                    <div className="text-sm font-bold text-slate-950 dark:text-white mt-0.5">
                      {workflow.customerLabel}
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Payment Channel
                    </div>
                    <div className="text-xs font-mono font-bold text-slate-900 dark:text-slate-200 mt-0.5">
                      {workflow.paymentChannel}
                    </div>
                  </div>
                </div>

                {/* Line Items Table */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1">
                    <span>Line Item</span>
                    <span>Amount</span>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border border-slate-200/80 dark:border-slate-800 rounded-xl bg-slate-50/70 dark:bg-[#111724]">
                    {displayedItems.map((item) => (
                      <div
                        key={item.sku}
                        className="p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              {item.sku}
                            </span>
                            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                              {item.name}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            {item.meta} · Qty {item.qty}
                          </div>
                        </div>

                        <div className="text-xs sm:text-sm font-mono font-bold text-slate-950 dark:text-white whitespace-nowrap tabular-nums">
                          {formatKes(item.qty * item.unitPrice)}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Interactive Upsell / Add-on Toggle */}
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={handleToggleAddon}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#EA580C] hover:text-[#C2410C] transition-colors cursor-pointer"
                    >
                      <PlusIcon className={`w-3.5 h-3.5 stroke-[2.5] transition-transform ${addonAdded ? "rotate-45" : ""}`} />
                      <span>
                        {addonAdded
                          ? `Remove ${workflow.optionalAddon.name}`
                          : `Add ${workflow.optionalAddon.name} (+${formatKes(workflow.optionalAddon.unitPrice)})`}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => simulateStkSettlement(1000)}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white underline underline-offset-4 cursor-pointer"
                    >
                      Test STK Push
                    </button>
                  </div>
                </div>

                {/* Settlement & Receipt Summary Box */}
                <div className="p-4 rounded-xl bg-slate-950 dark:bg-[#151C2C] text-white space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[11px] font-medium text-slate-400">
                        Total Collected
                      </div>
                      <div className="text-xl sm:text-2xl font-mono font-black tracking-tight tabular-nums mt-0.5">
                        {formatKes(totalAmount)}
                      </div>
                    </div>

                    <div className="text-right">
                      {checkoutState === "settled" ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold">
                          <CheckCircleIcon className="w-4 h-4 stroke-[2.2]" />
                          <span>M-PESA Confirmed</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/20 border border-orange-500/40 text-orange-300 text-xs font-bold">
                          <span className="w-2 h-2 rounded-full bg-orange-400 animate-ping" />
                          <span>Awaiting PIN on Phone...</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Receipt / Fulfillment Footer */}
                  <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3 text-[11px] text-slate-300">
                    <div className="flex items-center gap-2 min-w-0">
                      <PrinterIcon className="w-4 h-4 text-[#EA580C] flex-shrink-0" />
                      <span className="truncate">{workflow.settlementNote}</span>
                    </div>
                    <QrCodeIcon className="w-4 h-4 text-slate-400 flex-shrink-0" />
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Book a Live Walkthrough Modal */}
      <AnimatePresence>
        {showWalkthroughModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowWalkthroughModal(false)}
            className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0F1420] border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-2xl relative text-left"
            >
              <button
                type="button"
                onClick={() => setShowWalkthroughModal(false)}
                className="absolute top-5 right-5 p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close modal"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>

              {wtTicketNumber ? (
                <div className="text-center py-6 space-y-4">
                  <CheckCircleIcon className="w-12 h-12 text-emerald-600 mx-auto" />
                  <h3 className="text-xl font-extrabold text-slate-950 dark:text-white">
                    Walkthrough Request Received
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Our onboarding team has received your request and will reach out shortly via email or WhatsApp.
                  </p>
                  <div className="inline-block px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-xs font-bold text-slate-950 dark:text-white">
                    Ticket: {wtTicketNumber}
                  </div>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setShowWalkthroughModal(false)}
                      className="px-6 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleWalkthroughSubmit} className="space-y-4">
                  <div>
                    <h3 className="text-xl font-black text-slate-950 dark:text-white tracking-tight">
                      Book a Live Walkthrough
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Tell us about your business and our onboarding team will schedule a 1-on-1 demo.
                    </p>
                  </div>

                  {wtError && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {wtError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={wtName}
                        onChange={(e) => setWtName(e.target.value)}
                        placeholder="Jane Wanjiku"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-950 dark:text-white focus:outline-none focus:border-[#EA580C]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Phone / WhatsApp *
                      </label>
                      <input
                        type="tel"
                        required
                        value={wtPhone}
                        onChange={(e) => setWtPhone(e.target.value)}
                        placeholder="+254 712 345 678"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-950 dark:text-white focus:outline-none focus:border-[#EA580C]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Work Email *
                      </label>
                      <input
                        type="email"
                        required
                        value={wtEmail}
                        onChange={(e) => setWtEmail(e.target.value)}
                        placeholder="jane@business.co.ke"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-950 dark:text-white focus:outline-none focus:border-[#EA580C]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Business Sector
                      </label>
                      <select
                        value={wtBusinessType}
                        onChange={(e) => setWtBusinessType(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-950 dark:text-white focus:outline-none focus:border-[#EA580C]"
                      >
                        <option value="Retail / Online Store">Retail / Online Store</option>
                        <option value="School / Institution">School / Institution</option>
                        <option value="Real Estate / Property Management">Real Estate / Property Management</option>
                        <option value="Gym / Fitness Studio">Gym / Fitness Studio</option>
                        <option value="Hotel / Hospitality">Hotel / Hospitality</option>
                        <option value="Events & Ticketing">Events &amp; Ticketing</option>
                        <option value="Logistics & Fleet">Logistics &amp; Fleet</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Preferred Date &amp; Time
                    </label>
                    <input
                      type="text"
                      value={wtPreferredTime}
                      onChange={(e) => setWtPreferredTime(e.target.value)}
                      placeholder="e.g. Tomorrow at 10:00 AM EAT"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-950 dark:text-white focus:outline-none focus:border-[#EA580C]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      What would you like to focus on?
                    </label>
                    <textarea
                      rows={2}
                      value={wtNotes}
                      onChange={(e) => setWtNotes(e.target.value)}
                      placeholder="POS setup, M-PESA reconciliation, multi-branch inventory..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-950 dark:text-white focus:outline-none focus:border-[#EA580C] resize-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={wtSubmitting}
                    className="w-full py-3.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white font-bold text-xs tracking-wide transition-colors cursor-pointer"
                  >
                    {wtSubmitting ? "Scheduling..." : "Confirm Walkthrough Request"}
                  </button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}