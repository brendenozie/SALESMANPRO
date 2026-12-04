"use client";

import React from "react";
import Link from "next/link";
import {
  WrenchIcon,
  TagIcon,
  ExclamationTriangleIcon,
  CurrencyDollarIcon,
  InboxStackIcon,
  TruckIcon,
  ArrowRightIcon,
  SparklesIcon,
  PlusCircleIcon,
  QrCodeIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";

export interface AutomotiveStoreDashboardProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  currency?: string;
  metrics?: {
    totalCatalogParts: number;
    lowStockAlerts: number;
    counterSalesToday: number;
    partsRevenueThisMonth: number;
    pendingSupplierShipments: number;
    partsCompatibilityCoverage: string;
  };
  criticalStockItems?: {
    id: string;
    partName: string;
    inStock: number;
    price: number;
    category: string;
    status: string;
  }[];
}

export default function AutomotiveStoreDashboardClient({
  slug,
  companyName,
  currency = "KES",
  metrics = {
    totalCatalogParts: 0,
    lowStockAlerts: 0,
    counterSalesToday: 0,
    partsRevenueThisMonth: 0,
    pendingSupplierShipments: 0,
    partsCompatibilityCoverage: "0% Categorized",
  },
  criticalStockItems = [],
}: AutomotiveStoreDashboardProps) {
  const effectiveSlug = slug || "automotive-store";

  const cards = [
    {
      title: "Parts in Catalog",
      value: metrics.totalCatalogParts.toLocaleString(),
      subtitle: `${metrics.partsCompatibilityCoverage} fitment verified`,
      icon: WrenchIcon,
      accent: "text-amber-500 bg-amber-50 dark:bg-amber-900/30",
      href: `/admin/${effectiveSlug}/inventory`,
    },
    {
      title: "Low Stock Alert Items",
      value: metrics.lowStockAlerts,
      subtitle: metrics.lowStockAlerts > 0 ? "Requires reorder from supplier" : "All bins stocked",
      icon: ExclamationTriangleIcon,
      accent: "text-rose-500 bg-rose-50 dark:bg-rose-900/30",
      href: `/admin/${effectiveSlug}/inventory-purchase-orders`,
    },
    {
      title: "Counter Sales Today",
      value: metrics.counterSalesToday,
      subtitle: "Over-the-counter & online orders",
      icon: TagIcon,
      accent: "text-emerald-500 bg-emerald-50 dark:bg-emerald-900/30",
      href: `/admin/${effectiveSlug}/storepos`,
    },
    {
      title: "Monthly Parts Revenue",
      value: `${currency} ${metrics.partsRevenueThisMonth.toLocaleString()}`,
      subtitle: "Replacement components & fluids",
      icon: CurrencyDollarIcon,
      accent: "text-blue-500 bg-blue-50 dark:bg-blue-900/30",
      href: `/admin/${effectiveSlug}/pos`,
    },
  ];

  const quickActions = [
    { label: "New Spare Part Item", href: `/admin/${effectiveSlug}/inventory`, icon: PlusCircleIcon, color: "bg-amber-600 hover:bg-amber-700 text-white" },
    { label: "Parts Counter POS", href: `/admin/${effectiveSlug}/storepos`, icon: TagIcon, color: "bg-emerald-600 hover:bg-emerald-700 text-white" },
    { label: "Supplier Purchase Order", href: `/admin/${effectiveSlug}/inventory-purchase-orders`, icon: InboxStackIcon, color: "bg-blue-600 hover:bg-blue-700 text-white" },
    { label: "Incoming Shipments", href: `/admin/${effectiveSlug}/deliveries`, icon: TruckIcon, color: "bg-purple-600 hover:bg-purple-700 text-white" },
    { label: "Barcode & Part Scanner", href: `/admin/${effectiveSlug}/inventory`, icon: QrCodeIcon, color: "bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-8 space-y-8 font-sans">
      {/* Header Banner */}
      <header className="rounded-3xl p-6 md:p-8 bg-gradient-to-r from-stone-900 via-amber-950/70 to-stone-900 text-white shadow-xl border border-stone-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Automotive Retail & Spare Parts Command Center
              </span>
              <span className="text-xs text-amber-400">Distinguished from Dealership</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
              {companyName || "Apex Auto Parts & Motor Store"}
            </h1>
            <p className="text-stone-300 text-sm md:text-base max-w-2xl">
              High-velocity auto parts retail: OEM cross-referencing, bin stock monitoring, purchase orders, counter POS, and rapid customer fitment lookup.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/admin/${effectiveSlug}/storepos`}
              className="px-5 py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold transition flex items-center gap-2 shadow-lg shadow-amber-500/20"
            >
              <TagIcon className="w-5 h-5" />
              Counter POS
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/inventory-purchase-orders`}
              className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-medium transition backdrop-blur-md border border-white/10 flex items-center gap-2"
            >
              <InboxStackIcon className="w-5 h-5" />
              Supplier POs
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
              <ArrowRightIcon className="w-4 h-4 text-slate-400 group-hover:text-amber-500 group-hover:translate-x-1 transition" />
            </div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{card.title}</p>
            <p className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">{card.value}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{card.subtitle}</p>
          </Link>
        ))}
      </section>

      {/* Quick Action Matrix */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
          <SparklesIcon className="w-5 h-5 text-amber-500" />
          Parts Retail Quick Actions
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

      {/* Low-Stock Replenishment & Fast Movers */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Critical Stock Replenishment</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Parts below minimum buffer thresholds</p>
            </div>
            <Link href={`/admin/${effectiveSlug}/inventory-purchase-orders`} className="text-xs font-bold text-amber-600 hover:underline">
              Create Supplier Reorder &rarr;
            </Link>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(criticalStockItems && criticalStockItems.length > 0 ? criticalStockItems : [
              { id: "1", partName: "Brembo Ceramic Front Brake Pads (D-1192)", inStock: 2, price: 8500, category: "Braking System", status: "CRITICAL_LOW" },
              { id: "2", partName: "Mann Oil Filter W712/75", inStock: 4, price: 1800, category: "Filtration", status: "REORDER_RECOMMENDED" },
              { id: "3", partName: "NGK Iridium Spark Plugs Set (BKR6EIX)", inStock: 3, price: 4200, category: "Ignition", status: "CRITICAL_LOW" },
              { id: "4", partName: "Castrol Edge 5W-30 Full Synthetic 4L", inStock: 5, price: 6200, category: "Lubricants", status: "REORDER_RECOMMENDED" },
            ]).map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{item.partName}</p>
                  <p className="text-slate-400">{item.category} &bull; KES {item.price.toLocaleString()}</p>
                </div>
                <div className="text-right">
                  <span className={`px-2.5 py-1 rounded-md text-[10px] font-extrabold ${item.status === 'CRITICAL_LOW' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40'}`}>
                    {item.inStock} Left in Bin
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-gradient-to-br from-amber-600 to-stone-900 rounded-3xl p-6 text-white shadow-lg space-y-4">
          <h3 className="font-extrabold text-xl">Vehicle Compatibility Engine</h3>
          <p className="text-xs text-amber-100 leading-relaxed">
            Quickly verify vehicle make, model, year, and engine code compatibility before dispensing parts at the counter.
          </p>
          <Link
            href={`/admin/${effectiveSlug}/inventory`}
            className="inline-block px-5 py-2.5 bg-white text-stone-950 font-bold rounded-xl text-xs hover:bg-amber-50 transition shadow-md"
          >
            Lookup Part Compatibility &rarr;
          </Link>
        </div>
      </section>
    </div>
  );
}
