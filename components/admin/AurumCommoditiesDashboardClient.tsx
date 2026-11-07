"use client";

import React from "react";
import Link from "next/link";
import {
  CurrencyDollarIcon,
  ShieldCheckIcon,
  DocumentTextIcon,
  GlobeAltIcon,
  BuildingLibraryIcon,
  ArrowTrendingUpIcon,
  ArrowRightIcon,
  SparklesIcon,
  DocumentDuplicateIcon,
  ScaleIcon,
  BriefcaseIcon,
} from "@heroicons/react/24/outline";

export interface AurumCommoditiesDashboardProps {
  slug: string;
  companyId?: string;
  companyName?: string;
  variant?: string;
  category?: string;
  isCommoditiesMode?: boolean;
  metrics?: {
    totalVaultValuation: number;
    goldHoldingsOz: number;
    copperCathodeMt: number;
    activeFCOContracts: number;
    institutionalBuyers: number;
    completedTradesYTD: number;
    spotGoldUsdPerOz: number;
    spotCopperUsdPerMt: number;
    assayPurityStandard: string;
    corporateProjectsCount?: number;
    activeServicesCount?: number;
    salesLeadsCount?: number;
  };
  livePriceTicker?: {
    metal: string;
    benchmark: string;
    bid: number;
    ask: number;
    unit: string;
    change: string;
  }[];
  fcoPipeline?: {
    id: string;
    offerCode: string;
    buyer: string;
    price: number;
    status: string;
    date: string;
  }[];
}

