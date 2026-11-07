"use client";

import React from "react";
import Link from "next/link";
import {
  BuildingOffice2Icon,
  HomeModernIcon,
  KeyIcon,
  WrenchScrewdriverIcon,
  CurrencyDollarIcon,
  UserGroupIcon,
  ExclamationCircleIcon,
  CheckCircleIcon,
  ArrowRightIcon,
  DocumentTextIcon,
  PlusCircleIcon,
  ClipboardDocumentCheckIcon,
} from "@heroicons/react/24/outline";

export interface PropertyManagementDashboardProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  metrics?: {
    managedProperties: number;
    totalBlocks: number;
    totalUnits: number;
    occupiedUnits: number;
    vacantUnits: number;
    occupancyRate: number;
    activeTenants: number;
    openMaintenanceRequests: number;
    rentCollectedThisMonth: number;
  };
  maintenanceQueue?: {
    id: string;
    title: string;
    description: string;
    priority: string;
    status: string;
    date: string;
  }[];
  recentTenants?: {
    id: string;
    name: string;
    phone: string;
    email: string;
    status: string;
  }[];
}

export default function PropertyManagementDashboardClient({
  slug,
  companyName,
  metrics = {
    managedProperties: 8,
    totalBlocks: 14,
    totalUnits: 120,
    occupiedUnits: 112,
    vacantUnits: 8,
    occupancyRate: 93,
    activeTenants: 108,
    openMaintenanceRequests: 4,
    rentCollectedThisMonth: 1840000,
  },
  maintenanceQueue = [],
  recentTenants = [],
}: PropertyManagementDashboardProps) {
  const effectiveSlug = slug || "property-management";

  const cards = [
    {
      title: "Portfolio Units & Occupancy",
      value: `${metrics.occupiedUnits} / ${metrics.totalUnits}`,
      subtitle: `${metrics.occupancyRate}% occupancy (${metrics.vacantUnits} vacant)`,
      icon: HomeModernIcon,
      accent: "text-blue-500 bg-blue-50 dark:bg-blue-900/30",
      href: `/admin/${effectiveSlug}/property-rooms`,
    },
    {
      title: "Active Tenants",
      value: metrics.activeTenants,
      subtitle: "Lease agreements active",
      icon: UserGroupIcon,
      accent: "text-emerald-500 bg-emerald-50 dark:bg-emerald-900/30",
      href: `/admin/${effectiveSlug}/property-residents`,
    },
    {
      title: "Maintenance Work Orders",
      value: metrics.openMaintenanceRequests,
      subtitle: metrics.openMaintenanceRequests > 0 ? "Requires technician dispatch" : "All requests resolved",
      icon: WrenchScrewdriverIcon,
      accent: "text-amber-500 bg-amber-50 dark:bg-amber-900/30",
      href: `/admin/${effectiveSlug}/property-maintenance-requests`,
    },
    {
      title: "Rent Collected (MTD)",
      value: `KES ${metrics.rentCollectedThisMonth.toLocaleString()}`,
      subtitle: "Gross collected collections",
      icon: CurrencyDollarIcon,
      accent: "text-purple-500 bg-purple-50 dark:bg-purple-900/30",
      href: `/admin/${effectiveSlug}/property-fee-management`,
    },
  ];

  const quickActions = [
    { label: "Register Unit / Room", href: `/admin/${effectiveSlug}/property-rooms`, icon: PlusCircleIcon, color: "bg-blue-600 hover:bg-blue-700 text-white" },
    { label: "New Tenant Onboarding", href: `/admin/${effectiveSlug}/property-residents`, icon: KeyIcon, color: "bg-emerald-600 hover:bg-emerald-700 text-white" },
    { label: "Create Maintenance Ticket", href: `/admin/${effectiveSlug}/property-maintenance-requests`, icon: WrenchScrewdriverIcon, color: "bg-amber-600 hover:bg-amber-700 text-white" },
    { label: "Collect Rent / Invoicing", href: `/admin/${effectiveSlug}/property-fee-management`, icon: CurrencyDollarIcon, color: "bg-purple-600 hover:bg-purple-700 text-white" },
    { label: "Property Inspection Logs", href: `/admin/${effectiveSlug}/property-reports`, icon: ClipboardDocumentCheckIcon, color: "bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-8 space-y-8 font-sans">
      {/* Header Banner */}
      <header className="rounded-3xl p-6 md:p-8 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-xl border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-500/30">
                Property Management & Estate Operations Hub
              </span>
              <span className="text-xs text-slate-400">
                Distinct from Real Estate Brokerage
              </span>
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
              {companyName || "Haven Property Management Group"}
            </h1>
            <p className="text-slate-300 text-sm md:text-base max-w-2xl">
              End-to-end residential and commercial tenancy operations: lease management, rent rolls, tenant billing, work orders, and asset upkeep.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/admin/${effectiveSlug}/property-fee-management`}
              className="px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition flex items-center gap-2 shadow-lg shadow-blue-600/30"
            >
              <CurrencyDollarIcon className="w-5 h-5" />
              Rent Roll & Ledger
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/property-maintenance-requests`}
              className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-medium transition backdrop-blur-md border border-white/10 flex items-center gap-2"
            >
              <WrenchScrewdriverIcon className="w-5 h-5" />
              Maintenance Desk
            </Link>
          </div>
        </div>
      </header>

      {/* KPI Grid */}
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

      {/* Action Center */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
          <BuildingOffice2Icon className="w-5 h-5 text-blue-500" />
          Property Operations Actions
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

      {/* Operations Overview: Maintenance & Rent Roll */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Maintenance Queue */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Active Maintenance Work Orders</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Plumbing, electrical, structural, and tenant repair tickets</p>
            </div>
            <Link
              href={`/admin/${effectiveSlug}/property-maintenance-requests`}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              View All Work Orders &rarr;
            </Link>
          </div>

          {maintenanceQueue && maintenanceQueue.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {maintenanceQueue.map((item) => (
                <div key={item.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${item.priority === 'HIGH' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40' : 'bg-slate-100 text-slate-700 dark:bg-slate-800'}`}>
                        {item.priority}
                      </span>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</p>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.description}</p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">{item.date}</span>
                    <span className={`text-[11px] font-bold ${item.status === 'COMPLETED' ? 'text-emerald-500' : 'text-amber-500'}`}>
                      {item.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700">
              <CheckCircleIcon className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Zero Pending Maintenance Incidents</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">All managed units operational without reported defects.</p>
            </div>
          )}
        </div>

        {/* Lease Expiration & Tenancy Health */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <KeyIcon className="w-5 h-5 text-blue-500" />
            Occupancy Health
          </h3>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                <span>Occupancy Rate</span>
                <span>{metrics.occupancyRate}%</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                <div className="bg-blue-600 h-full rounded-full" style={{ width: `${metrics.occupancyRate}%` }} />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Total Units:</span>
                <span className="font-bold text-slate-900 dark:text-white">{metrics.totalUnits}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Occupied:</span>
                <span className="font-bold text-emerald-600">{metrics.occupiedUnits}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Vacant Ready for Lease:</span>
                <span className="font-bold text-amber-600">{metrics.vacantUnits}</span>
              </div>
            </div>

            <Link
              href={`/admin/${effectiveSlug}/property-rooms`}
              className="w-full block py-2.5 text-center bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition"
            >
              View Room & Unit Directory &rarr;
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
