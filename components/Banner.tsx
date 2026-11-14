"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useSession } from "next-auth/react";
import Link from "next/link";
import {
  SparklesIcon,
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
  DevicePhoneMobileIcon,
  ArrowTrendingUpIcon,
  ClockIcon,
  FireIcon,
  BuildingOffice2Icon,
  LifebuoyIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

// --- Unified Industries & Rich Dashboard Mockups ---
const INDUSTRIES = [
  {
    label: "Retail",
    pluralLabel: "Retail",
    industry: "Retail POS",
    businessOption: "Retail / Online Store",
    icon: ShoppingBagIcon,
    accentColor: "from-orange-500 to-amber-500",
    pillBg: "bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20",
    metric1Label: "Today's Revenue",
    metric1Value: "KES 248,500",
    metric1Change: "+18.4% vs yesterday",
    metric2Label: "Active Counters",
    metric2Value: "12 / 12",
    metric2Sub: "POS & online store synced",
    liveLabel: "Nike Air Max (Size 42)",
    liveSub: "Order #8921 · M-PESA STK Push",
    liveAmount: "KES 8,500",
  },
  {
    label: "School",
    pluralLabel: "Schools",
    industry: "School Fees",
    businessOption: "School / Institution",
    icon: AcademicCapIcon,
    accentColor: "from-violet-500 to-purple-600",
    pillBg: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20",
    metric1Label: "Fees Collected Today",
    metric1Value: "KES 182,000",
    metric1Change: "94 students cleared",
    metric2Label: "Outstanding Balances",
    metric2Value: "38 Parents",
    metric2Sub: "Automated SMS reminders sent",
    liveLabel: "Term 3 Tuition · James Mwangi",
    liveSub: "Admission #2041 · Paybill 400200",
    liveAmount: "KES 14,500",
  },
  {
    label: "Real Estate",
    pluralLabel: "Real Estate",
    industry: "Real Estate",
    businessOption: "Real Estate / Property Management",
    icon: HomeModernIcon,
    accentColor: "from-sky-500 to-blue-600",
    pillBg: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20",
    metric1Label: "Occupancy Rate",
    metric1Value: "96.2%",
    metric1Change: "+4 units filled this month",
    metric2Label: "Active Listings",
    metric2Value: "312 Units",
    metric2Sub: "19 WhatsApp viewing requests",
    liveLabel: "3BR Apartment · Kilimani",
    liveSub: "Lease Renewal · Rent Deposit",
    liveAmount: "KES 85,000",
  },
  {
    label: "Gym",
    pluralLabel: "Gyms",
    industry: "Gyms & Fitness",
    businessOption: "Gym / Fitness Studio",
    icon: FireIcon,
    accentColor: "from-emerald-500 to-teal-600",
    pillBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
    metric1Label: "Active Memberships",
    metric1Value: "428 Members",
    metric1Change: "92% auto-renewal rate",
    metric2Label: "Today's Check-Ins",
    metric2Value: "164 Visits",
    metric2Sub: "Peak hour: 5:30 PM · QR Gate",
    liveLabel: "Monthly Platinum Pass · Brian O.",
    liveSub: "Auto-Renew · M-PESA Express",
    liveAmount: "KES 6,500",
  },
  {
    label: "Hotel",
    pluralLabel: "Hotels",
    industry: "Hotels & Stays",
    businessOption: "Hotel / Hospitality",
    icon: BuildingOffice2Icon,
    accentColor: "from-amber-500 to-yellow-600",
    pillBg: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
    metric1Label: "Room Occupancy",
    metric1Value: "88.5%",
    metric1Change: "14 check-ins scheduled today",
    metric2Label: "Direct Bookings",
    metric2Value: "KES 310,000",
    metric2Sub: "Zero OTA commission fees",
    liveLabel: "Deluxe Suite #304 · 2 Nights",
    liveSub: "Booking #HT-419 · Paid via Till",
    liveAmount: "KES 24,000",
  },
  {
    label: "Events",
    pluralLabel: "Events",
    industry: "Events & Tickets",
    businessOption: "Events & Ticketing",
    icon: TicketIcon,
    accentColor: "from-rose-500 to-pink-600",
    pillBg: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
    metric1Label: "Tickets Issued",
    metric1Value: "1,840 Pass",
    metric1Change: "340 sold last 2 hrs",
    metric2Label: "Gate Capacity",
    metric2Value: "78%",
    metric2Sub: "QR scanning active at Gates A, B, C",
    liveLabel: "VIP Table · Nairobi Jazz Night",
    liveSub: "Instant E-Ticket #TK-0482",
    liveAmount: "KES 4,200",
  },
  {
    label: "Logistics",
    pluralLabel: "Logistics",
    industry: "Delivery & Fleet",
    businessOption: "Logistics & Fleet",
    icon: TruckIcon,
    accentColor: "from-blue-500 to-indigo-600",
    pillBg: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
    metric1Label: "Deliveries Completed",
    metric1Value: "284 Orders",
    metric1Change: "96.4% on-time dispatch",
    metric2Label: "Active Riders",
    metric2Value: "31 Drivers",
    metric2Sub: "4 unassigned trips pending",
    liveLabel: "Parcel · Westlands to CBD",
    liveSub: "Rider: John K. · ETA 12 mins",
    liveAmount: "KES 650",
  },
];

// --- Real-time Activity Feed ---
const ACTIVITIES = [
  { title: "M-PESA Payment Reconciled", desc: "KES 3,200 matched via Till #8849", time: "Just now" },
  { title: "WhatsApp AI Lead Converted", desc: "Customer booked viewing for Kilimani 2BR", time: "14s ago" },
  { title: "Membership Auto-Renewed", desc: "Gym pass #412 settled automatically", time: "42s ago" },
  { title: "Online Order Synced", desc: "Storefront stock updated in real time", time: "1m ago" },
];

export default function HeroSection() {
  const { data: session } = useSession();

  const [activeIdx, setActiveIdx] = useState(0);
  const [orderState, setOrderState] = useState<"processing" | "confirmed">("confirmed");
  const [activityIdx, setActivityIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const confirmTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  const triggerOrderConfirmation = (delayMs = 1500) => {
    if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
    setOrderState("processing");
    confirmTimeoutRef.current = setTimeout(() => {
      setOrderState("confirmed");
    }, delayMs);
  };

  // Unified Auto-cycle for Headline & Interactive Dashboard
  useEffect(() => {
    if (isPaused || showWalkthroughModal) return;

    const timer = setInterval(() => {
      setActiveIdx((p) => (p + 1) % INDUSTRIES.length);
      triggerOrderConfirmation(1500);
    }, 4500);

    return () => clearInterval(timer);
  }, [isPaused, showWalkthroughModal]);

  // Auto-cycle Toast Notifications
  useEffect(() => {
    const act = setInterval(() => {
      setActivityIdx((p) => (p + 1) % ACTIVITIES.length);
    }, 3600);
    return () => clearInterval(act);
  }, []);

  // Cleanup confirmation timeout on unmount
  useEffect(() => {
    return () => {
      if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
    };
  }, []);

  // Modal Escape key & scroll lock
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

  const handleTabSelect = (index: number) => {
    setActiveIdx(index);
    triggerOrderConfirmation(1000);
  };

  const handleSignIn = () => {
    const authUrl = new URL("https://auth.salesmanpro.store/signin");
    authUrl.searchParams.set("callbackUrl", window.location.origin);
    window.location.href = authUrl.toString();
  };

  const openWalkthroughModal = () => {
    setWtTicketNumber(null);
    setWtError(null);
    setWtBusinessType(INDUSTRIES[activeIdx].businessOption);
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

  const currentItem = INDUSTRIES[activeIdx];
  const DashIcon = currentItem.icon;
  const currentActivity = ACTIVITIES[activityIdx];

  return (
    <section className="relative pt-32 pb-24 lg:pt-40 lg:pb-32 px-6 lg:px-12 bg-slate-50 dark:bg-[#07090E] text-slate-900 dark:text-white overflow-hidden transition-colors duration-300">
      {/* Background Lighting and Tech Grid */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800c_1px,transparent_1px),linear-gradient(to_bottom,#8080800c_1px,transparent_1px)] bg-[size:28px_28px] pointer-events-none" />
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] sm:w-[900px] h-[450px] bg-gradient-to-tr from-orange-500/20 via-amber-500/10 to-transparent dark:from-orange-500/15 dark:via-amber-500/5 blur-[140px] pointer-events-none rounded-full" />

      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-12 items-center relative z-10">
        {/* ─── Left Column: Headline & Messaging ─── */}
        <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
          {/* Overline Pill */}
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-orange-500/20 bg-orange-500/10 text-orange-600 dark:text-orange-400 text-xs font-bold uppercase tracking-widest backdrop-blur-md"
          >
            <SparklesIcon className="w-3.5 h-3.5" />
            <span>POS · Online Storefront · M-PESA Autopilot</span>
          </motion.div>

          {/* Improved Two-Line Balanced Headline */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
          >
            <h1 className="text-4xl sm:text-5xl lg:text-[3.4rem] xl:text-[3.7rem] font-black tracking-tight leading-[1.12]">
              <span className="sr-only">
                One intelligent dashboard built for Retail, Schools, Real Estate, Gyms, Hotels, Events, and Logistics.
              </span>

              <span aria-hidden="true" className="block">
                <span className="block">
                  Built for{" "}
                  <span className="inline-grid relative text-left">
                    {INDUSTRIES.map((ind) => (
                      <span
                        key={ind.label}
                        className="col-start-1 row-start-1 invisible pointer-events-none select-none"
                        aria-hidden="true"
                      >
                        {ind.pluralLabel}.
                      </span>
                    ))}
                    <AnimatePresence mode="wait">
                      <motion.span
                        key={activeIdx}
                        initial={{ opacity: 0, y: 12, filter: "blur(4px)" }}
                        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                        exit={{ opacity: 0, y: -12, filter: "blur(4px)" }}
                        transition={{ duration: 0.3, ease: "easeOut" }}
                        className="col-start-1 row-start-1 bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600 bg-clip-text text-transparent"
                      >
                        {currentItem.pluralLabel}.
                      </motion.span>
                    </AnimatePresence>
                  </span>
                </span>

                <span className="block mt-1 text-slate-900 dark:text-white">
                  Run everything from{" "}
                  <span className="relative whitespace-nowrap">
                    <span className="relative z-10">one dashboard.</span>
                    <span className="absolute bottom-1 left-0 w-full h-3 bg-orange-500/20 dark:bg-orange-500/25 -rotate-1 rounded-sm pointer-events-none" />
                  </span>
                </span>
              </span>
            </h1>
          </motion.div>

          {/* Scannable Value Proposition */}
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-base sm:text-lg text-slate-600 dark:text-slate-400 font-normal leading-relaxed max-w-xl mx-auto lg:mx-0"
          >
            Whether customers pay at your counter or order online—
            <span className="font-semibold text-slate-900 dark:text-slate-200">
              ditch spreadsheets
            </span>
            ,{" "}
            <span className="font-semibold text-slate-900 dark:text-slate-200">
              reconcile M-PESA automatically
            </span>
            , and{" "}
            <span className="font-semibold text-slate-900 dark:text-slate-200">
              run on autopilot
            </span>
            .
          </motion.p>

          {/* Call to Actions */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 pt-1"
          >
            {!session ? (
              <button
                onClick={handleSignIn}
                className="w-full sm:w-auto px-8 py-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-sm tracking-wide shadow-lg shadow-orange-600/25 hover:shadow-orange-600/40 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Start Workspace</span>
                <ArrowRightIcon className="w-4 h-4 stroke-[2.5]" />
              </button>
            ) : (
              <Link
                href="/dashboards"
                className="w-full sm:w-auto px-8 py-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold text-sm tracking-wide shadow-lg shadow-orange-600/25 hover:shadow-orange-600/40 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 flex items-center justify-center gap-2"
              >
                <span>Go to Workspace</span>
                <ArrowRightIcon className="w-4 h-4 stroke-[2.5]" />
              </Link>
            )}

            <button
              type="button"
              onClick={openWalkthroughModal}
              className="w-full sm:w-auto px-8 py-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm text-slate-900 dark:text-white font-bold text-sm transition-all duration-200 flex items-center justify-center gap-2.5 shadow-sm cursor-pointer"
            >
              <PlayIcon className="w-4 h-4 fill-orange-500 text-orange-500" />
              <span>Book a Live Walkthrough</span>
            </button>
          </motion.div>

          {/* 2-Hour Express Assisted Setup Card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.35 }}
            className="p-4 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200/90 dark:border-slate-800 backdrop-blur-md flex flex-col sm:flex-row items-start sm:items-center gap-3.5 max-w-xl mx-auto lg:mx-0 text-left shadow-sm"
          >
            <div className="flex items-start sm:items-center gap-3.5 flex-1 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center flex-shrink-0">
                <LifebuoyIcon className="w-5 h-5 stroke-[2]" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Short on time? Launch your store in 2 hours.
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug mt-0.5">
                  Send your inventory sheet or product list—our team will upload your catalogue, wire up checkout, and hand over a ready-to-sell storefront.
                </div>
              </div>
            </div>
            <Link
              href="/setup-service"
              className="text-xs font-bold text-orange-600 dark:text-orange-400 hover:text-orange-500 whitespace-nowrap sm:pl-2 pl-[3.375rem] flex items-center gap-1"
            >
              <span>Assisted Setup</span>
              <ArrowRightIcon className="w-3.5 h-3.5" />
            </Link>
          </motion.div>

          {/* Trust Badges */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.45 }}
            className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-center lg:justify-start gap-6 text-xs font-semibold text-slate-600 dark:text-slate-400"
          >
            <div className="flex items-center gap-2">
              <BoltIcon className="w-4 h-4 text-orange-500" />
              <span>Instant STK Push</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheckIcon className="w-4 h-4 text-orange-500" />
              <span>Bank-Grade Encryption</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircleIcon className="w-4 h-4 text-orange-500" />
              <span>99.9% Uptime Guarantee</span>
            </div>
          </motion.div>
        </div>

        {/* ─── Right Column: Interactive Modern Glass Dashboard ─── */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, delay: 0.2 }}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className="lg:col-span-6 relative w-full max-w-2xl mx-auto lg:mr-0 group"
        >
          {/* Ambient Dynamic Backlight Glow */}
          <div className={`absolute -inset-1.5 rounded-3xl bg-gradient-to-r ${currentItem.accentColor} opacity-25 dark:opacity-30 blur-2xl group-hover:opacity-40 transition-all duration-700 pointer-events-none`} />

          {/* Dashboard Container */}
          <div className="relative bg-white/95 dark:bg-[#0A0E17]/90 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-2xl backdrop-blur-2xl p-6 sm:p-7 overflow-hidden space-y-6 ring-1 ring-white/20 dark:ring-white/5">
            {/* Inner Specular Highlight Sheen */}
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/50 dark:via-white/20 to-transparent pointer-events-none" />

            {/* Subtle Live Cycle Indicator Bar */}
            <div className="absolute top-0 left-0 right-0 h-1 bg-slate-100 dark:bg-slate-900 overflow-hidden z-10">
              {!isPaused && !showWalkthroughModal && (
                <motion.div
                  key={activeIdx}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 4.5, ease: "linear" }}
                  style={{ transformOrigin: "left" }}
                  className={`h-full bg-gradient-to-r ${currentItem.accentColor}`}
                />
              )}
            </div>

            {/* Top Workspace Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800/80">
              <div className="flex items-center gap-3">
                <div className="relative flex items-center justify-center w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 shadow-inner">
                  <div className="w-2.5 h-2.5 rounded-full bg-orange-500 animate-ping absolute" />
                  <div className="w-2.5 h-2.5 rounded-full bg-orange-500 relative" />
                </div>
                <div>
                  <div className="text-xs font-bold tracking-wide text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>SalesmanPro OS</span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-orange-500/10 text-orange-600 dark:text-orange-400">
                      PRO
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 font-medium tracking-wider uppercase">
                    Live Workspace Stream
                  </div>
                </div>
              </div>

              {/* Active Module Indicator Badge */}
              <AnimatePresence mode="wait">
                <motion.span
                  key={activeIdx}
                  initial={{ opacity: 0, scale: 0.9, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: 4 }}
                  transition={{ duration: 0.2 }}
                  className={`text-[11px] font-bold px-3.5 py-1.5 rounded-full border shadow-sm flex items-center gap-2 ${currentItem.pillBg}`}
                >
                  <span className="w-2 h-2 rounded-full bg-current animate-pulse shadow-sm" />
                  <span>{currentItem.industry}</span>
                </motion.span>
              </AnimatePresence>
            </div>

            {/* Interactive Industry Tabs */}
            <div className="flex items-center sm:flex-wrap gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {INDUSTRIES.map((dash, i) => (
                <button
                  key={dash.industry}
                  onClick={() => handleTabSelect(i)}
                  className={`text-[11px] font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap transition-all duration-200 cursor-pointer ${i === activeIdx
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-md scale-[1.02]"
                      : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/50"
                    }`}
                >
                  {dash.industry}
                </button>
              ))}
            </div>

            {/* Cycling Metrics Grid */}
            <AnimatePresence mode="wait">
              <motion.div
                key={activeIdx}
                initial={{ opacity: 0, y: 10, filter: "blur(2px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -10, filter: "blur(2px)" }}
                transition={{ duration: 0.3 }}
                className="space-y-4"
              >
                {/* Metric Cards */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-gradient-to-b from-slate-50 to-slate-100/50 dark:from-[#121824] dark:to-[#0D121D] border border-slate-200/70 dark:border-slate-800/80 shadow-sm transition-all hover:border-orange-500/30">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <span>{currentItem.metric1Label}</span>
                      <div className="p-1 rounded-md bg-emerald-500/10 text-emerald-500">
                        <ArrowTrendingUpIcon className="w-3.5 h-3.5" />
                      </div>
                    </div>
                    <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2 tracking-tight">
                      {currentItem.metric1Value}
                    </div>
                    <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1">
                      <span>{currentItem.metric1Change}</span>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-gradient-to-b from-slate-50 to-slate-100/50 dark:from-[#121824] dark:to-[#0D121D] border border-slate-200/70 dark:border-slate-800/80 shadow-sm transition-all hover:border-orange-500/30">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <span>{currentItem.metric2Label}</span>
                      <div className="p-1 rounded-md bg-orange-500/10 text-orange-500">
                        <ClockIcon className="w-3.5 h-3.5" />
                      </div>
                    </div>
                    <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-2 tracking-tight">
                      {currentItem.metric2Value}
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1 truncate">
                      {currentItem.metric2Sub}
                    </div>
                  </div>
                </div>

                {/* Live Activity Row */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-slate-50 via-slate-50/80 to-white dark:from-[#121824] dark:via-[#121824]/90 dark:to-[#0E1420] border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-xl bg-gradient-to-br ${currentItem.accentColor} text-white flex items-center justify-center flex-shrink-0 shadow-lg shadow-orange-500/20`}
                    >
                      <DashIcon className="w-5 h-5 stroke-[2.2]" />
                    </div>
                    <div className="truncate">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {currentItem.liveLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">
                        {currentItem.liveSub}
                      </div>
                    </div>
                  </div>

                  <div className="text-right flex-shrink-0">
                    <div className="text-xs font-black text-slate-900 dark:text-white">
                      {currentItem.liveAmount}
                    </div>
                    <span
                      className={`inline-block text-[10px] font-extrabold px-2.5 py-0.5 rounded-full mt-1 ${orderState === "confirmed"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                          : "bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20 animate-pulse"
                        }`}
                    >
                      {orderState === "confirmed" ? "Verified ✓" : "Processing..."}
                    </span>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Floating Toast Notification */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.5 }}
            className="absolute -bottom-6 -left-6 z-20 w-72 bg-white/95 dark:bg-[#121824]/95 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-4 shadow-2xl backdrop-blur-xl hidden sm:block ring-1 ring-black/5 dark:ring-white/10"
          >
            <div className="flex items-center gap-2 mb-1.5">
              <div className="p-1 rounded-md bg-orange-500/10 text-orange-500">
                <DevicePhoneMobileIcon className="w-3.5 h-3.5" />
              </div>
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Live Automation Feed
              </span>
              <span className="ml-auto w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-sm shadow-emerald-500/50" />
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activityIdx}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 8 }}
                transition={{ duration: 0.25 }}
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {currentActivity.title}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                  {currentActivity.desc}
                </div>
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </motion.div>
      </div>

      {/* Book a Live Walkthrough Modal */}
      <AnimatePresence>
        {showWalkthroughModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowWalkthroughModal(false)}
            className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onClick={(e: ) => e.stopPropagation()}
              className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-2xl relative text-left"
            >
              <button
                type="button"
                onClick={() => setShowWalkthroughModal(false)}
                className="absolute top-5 right-5 p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Close modal"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>

              {wtTicketNumber ? (
                <div className="text-center py-6 space-y-4">
                  <CheckCircleIcon className="w-12 h-12 text-emerald-500 mx-auto" />
                  <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                    Walkthrough Request Received!
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Our onboarding team has received your request and will reach out shortly via email or WhatsApp.
                  </p>
                  <div className="inline-block px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono text-xs font-bold text-slate-900 dark:text-white">
                    Ticket: {wtTicketNumber}
                  </div>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setShowWalkthroughModal(false)}
                      className="px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleWalkthroughSubmit} className="space-y-4">
                  <div>
                    <h3 className="text-xl font-black text-slate-900 dark:text-white">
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
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={wtName}
                        onChange={(e) => setWtName(e.target.value)}
                        placeholder="Jane Wanjiku"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Phone / WhatsApp *
                      </label>
                      <input
                        type="tel"
                        required
                        value={wtPhone}
                        onChange={(e) => setWtPhone(e.target.value)}
                        placeholder="+254 712 345 678"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-orange-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Work Email *
                      </label>
                      <input
                        type="email"
                        required
                        value={wtEmail}
                        onChange={(e) => setWtEmail(e.target.value)}
                        placeholder="jane@business.co.ke"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Business Sector
                      </label>
                      <select
                        value={wtBusinessType}
                        onChange={(e) => setWtBusinessType(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-orange-500"
                      >
                        <option value="Retail / Online Store">Retail / Online Store</option>
                        <option value="School / Institution">School / Institution</option>
                        <option value="Real Estate / Property Management">Real Estate / Property Management</option>
                        <option value="Gym / Fitness Studio">Gym / Fitness Studio</option>
                        <option value="Hotel / Hospitality">Hotel / Hospitality</option>
                        <option value="Events & Ticketing">Events & Ticketing</option>
                        <option value="Logistics & Fleet">Logistics & Fleet</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Preferred Date &amp; Time
                    </label>
                    <input
                      type="text"
                      value={wtPreferredTime}
                      onChange={(e) => setWtPreferredTime(e.target.value)}
                      placeholder="e.g. Tomorrow at 10:00 AM EAT"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-orange-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      What would you like to focus on?
                    </label>
                    <textarea
                      rows={2}
                      value={wtNotes}
                      onChange={(e) => setWtNotes(e.target.value)}
                      placeholder="POS setup, M-PESA reconciliation, multi-branch inventory..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-orange-500 resize-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={wtSubmitting}
                    className="w-full py-3.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white font-bold text-xs tracking-wide shadow-lg shadow-orange-600/20 transition-all cursor-pointer"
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