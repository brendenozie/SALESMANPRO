"use client";

import React from "react";
import Link from "next/link";
import {
  ScissorsIcon,
  CalendarDaysIcon,
  UsersIcon,
  ClockIcon,
  CurrencyDollarIcon,
  SparklesIcon,
  CheckCircleIcon,
  ArrowRightIcon,
  ShoppingBagIcon,
  UserPlusIcon,
  TicketIcon,
} from "@heroicons/react/24/outline";

export interface BarbershopDashboardProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  metrics?: {
    todayAppointments: number;
    confirmedToday: number;
    inChairNow: number;
    activeBarbers: number;
    availableChairs: number;
    groomingServices: number;
    retailProductsCount: number;
    dailyRevenue: number;
  };
  queue?: {
    id: string;
    ticketNumber: string;
    clientName: string;
    service: string;
    time: string;
    status: string;
  }[];
  charts?: {
    weeklyFootfall?: { name: string; appointments: number }[];
  };
}

export default function BarbershopDashboardClient({
  slug,
  companyName,
  metrics = {
    todayAppointments: 18,
    confirmedToday: 14,
    inChairNow: 3,
    activeBarbers: 4,
    availableChairs: 3,
    groomingServices: 12,
    retailProductsCount: 24,
    dailyRevenue: 28500,
  },
  queue = [],
  charts,
}: BarbershopDashboardProps) {
  const effectiveSlug = slug || "barbershop";

  const cards = [
    {
      title: "Today's Appointments",
      value: metrics.todayAppointments,
      subtitle: `${metrics.confirmedToday} confirmed`,
      icon: CalendarDaysIcon,
      accent: "from-amber-500 to-amber-700 text-amber-500",
      href: `/admin/${effectiveSlug}/appointments`,
    },
    {
      title: "Chairs In Service",
      value: `${metrics.inChairNow} / ${metrics.inChairNow + metrics.availableChairs}`,
      subtitle: `${metrics.availableChairs} chairs available`,
      icon: ScissorsIcon,
      accent: "from-emerald-500 to-emerald-700 text-emerald-500",
      href: `/admin/${effectiveSlug}/services`,
    },
    {
      title: "Active Barbers on Shift",
      value: metrics.activeBarbers,
      subtitle: "Full rotation active",
      icon: UsersIcon,
      accent: "from-blue-500 to-blue-700 text-blue-500",
      href: `/admin/${effectiveSlug}/staff-members`,
    },
    {
      title: "Daily Grooming Revenue",
      value: `KES ${metrics.dailyRevenue.toLocaleString()}`,
      subtitle: "Services & retail grooming sales",
      icon: CurrencyDollarIcon,
      accent: "from-purple-500 to-purple-700 text-purple-500",
      href: `/admin/${effectiveSlug}/service-pos`,
    },
  ];

  const quickActions = [
    { label: "Book Appointment", href: `/admin/${effectiveSlug}/appointments`, icon: CalendarDaysIcon, color: "bg-amber-600 hover:bg-amber-700 text-white" },
    { label: "Launch Barber POS", href: `/admin/${effectiveSlug}/service-pos`, icon: TicketIcon, color: "bg-emerald-600 hover:bg-emerald-700 text-white" },
    { label: "Add Walk-In Client", href: `/admin/${effectiveSlug}/clients`, icon: UserPlusIcon, color: "bg-blue-600 hover:bg-blue-700 text-white" },
    { label: "Manage Services & Pricing", href: `/admin/${effectiveSlug}/services`, icon: ScissorsIcon, color: "bg-purple-600 hover:bg-purple-700 text-white" },
    { label: "Pomades & Grooming Retail", href: `/admin/${effectiveSlug}/inventory`, icon: ShoppingBagIcon, color: "bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-700" },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-8 space-y-8 font-sans">
      {/* Header Banner */}
      <header className="rounded-3xl p-6 md:p-8 bg-gradient-to-r from-stone-900 via-neutral-900 to-amber-950 text-white shadow-xl border border-stone-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Gentlemen Barbershop & Grooming Command Center
              </span>
              <span className="flex items-center gap-1.5 text-xs text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Salon Chairs Live
              </span>
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
              {companyName || "Crown & Blade Artisan Barbershop"}
            </h1>
            <p className="text-stone-300 text-sm md:text-base max-w-2xl">
              Real-time chair scheduling, queue status, walk-in intake, master stylist rotas, and executive grooming POS.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/admin/${effectiveSlug}/service-pos`}
              className="px-5 py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold transition flex items-center gap-2 shadow-lg shadow-amber-500/20"
            >
              <TicketIcon className="w-5 h-5" />
              Barber POS Register
            </Link>
            <Link
              href={`/admin/${effectiveSlug}/appointments`}
              className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-medium transition backdrop-blur-md border border-white/10 flex items-center gap-2"
            >
              <CalendarDaysIcon className="w-5 h-5" />
              Calendar View
            </Link>
          </div>
        </div>
      </header>

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="group relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:shadow-xl transition-all hover:-translate-y-0.5"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 group-hover:scale-110 transition ${card.accent}`}>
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

      {/* Action Center */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
          <SparklesIcon className="w-5 h-5 text-amber-500" />
          Grooming Quick Actions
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

      {/* Operational Queue & Chair Pipeline */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Waiting Room & Chair Queue */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Active Queue & Scheduled Appointments</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Today&apos;s chronological client schedule</p>
            </div>
            <Link
              href={`/admin/${effectiveSlug}/appointments`}
              className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
            >
              Manage Appointments &rarr;
            </Link>
          </div>

          {queue && queue.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {queue.map((item) => (
                <div key={item.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
                      {item.ticketNumber}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{item.clientName}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{item.service}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      <ClockIcon className="w-3.5 h-3.5 text-slate-400" />
                      {item.time}
                    </span>
                    <span className={`block text-[11px] font-bold ${item.status === 'CONFIRMED' ? 'text-emerald-500' : 'text-amber-500'}`}>
                      {item.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700">
              <CheckCircleIcon className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Queue is Clear</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">All appointments completed or ready for next walk-in.</p>
              <Link
                href={`/admin/${effectiveSlug}/appointments`}
                className="mt-4 inline-block px-4 py-2 text-xs font-bold bg-amber-500 text-stone-950 rounded-xl"
              >
                Add Next Booking
              </Link>
            </div>
          )}
        </div>

        {/* Chair Roster & Retail Spotlight */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ScissorsIcon className="w-5 h-5 text-amber-500" />
              Chair Station Status
            </h3>
            <div className="space-y-3">
              {[
                { station: "Station 1 - Master Barber", barber: "James M.", status: "IN_CHAIR", client: "David K." },
                { station: "Station 2 - Senior Stylist", barber: "Kevin O.", status: "IN_CHAIR", client: "Brian N." },
                { station: "Station 3 - Beard Specialist", barber: "Alex T.", status: "AVAILABLE", client: "Walk-In Ready" },
                { station: "Station 4 - VIP Suite", barber: "Samson W.", status: "AVAILABLE", client: "Reserved (14:30)" },
              ].map((st, i) => (
                <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs">
                  <div>
                    <p className="font-bold text-slate-800 dark:text-slate-200">{st.station}</p>
                    <p className="text-slate-500 dark:text-slate-400">{st.barber} &bull; {st.client}</p>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${st.status === 'IN_CHAIR' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'}`}>
                    {st.status === 'IN_CHAIR' ? 'Occupied' : 'Open'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-gradient-to-br from-amber-500 to-amber-700 rounded-3xl p-6 text-stone-950 shadow-md">
            <h3 className="font-extrabold text-lg">Product Retail Counter</h3>
            <p className="text-xs text-amber-950 font-medium mt-1">
              Boost your ticket average by pairing grooming services with styling wax, beard oils, and aftershave balm.
            </p>
            <Link
              href={`/admin/${effectiveSlug}/inventory`}
              className="mt-4 inline-block px-4 py-2 bg-stone-950 text-white rounded-xl text-xs font-bold hover:bg-stone-900 transition"
            >
              Manage Retail Inventory &rarr;
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
