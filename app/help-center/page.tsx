"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MagnifyingGlassIcon,
  RocketLaunchIcon,
  UserCircleIcon,
  CreditCardIcon,
  ShieldCheckIcon,
  ChatBubbleLeftRightIcon,
  AcademicCapIcon,
  ArrowRightIcon,
  SparklesIcon,
  TicketIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";
import Link from "next/link";
import { useRouter } from "next/navigation";
import MainLayout from "@/components/MainLayout";
import LiveSupportModal from "@/components/support/LiveSupportModal";

const CATEGORIES = [
  {
    title: "Getting Started",
    slug: "getting-started",
    icon: <RocketLaunchIcon />,
    count: "Domain setup, Store launch",
    color: "text-blue-600",
    bg: "bg-blue-50 dark:bg-blue-900/20",
  },
  {
    title: "Account & Access",
    slug: "account-and-access",
    icon: <UserCircleIcon />,
    count: "API keys, Team roles",
    color: "text-purple-600",
    bg: "bg-purple-50 dark:bg-purple-900/20",
  },
  {
    title: "Billing & Plans",
    slug: "billing-and-plans",
    icon: <CreditCardIcon />,
    count: "M-Pesa, Invoices, Subscriptions",
    color: "text-emerald-600",
    bg: "bg-emerald-50 dark:bg-emerald-900/20",
  },
  {
    title: "Security & Privacy",
    slug: "security-and-privacy",
    icon: <ShieldCheckIcon />,
    count: "2FA, Guard, Audit logs",
    color: "text-orange-600",
    bg: "bg-orange-50 dark:bg-orange-900/20",
  },
  {
    title: "Advanced API",
    slug: "advanced-api",
    icon: <AcademicCapIcon />,
    count: "REST endpoints, Webhooks",
    color: "text-indigo-600",
    bg: "bg-indigo-50 dark:bg-indigo-900/20",
  },
  {
    title: "Store & POS Setup",
    slug: "store-setup",
    icon: <ChatBubbleLeftRightIcon />,
    count: "Printers, Barcode scanners",
    color: "text-pink-600",
    bg: "bg-pink-50 dark:bg-pink-900/20",
  },
];