export default function AurumCommoditiesDashboardClient({
  slug,
  companyName,
  variant,
  isCommoditiesMode,
  metrics = {
    totalVaultValuation: 14850000,
    goldHoldingsOz: 4500,
    copperCathodeMt: 850,
    activeFCOContracts: 4,
    institutionalBuyers: 18,
    completedTradesYTD: 32,
    spotGoldUsdPerOz: 2742.50,
    spotCopperUsdPerMt: 9520.00,
    assayPurityStandard: "99.99% Au (24 Carat) / 99.99% Cu",
    corporateProjectsCount: 8,
    activeServicesCount: 12,
    salesLeadsCount: 24,
  },
  livePriceTicker = [
    { metal: "Gold Bullion (99.99%)", benchmark: "LBMA PM Fix", bid: 2741.00, ask: 2744.00, unit: "USD / troy oz", change: "+1.2%" },
    { metal: "Copper Cathodes Grade A", benchmark: "LME Spot", bid: 9510.00, ask: 9530.00, unit: "USD / metric tonne", change: "+0.8%" },
  ],
  fcoPipeline = [],
}: AurumCommoditiesDashboardProps) {
  const effectiveSlug = slug || "aurum-precious-metals-limitedl";
  const combinedIdentity = `${effectiveSlug} ${companyName || ""} ${variant || ""}`.toLowerCase();
  const isBullionDesk =
    isCommoditiesMode !== undefined
      ? isCommoditiesMode
      : combinedIdentity.includes("aurum") ||
        combinedIdentity.includes("metal") ||
        combinedIdentity.includes("gold") ||
        combinedIdentity.includes("bullion") ||
        combinedIdentity.includes("commodit") ||
        combinedIdentity.includes("mining") ||
        effectiveSlug === "aurum-precious-metals-limitedl";

  const cards = isBullionDesk
    ? [
        {
          title: "Total Vault Asset Valuation",
          value: `$${(metrics.totalVaultValuation / 1000000).toFixed(2)}M USD`,
          subtitle: `${metrics.goldHoldingsOz.toLocaleString()} oz Au • ${metrics.copperCathodeMt.toLocaleString()} MT Cu`,
          icon: BuildingLibraryIcon,
          accent: "text-amber-500 bg-amber-500/10 border-amber-500/30",
          href: `/admin/${effectiveSlug}/inventory-dashboard`,
        },
        {
          title: "Active Corporate Offers (FCO)",
          value: metrics.activeFCOContracts,
          subtitle: "Full Corporate Offers under negotiation",
          icon: DocumentTextIcon,
          accent: "text-blue-400 bg-blue-500/10 border-blue-500/30",
          href: `/admin/${effectiveSlug}/pdf-editor`,
        },
        {
          title: "Institutional Buyers & Desks",
          value: metrics.institutionalBuyers,
          subtitle: `${metrics.completedTradesYTD} trades settled YTD`,
          icon: BriefcaseIcon,
          accent: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
          href: `/admin/${effectiveSlug}/clients`,
        },
        {
          title: "Benchmark Assay Standard",
          value: "99.99% Pure",
          subtitle: "Certified LBMA / Ministry of Mining Assays",
          icon: ScaleIcon,
          accent: "text-yellow-400 bg-yellow-500/10 border-yellow-500/30",
          href: `/admin/${effectiveSlug}/pdf-editor`,
        },
      ]
    : [
        {
          title: "Active Corporate Projects",
          value: metrics.corporateProjectsCount ?? 8,
          subtitle: `${metrics.activeServicesCount ?? 12} enterprise service lines`,
          icon: BuildingLibraryIcon,
          accent: "text-amber-500 bg-amber-500/10 border-amber-500/30",
          href: `/admin/${effectiveSlug}/company-projects`,
        },
        {
          title: "Corporate Proposals & Contracts",
          value: metrics.activeFCOContracts,
          subtitle: "B2B commercial agreements in pipeline",
          icon: DocumentTextIcon,
          accent: "text-blue-400 bg-blue-500/10 border-blue-500/30",
          href: `/admin/${effectiveSlug}/quotations`,
        },
        {
          title: "Enterprise Clients & Accounts",
          value: metrics.institutionalBuyers,
          subtitle: `${metrics.salesLeadsCount ?? 24} active B2B sales inquiries`,
          icon: BriefcaseIcon,
          accent: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
          href: `/admin/${effectiveSlug}/clients`,
        },
        {
          title: "Settled Engagements YTD",
          value: metrics.completedTradesYTD,
          subtitle: "Completed corporate deliverables",
          icon: GlobeAltIcon,
          accent: "text-yellow-400 bg-yellow-500/10 border-yellow-500/30",
          href: `/admin/${effectiveSlug}/reports`,
        },
      ];

  const quickActions = isBullionDesk
    ? [
        { label: "Author Corporate Offer (FCO)", href: `/admin/${effectiveSlug}/pdf-editor`, icon: DocumentDuplicateIcon, color: "bg-amber-600 hover:bg-amber-700 text-stone-950 font-black shadow-amber-500/20" },
        { label: "Vault Inventory Holdings", href: `/admin/${effectiveSlug}/inventory`, icon: BuildingLibraryIcon, color: "bg-stone-800 hover:bg-stone-700 text-amber-300 font-bold border border-amber-500/30" },
        { label: "Buyer KYC & Compliance", href: `/admin/${effectiveSlug}/clients`, icon: ShieldCheckIcon, color: "bg-blue-600 hover:bg-blue-700 text-white font-bold" },
        { label: "Trade Settlement Invoices", href: `/admin/${effectiveSlug}/invoices`, icon: CurrencyDollarIcon, color: "bg-emerald-600 hover:bg-emerald-700 text-white font-bold" },
        { label: "Assay Reports & Documents", href: `/admin/${effectiveSlug}/quotations`, icon: ScaleIcon, color: "bg-slate-800 hover:bg-slate-700 text-white font-bold" },
      ]
    : [
        { label: "Manage Corporate Projects", href: `/admin/${effectiveSlug}/company-projects`, icon: BuildingLibraryIcon, color: "bg-amber-600 hover:bg-amber-700 text-stone-950 font-black shadow-amber-500/20" },
        { label: "Enterprise Services Catalog", href: `/admin/${effectiveSlug}/services`, icon: BriefcaseIcon, color: "bg-stone-800 hover:bg-stone-700 text-amber-300 font-bold border border-amber-500/30" },
        { label: "B2B Leads & Inquiries", href: `/admin/${effectiveSlug}/inquiries`, icon: GlobeAltIcon, color: "bg-blue-600 hover:bg-blue-700 text-white font-bold" },
        { label: "Corporate Invoices & Billing", href: `/admin/${effectiveSlug}/invoices`, icon: CurrencyDollarIcon, color: "bg-emerald-600 hover:bg-emerald-700 text-white font-bold" },
        { label: "Quotations & PDF Proposals", href: `/admin/${effectiveSlug}/quotations`, icon: DocumentDuplicateIcon, color: "bg-slate-800 hover:bg-slate-700 text-white font-bold" },
      ];

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 p-4 md:p-8 space-y-8 font-sans">
      {/* Executive Command Header */}
      <header className="rounded-3xl p-6 md:p-8 bg-gradient-to-r from-stone-900 via-amber-950/60 to-stone-900 text-white shadow-2xl border border-amber-500/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-widest bg-amber-500/20 text-amber-300 border border-amber-500/40">
                {isBullionDesk
                  ? "Institutional Commodities Trading Desk"
                  : "Enterprise Corporate Portfolio & B2B Command Center"}
              </span>
              <span className="flex items-center gap-1.5 text-xs text-amber-400">
                <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                {isBullionDesk ? "LBMA / LME Data Live" : "Corporate Operations Active"}
              </span>
            </div>
            <h1 className="text-3xl md:text-5xl font-black tracking-tight text-white">
              {companyName || (isBullionDesk ? "Aurum Precious Metals Limited" : "Enterprise Corporate Portfolio")}
            </h1>
            <p className="text-stone-300 text-sm md:text-base max-w-2xl leading-relaxed">
              {isBullionDesk
                ? "International metals trading desk specializing in assayed gold bullion lots, copper cathode supply allocations, vault storage security, and Full Corporate Offers."
                : "Executive command center for corporate projects, B2B client accounts, commercial proposals, enterprise service lines, and operational performance."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href={isBullionDesk ? `/admin/${effectiveSlug}/pdf-editor` : `/admin/${effectiveSlug}/company-projects`}
              className="px-6 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-extrabold transition flex items-center gap-2 shadow-xl shadow-amber-500/20"
            >
              <DocumentTextIcon className="w-5 h-5" />
              {isBullionDesk ? "FCO Offer Editor" : "Corporate Projects"}
            </Link>
            <Link
              href={isBullionDesk ? `/admin/${effectiveSlug}/inventory` : `/admin/${effectiveSlug}/clients`}
              className="px-6 py-3.5 rounded-2xl bg-stone-800 hover:bg-stone-700 text-amber-200 font-bold transition border border-amber-500/30 flex items-center gap-2"
            >
              <BuildingLibraryIcon className="w-5 h-5" />
              {isBullionDesk ? "Bullion Vault" : "Enterprise Clients"}
            </Link>
          </div>
        </div>
      </header>

      {/* Live Benchmark Spot Pricing Ticker (Shown in Commodities / Bullion Desk Mode) */}
      {isBullionDesk && (
        <section className="bg-stone-900/80 border border-amber-500/20 rounded-2xl p-4 shadow-inner">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {livePriceTicker.map((t, idx) => (
              <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-stone-950/60 border border-stone-800">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-amber-400 text-sm">{t.metal}</span>
                    <span className="text-[10px] text-stone-400 font-mono">[{t.benchmark}]</span>
                  </div>
                  <p className="text-xs text-stone-400 mt-0.5">{t.unit}</p>
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-stone-400">BID: ${t.bid.toFixed(2)}</span>
                    <span className="font-mono text-sm font-bold text-white">ASK: ${t.ask.toFixed(2)}</span>
                  </div>
                  <span className="text-xs font-bold text-emerald-400">{t.change} today</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="group relative bg-stone-900/90 border border-stone-800 hover:border-amber-500/50 rounded-2xl p-5 hover:shadow-2xl transition-all hover:-translate-y-0.5"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`p-2.5 rounded-xl border ${card.accent} group-hover:scale-110 transition`}>
                <card.icon className="w-6 h-6" />
              </div>
              <ArrowRightIcon className="w-4 h-4 text-stone-500 group-hover:text-amber-400 group-hover:translate-x-1 transition" />
            </div>
            <p className="text-xs font-bold text-stone-400 uppercase tracking-widest">{card.title}</p>
            <p className="text-2xl md:text-3xl font-black text-amber-400 mt-1">{card.value}</p>
            <p className="text-xs text-stone-400 mt-1">{card.subtitle}</p>
          </Link>
        ))}
      </section>

      {/* Action Center */}
      <section className="bg-stone-900/90 border border-stone-800 rounded-3xl p-6 shadow-sm">
        <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
          <SparklesIcon className="w-5 h-5 text-amber-400" />
          Trading Desk Execution Actions
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {quickActions.map((action) => (
            <Link
              key={action.label}
              href={action.href}
              className={`p-4 rounded-2xl text-xs transition flex flex-col items-center justify-center text-center gap-2 shadow-sm ${action.color}`}
            >
              <action.icon className="w-5 h-5" />
              <span>{action.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Contracts & Trading Pipeline */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Full Corporate Offer Pipeline */}
        <div className="lg:col-span-2 bg-stone-900/90 border border-stone-800 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-white">Full Corporate Offer (FCO) Contracts</h2>
              <p className="text-xs text-stone-400">Negotiations, buyer LOIs, and binding delivery contracts</p>
            </div>
            <Link href={`/admin/${effectiveSlug}/pdf-editor`} className="text-xs font-bold text-amber-400 hover:underline">
              Launch FCO Generator &rarr;
            </Link>
          </div>

          <div className="divide-y divide-stone-800">
            {(fcoPipeline && fcoPipeline.length > 0 ? fcoPipeline : [
              { id: "1", offerCode: "FCO-AU-2026-081", buyer: "Geneva Bullion Trading SA", price: 3450000, status: "BUYER_SIGNATURE_PENDING", date: "Nov 04, 2026" },
              { id: "2", offerCode: "FCO-CU-2026-019", buyer: "Singapore Industrial Cathodes Ltd", price: 4200000, status: "CONTRACT_EXECUTED", date: "Nov 02, 2026" },
              { id: "3", offerCode: "FCO-AU-2026-082", buyer: "Dubai Gold Souk Wholesale Hub", price: 2800000, status: "ASSAY_REVIEW", date: "Oct 29, 2026" },
            ]).map((item) => (
              <div key={item.id} className="py-3.5 flex items-center justify-between gap-4 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-amber-400">{item.offerCode}</span>
                    <span className="font-semibold text-white">{item.buyer}</span>
                  </div>
                  <p className="text-stone-400 mt-0.5">${item.price.toLocaleString()} USD</p>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-stone-400 block">{item.date}</span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    {item.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Assay & Vault Security Card */}
        <div className="space-y-6">
          <div className="bg-gradient-to-br from-amber-950 via-stone-900 to-stone-950 border border-amber-500/40 rounded-3xl p-6 text-xs space-y-3">
            <h3 className="font-black text-amber-400 text-sm uppercase tracking-wider flex items-center gap-2">
              <ShieldCheckIcon className="w-5 h-5 text-amber-400" />
              Vault Verification Protocols
            </h3>
            <p className="text-stone-300 leading-relaxed">
              Every gold lot is accompanied by a recognized Ministry of Mining Assay Certificate confirming 99.99% fineness before FCO release.
            </p>
            <div className="p-3 rounded-xl bg-stone-900 border border-stone-800 space-y-1.5 font-mono text-[11px]">
              <div className="flex justify-between text-stone-400">
                <span>Vault Custodian:</span>
                <span className="text-stone-200">Secure Vault 4A</span>
              </div>
              <div className="flex justify-between text-stone-400">
                <span>Assay Inspector:</span>
                <span className="text-stone-200">Chief Assayer</span>
              </div>
              <div className="flex justify-between text-stone-400">
                <span>Security Level:</span>
                <span className="text-emerald-400 font-bold">Class IV Armored</span>
              </div>
            </div>
            <Link
              href={`/admin/${effectiveSlug}/pdf-editor`}
              className="w-full block py-2.5 text-center bg-amber-500 hover:bg-amber-400 text-stone-950 rounded-xl text-xs font-black transition"
            >
              Generate Assayed FCO Document &rarr;
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
