"use client";

import React from "react";
import Link from "next/link";
import {
  TruckIcon,
  TagIcon,
  CalendarDaysIcon,
  CurrencyDollarIcon,
  UserGroupIcon,
  ArrowRightIcon,
  SparklesIcon,
  PlusCircleIcon,
  CheckCircleIcon,
  ClockIcon,
} from "@heroicons/react/24/outline";

export interface Automotive2DashboardProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  currency?: string;
  metrics?: {
    totalVehiclesListed: number;
    availableInShowroom: number;
    virtualTestDrivesToday: number;
    overdueTestDrives?: number;
    financingApplicationsPending: number;
    unitsSoldMonth: number;
    qualifiedBuyerLeads: number;
    averageShowroomTurnoverDays: number;
  };
  inventorySpotlight?: {
    id: string;
    title: string;
    price: number;
    stock: number;
    category: string;
    image?: string | null;
  }[];
  recentInquiries?: {
    id: string;
    buyer: string;
    phone: string;
    interest: string;
    time: string;
  }[];
}

export default function Automotive2DashboardClient({
  slug,
  companyName,
  currency = "KES",
  metrics = {
    totalVehiclesListed: 0,
    availableInShowroom: 0,
    virtualTestDrivesToday: 0,
    overdueTestDrives: 0,
    financingApplicationsPending: 0,
    unitsSoldMonth: 0,
    qualifiedBuyerLeads: 0,
    averageShowroomTurnoverDays: 0,
  },
  inventorySpotlight = [],
  recentInquiries = [],
}: Automotive2DashboardProps) {
  const effectiveSlug = slug || "automotive-2";

  const cards = [
    {
      title: "Showroom Inventory Available",
      value: `${metrics.availableInShowroom} / ${metrics.totalVehiclesListed}`,
      subtitle: `${metrics.averageShowroomTurnoverDays} days avg showroom turnover`,
      icon: TruckIcon,
      accent: "text-blue-500 bg-blue-50 dark:bg-blue-900/30",
      href: `/admin/${effectiveSlug}/vehicles`,
    },
    {
      title: "Units Sold (MTD)",
      value: metrics.unitsSoldMonth,
      subtitle: "Completed dealership deliveries",
      icon: CheckCircleIcon,
      accent: "text-emerald-500 bg-emerald-50 dark:bg-emerald-900/30",
      href: `/admin/${effectiveSlug}/sales`,
    },
    {
      title: "Test-Drive Appointments",
      value: metrics.virtualTestDrivesToday,
      subtitle: "Scheduled physical & VIP drives today",
      icon: CalendarDaysIcon,
      accent: "text-amber-500 bg-amber-50 dark:bg-amber-900/30",
      href: `/admin/${effectiveSlug}/showings`,
    },
    {
      title: "Financing & Buyer Inquiries",
      value: metrics.financingApplicationsPending,
      subtitle: `${metrics.qualifiedBuyerLeads} active leads in pipeline`,
      icon: CurrencyDollarIcon,
      accent: "text-purple-500 bg-purple-50 dark:bg-purple-900/30",
      href: `/admin/${effectiveSlug}/inquiries`,
    },
  ];

  const quickActions = [
    { label: "List New Vehicle", href: `/admin/${effectiveSlug}/vehicles`, icon: PlusCircleIcon, color: "bg-blue-600 hover:bg-blue-700 text-white" },
    { label: "Book Test-Drive Slot", href: `/admin/${effectiveSlug}/showings`, icon: CalendarDaysIcon, color: "bg-emerald-600 hover:bg-emerald-700 text-white" },
    { label: "Buyer Financing Pipeline", href: `/admin/${effectiveSlug}/inquiries`, icon: CurrencyDollarIcon, color: "bg-amber-600 hover:bg-amber-700 text-white" },
    { label: "Vehicle Inventory", href: `/admin/${effectiveSlug}/vehicles`, icon: TruckIcon, color: "bg-purple-600 hover:bg-purple-700 text-white" },
    { label: "Dealership Sales CRM", href: `/admin/${effectiveSlug}/consumers`, icon: UserGroupIcon, color: "bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-8 space-y-8 font-sans">
      {/* Dealership Banner */}
      <header className="rounded-3xl p-6 md:p-8 bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white shadow-xl border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-500/30">
                Multi-Brand Dealership & Marketplace Operations
              </span>
              <span className="text-xs text-blue-400">Automotive-2 Configuration</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
              {companyName || "Vanguard Multi-Brand Dealership"}
            </h1>
            <p className="text-slate-300 text-sm md:text-base max-w-2xl">
              Virtual showroom bookings, certified multi-brand vehicle inventory, vehicle loans, and fast customer test-drive dispatches.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/admin/${effectiveSlug}/vehicles`}
              className="px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition flex items-center gap-2 shadow-lg shadow-blue-600/30"
            >
              <TruckIcon className="w-5 h-5" />
              Manage Inventory
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/appointments`}
              className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-medium transition backdrop-blur-md border border-white/10 flex items-center gap-2"
            >
              <CalendarDaysIcon className="w-5 h-5" />
              Test-Drives
            </Link>
          </div>
        </div>
      </header>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="group relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:shadow-xl transition-all hover:-translate-y-0.5"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`p-2.5 rounded-xl ${card.accent} group-hover:scale-110 transition`}>
                <card.icon className="w-6 h-6" />
              </div>
              <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-blue-500 group-hover:translate-x-1 transition" />
            </div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{card.title}</p>
            <p className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">{card.value}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{card.subtitle}</p>
          </Link>
        ))}
      </section>

      {/* Actions */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
          <SparklesIcon className="w-5 h-5 text-blue-500" />
          Dealership Management Actions
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {quickActions.map((action) => (
            <Link
              key={action.label}
              href={action.href}
              className={`p-4 rounded-2xl font-semibold text-sm transition flex flex-col items-center justify-center text-center gap-2 shadow-sm ${action.color}`}
            >
              <action.icon className="w-5 h-5" />
              <span>{action.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Showroom Spotlight & Inquiries */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Active Showroom Stock</h2>
            <Link href={`/admin/${effectiveSlug}/vehicles`} className="text-xs font-semibold text-blue-600 hover:underline">
              View All Vehicles &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(inventorySpotlight && inventorySpotlight.length > 0 ? inventorySpotlight : [
              { id: "1", title: "Toyota Land Cruiser 300 VXR", price: 18500000, category: "Luxury SUV", stock: 2 },
              { id: "2", title: "Mercedes-Benz GLE 450 AMG", price: 14200000, category: "Executive SUV", stock: 1 },
              { id: "3", title: "Range Rover Sport Dynamic", price: 21000000, category: "Luxury All-Terrain", stock: 3 },
            ]).map((v) => (
              <div key={v.id} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white text-sm">{v.title}</p>
                  <p className="text-slate-400">{v.category} &bull; {v.stock} in stock</p>
                </div>
                <span className="font-extrabold text-blue-600 dark:text-blue-400 text-sm">
                  KES {v.price.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Recent Buyer Inquiries</h3>
          <div className="space-y-3">
            {(recentInquiries && recentInquiries.length > 0 ? recentInquiries : [
              { id: "q1", buyer: "Harrison Mwangi", interest: "Requested trade-in appraisal on Prado TX", time: "10m ago" },
              { id: "q2", buyer: "Beatrice Wanjiku", interest: "Inquired about asset financing options", time: "1h ago" },
            ]).map((inq) => (
              <div key={inq.id} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 text-xs space-y-1">
                <div className="flex justify-between font-bold">
                  <span className="text-slate-900 dark:text-white">{inq.buyer}</span>
                  <span className="text-slate-400 text-[10px]">{inq.time}</span>
                </div>
                <p className="text-slate-500 dark:text-slate-400">{inq.interest}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