export default function HelpCenter() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [ticketLookup, setTicketLookup] = useState("");

  // Live search debounced
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    const timer = setTimeout(() => {
      setIsSearching(true);
      fetch(`/api/support/articles?q=${encodeURIComponent(searchQuery.trim())}&limit=5`)
        .then((res) => res.json())
        .then((data) => {
          if (data.success) {
            setSearchResults(data.articles || []);
          }
        })
        .catch(console.error)
        .finally(() => setIsSearching(false));
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleTicketLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketLookup.trim()) return;
    router.push(`/help-center/tickets/${encodeURIComponent(ticketLookup.trim())}`);
  };

  return (
    <MainLayout>
      <div className="flex flex-col overflow-x-hidden">
        <div className="min-h-screen bg-[#fafafa] dark:bg-slate-950 pt-32 pb-20 px-6">
          <div className="max-w-6xl mx-auto">
            {/* Hero Search Section */}
            <section className="text-center mb-16 relative z-20">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 text-xs font-bold mb-4">
                  <SparklesIcon className="w-4 h-4" />
                  SaaS Support & Knowledge Engine
                </div>
                <h1 className="text-5xl md:text-7xl font-black tracking-tighter text-slate-900 dark:text-white mb-6">
                  How can we <span className="text-orange-600">help?</span>
                </h1>

                {/* Search Bar with Live Typeahead Results */}
                <div className="relative max-w-2xl mx-auto group">
                  <MagnifyingGlassIcon className="absolute left-6 top-1/2 -translate-y-1/2 w-6 h-6 text-slate-400 group-focus-within:text-orange-600 transition-colors" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search guides, setup tutorials, billing, APIs..."
                    className="w-full pl-16 pr-12 py-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2rem] shadow-xl outline-none focus:ring-4 ring-orange-500/10 text-base dark:text-white transition-all"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="absolute right-6 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      Clear
                    </button>
                  )}

                  {/* Dropdown Live Results */}
                  <AnimatePresence>
                    {searchQuery.trim().length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 10 }}
                        className="absolute left-0 right-0 mt-3 p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl text-left overflow-hidden z-30"
                      >
                        {isSearching ? (
                          <div className="p-4 text-center text-xs text-slate-400 font-medium">
                            Searching documentation...
                          </div>
                        ) : searchResults.length > 0 ? (
                          <div className="space-y-1">
                            {searchResults.map((art) => (
                              <Link
                                key={art.slug}
                                href={`/help-center/${art.slug}`}
                                className="block p-3 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors group"
                              >
                                <div className="flex items-center justify-between">
                                  <div className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-orange-600">
                                    {art.title}
                                  </div>
                                  <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-orange-600 group-hover:translate-x-1 transition-all" />
                                </div>
                                {art.summary && (
                                  <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                                    {art.summary}
                                  </p>
                                )}
                              </Link>
                            ))}
                          </div>
                        ) : (
                          <div className="p-4 text-center">
                            <p className="text-xs text-slate-500 mb-2">
                              No documentation matches &quot;{searchQuery}&quot;.
                            </p>
                            <button
                              onClick={() => setIsChatOpen(true)}
                              className="text-xs font-bold text-orange-600 hover:underline inline-flex items-center gap-1"
                            >
                              <SparklesIcon className="w-3.5 h-3.5" />
                              Ask AI Support Assistant
                            </button>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Popular Keywords */}
                <div className="mt-6 flex flex-wrap justify-center gap-3 text-xs font-medium text-slate-500">
                  <span className="font-bold">Popular:</span>
                  {[
                    { label: "Setting up CNAME", slug: "setting-up-cname" },
                    { label: "Resetting Secret Key", slug: "resetting-secret-key" },
                    { label: "API Migration Guide", slug: "migration-guide" },
                    { label: "POS Hardware Setup", slug: "pos-hardware-setup" },
                  ].map((item) => (
                    <Link
                      key={item.slug}
                      href={`/help-center/${item.slug}`}
                      className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-orange-50 hover:text-orange-600 dark:hover:bg-orange-950/40 transition-colors"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </motion.div>
            </section>

            {/* Quick Ticket Lookup Bar */}
            <div className="max-w-2xl mx-auto mb-16 p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 pl-2">
                <TicketIcon className="w-4 h-4 text-orange-500" />
                Track Ticket:
              </div>
              <form onSubmit={handleTicketLookup} className="flex-1 flex gap-2 min-w-[200px]">
                <input
                  type="text"
                  value={ticketLookup}
                  onChange={(e) => setTicketLookup(e.target.value)}
                  placeholder="e.g. TKT-2026-A1B2C3"
                  className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-xs outline-none uppercase font-mono"
                />
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 rounded-xl text-xs font-bold hover:bg-orange-600 hover:text-white transition-colors"
                >
                  Lookup
                </button>
              </form>
              <Link
                href="/help-center/tickets"
                className="px-4 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 text-xs font-bold hover:bg-orange-100 transition-colors"
              >
                My Tickets →
              </Link>
            </div>

            {/* Category Bento Grid */}
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mb-20">
              {CATEGORIES.map((cat, idx) => (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, scale: 0.95 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  transition={{ delay: idx * 0.05 }}
                  whileHover={{ y: -6 }}
                  onClick={() => setSearchQuery(cat.title)}
                  className="p-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2.5rem] shadow-sm hover:shadow-xl hover:border-orange-500/40 transition-all cursor-pointer group"
                >
                  <div
                    className={`w-14 h-14 ${cat.bg} ${cat.color} rounded-2xl flex items-center justify-center mb-6 transition-transform group-hover:scale-110`}
                  >
                    {React.cloneElement(cat.icon as React.ReactElement, {
                      className: "w-8 h-8",
                    })}
                  </div>
                  <h3 className="text-xl font-bold dark:text-white mb-2">{cat.title}</h3>
                  <p className="text-slate-500 text-sm mb-6">{cat.count}</p>
                  <div className="flex items-center text-orange-600 font-bold text-sm">
                    Browse Guides
                    <ArrowRightIcon className="w-4 h-4 ml-2 group-hover:translate-x-1.5 transition-transform" />
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Support Options Bento */}
            <section className="grid lg:grid-cols-12 gap-6">
              {/* Live Chat & Escalation Card */}
              <div className="lg:col-span-8 bg-slate-900 rounded-[3rem] p-10 text-white relative overflow-hidden flex flex-col justify-between min-h-[300px] shadow-xl">
                <div className="relative z-10">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-600/20 text-orange-400 text-xs font-bold mb-4">
                    <SparklesIcon className="w-4 h-4" />
                    AI Copilot & Human Engineers
                  </div>
                  <h3 className="text-3xl font-black mb-3">Still stuck? Chat with us live.</h3>
                  <p className="text-slate-400 max-w-md text-sm leading-relaxed">
                    Our AI assistant resolves 80% of common questions instantly, and can
                    escalate directly to our specialized support engineers 24/7.
                  </p>
                </div>

                <div className="relative z-10 flex flex-wrap items-center gap-4 mt-6">
                  <button
                    onClick={() => setIsChatOpen(true)}
                    className="px-8 py-4 bg-orange-600 rounded-2xl font-bold hover:bg-orange-700 transition-colors shadow-lg shadow-orange-900/40 flex items-center gap-2 text-sm"
                  >
                    <ChatBubbleLeftRightIcon className="w-5 h-5" />
                    Start Live Chat
                  </button>
                  <div className="flex items-center gap-2 text-xs text-emerald-400 font-bold">
                    <span className="w-2.5 h-2.5 bg-emerald-400 rounded-full animate-ping" />
                    Agents active &bull; Response time: &lt; 2 mins
                  </div>
                </div>

                {/* Background Decor */}
                <div className="absolute top-0 right-0 w-80 h-80 bg-orange-600/15 rounded-full blur-[90px]" />
              </div>

              {/* System Status Card */}
              <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[3rem] p-8 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-lg font-bold dark:text-white">System Status</h3>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                      <CheckCircleIcon className="w-3.5 h-3.5" />
                      100% Uptime
                    </span>
                  </div>

                  <div className="space-y-3">
                    {[
                      { name: "API Gateway (v2)", status: "Operational" },
                      { name: "Merchant Admin Consoles", status: "Operational" },
                      { name: "M-Pesa / Checkout Engine", status: "Operational" },
                      { name: "Omnichannel Sync Worker", status: "Operational" },
                    ].map((s, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50"
                      >
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {s.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                          <span className="text-[10px] font-bold uppercase text-emerald-600">
                            {s.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 text-center">
                  <p className="text-[11px] text-slate-400">
                    All global data clusters operating smoothly.
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Live Support Modal */}
      <LiveSupportModal
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
      />
    </MainLayout>
  );
}
