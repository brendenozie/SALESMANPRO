"use client";

import React, { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BanknotesIcon,
  CommandLineIcon,
  CpuChipIcon,
  DocumentCheckIcon,
  MegaphoneIcon,
  GlobeAltIcon,
  EnvelopeIcon,
  BuildingStorefrontIcon,
  UsersIcon,
  ShoppingBagIcon,
  ArrowRightIcon,
  SparklesIcon,
  AdjustmentsHorizontalIcon,
  MagnifyingGlassIcon,
  ArrowPathIcon,
  ArrowTrendingUpIcon,
  ArrowTrendingDownIcon,
  CheckBadgeIcon,
  ClockIcon,
  ArrowUpRightIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/outline";

export type PortalIconId =
  | "payments"
  | "observability"
  | "ai-workforce"
  | "ai"
  | "etims"
  | "ads"
  | "seo"
  | "email"
  | "route-access"
  | "stores"
  | "store-quality"
  | "deliveries";

export type PortalCategory = "all" | "commerce" | "ai-infra" | "compliance";

export interface PortalItem {
  id: PortalIconId;
  title: string;
  description: string;
  href: string;
  category: Exclude<PortalCategory, "all">;
  badge?: string;
  accent: {
    iconWrap: string;
    hoverBorder: string;
    glow: string;
  };
}

export interface RecentCompanyItem {
  id: string;
  name: string;
  slug: string | null;
  category: string | null;
  createdAt: string;
}

export interface OverviewMetrics {
  platformGMV: number;
  gmvDeltaPct: number;
  totalCompanies: number;
  newCompanies7d: number;
  totalUsers: number;
  newUsers7d: number;
  totalOrders: number;
  orders7d: number;
  pendingOrders: number;
  lastSyncedAt: string;
}

const PORTAL_ICONS: Record<PortalIconId, React.ComponentType<{ className?: string }>> = {
  payments: BanknotesIcon,
  observability: CommandLineIcon,
  "ai-workforce": CpuChipIcon,
  ai: SparklesIcon,
  etims: DocumentCheckIcon,
  ads: MegaphoneIcon,
  seo: GlobeAltIcon,
  email: EnvelopeIcon,
  "route-access": AdjustmentsHorizontalIcon,
  stores: BuildingStorefrontIcon,
  "store-quality": CheckBadgeIcon,
  deliveries: ShoppingBagIcon,
};

const CATEGORY_TABS: { key: PortalCategory; label: string }[] = [
  { key: "all", label: "All Subsystems" },
  { key: "commerce", label: "Commerce & Growth" },
  { key: "ai-infra", label: "AI & Infrastructure" },
  { key: "compliance", label: "Tax & Governance" },
];

function formatCompactNumber(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 10_000) return `${(num / 1_000).toFixed(1)}K`;
  return Math.round(num).toLocaleString();
}

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Recently";
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

interface SuperAdminOverviewClientProps {
  metrics: OverviewMetrics;
  portals: PortalItem[];
  recentCompanies: RecentCompanyItem[];
  userRole: string;
}

export function SuperAdminOverviewClient({
  metrics,
  portals,
  recentCompanies,
  userRole,
}: SuperAdminOverviewClientProps) {
  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();
  const [portalQuery, setPortalQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<PortalCategory>("all");
  const [companyQuery, setCompanyQuery] = useState("");

  const handleRefresh = () => {
    startTransition(() => {
      router.refresh();
    });
  };

  const filteredPortals = useMemo(() => {
    const q = portalQuery.trim().toLowerCase();
    return portals.filter((portal) => {
      const matchesCategory = activeCategory === "all" || portal.category === activeCategory;
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        portal.title.toLowerCase().includes(q) ||
        portal.description.toLowerCase().includes(q) ||
        (portal.badge && portal.badge.toLowerCase().includes(q))
      );
    });
  }, [portals, portalQuery, activeCategory]);

  const filteredCompanies = useMemo(() => {
    const q = companyQuery.trim().toLowerCase();
    if (!q) return recentCompanies;
    return recentCompanies.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.slug && c.slug.toLowerCase().includes(q)) ||
        (c.category && c.category.toLowerCase().includes(q)),
    );
  }, [recentCompanies, companyQuery]);

  const kpiCards = [
    {
      label: "Gross Platform GMV",
      value: `$${formatCompactNumber(metrics.platformGMV)}`,
      exactValue: `$${Math.round(metrics.platformGMV).toLocaleString()}`,
      deltaLabel: `${metrics.gmvDeltaPct >= 0 ? "+" : ""}${metrics.gmvDeltaPct.toFixed(1)}% vs 7d`,
      positive: metrics.gmvDeltaPct >= 0,
      href: "/super-admin/payments",
      icon: BanknotesIcon,
      iconClasses:
        "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200/80 dark:border-emerald-500/20",
      cardGlow: "hover:border-emerald-500/40",
    },
    {
      label: "Tenant Companies",
      value: metrics.totalCompanies.toLocaleString(),
      exactValue: `${metrics.totalCompanies.toLocaleString()} provisioned`,
      deltaLabel: `+${metrics.newCompanies7d} this week`,
      positive: true,
      href: "/super-admin/stores",
      icon: BuildingStorefrontIcon,
      iconClasses:
        "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border-indigo-200/80 dark:border-indigo-500/20",
      cardGlow: "hover:border-indigo-500/40",
    },
    {
      label: "Registered Users",
      value: metrics.totalUsers.toLocaleString(),
      exactValue: `${metrics.totalUsers.toLocaleString()} accounts`,
      deltaLabel: `+${metrics.newUsers7d} this week`,
      positive: true,
      href: "/super-admin/leads",
      icon: UsersIcon,
      iconClasses:
        "text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10 border-sky-200/80 dark:border-sky-500/20",
      cardGlow: "hover:border-sky-500/40",
    },
    {
      label: "Platform Orders",
      value: metrics.totalOrders.toLocaleString(),
      exactValue: `${metrics.orders7d.toLocaleString()} orders in 7d`,
      deltaLabel: `${metrics.pendingOrders} active in queue`,
      positive: true,
      href: "/super-admin/deliveries",
      icon: ShoppingBagIcon,
      iconClasses:
        "text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-500/10 border-purple-200/80 dark:border-purple-500/20",
      cardGlow: "hover:border-purple-500/40",
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-8 sm:space-y-10 pb-8">
      {/* Hero Command Header */}
      <header className="relative overflow-hidden rounded-3xl bg-white dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-800 p-6 sm:p-8 shadow-sm">
        {/* Subtle Ambient Accent */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-amber-500/10 dark:bg-amber-500/10 blur-3xl"
        />

        <div className="relative flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                Global Cluster Active
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold uppercase tracking-wider">
                {userRole}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-900 dark:text-white">
              Platform Operations Center
            </h1>
            <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm font-medium leading-relaxed">
              Cross-tenant telemetry, multi-gateway payment splits, AI workforce orchestration, and root governance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700/80 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 text-xs font-bold transition-all disabled:opacity-60 cursor-pointer"
            >
              <ArrowPathIcon className={`h-4 w-4 ${isRefreshing ? "animate-spin text-amber-500" : ""}`} />
              <span>{isRefreshing ? "Syncing..." : "Sync Telemetry"}</span>
            </button>

            <Link
              href="/super-admin/stores"
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black transition-all shadow-xs"
            >
              <BuildingStorefrontIcon className="h-4 w-4" />
              <span>Manage Tenants</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Global Vital Metrics */}
      <section aria-label="Global Vital Metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
          {kpiCards.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Link
                key={kpi.label}
                href={kpi.href}
                title={kpi.exactValue}
                className={`group relative p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900/85 border border-slate-200/90 dark:border-slate-800 ${kpi.cardGlow} shadow-lg shadow-slate-200/40 dark:shadow-none hover:-translate-y-0.5 transition-all flex flex-col justify-between`}
              >
                <div className="flex justify-between items-start gap-3">
                  <div>
                    <p className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 tracking-wider">
                      {kpi.label}
                    </p>
                    <p className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mt-1.5 tracking-tight">
                      {kpi.value}
                    </p>
                  </div>
                  <div className={`p-3 rounded-2xl border shrink-0 ${kpi.iconClasses}`}>
                    <Icon className="h-6 w-6" />
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                      kpi.positive
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {kpi.positive ? (
                      <ArrowTrendingUpIcon className="h-3.5 w-3.5" />
                    ) : (
                      <ArrowTrendingDownIcon className="h-3.5 w-3.5" />
                    )}
                    {kpi.deltaLabel}
                  </span>

                  <span className="inline-flex items-center text-[11px] font-bold text-slate-400 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                    Inspect
                    <ArrowUpRightIcon className="h-3.5 w-3.5 ml-0.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Operational Subsystems */}
      <section aria-label="Operational Subsystems" className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <Squares2X2Icon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                Operational Subsystems
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Showing {filteredPortals.length} of {portals.length} authorized command portals
              </p>
            </div>
          </div>

          {/* Search Input */}
          <div className="relative w-full md:w-72">
            <MagnifyingGlassIcon className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={portalQuery}
              onChange={(e) => setPortalQuery(e.target.value)}
              placeholder="Filter portals (e.g., eTIMS, M-Pesa)..."
              aria-label="Filter operational subsystems"
              className="w-full pl-10 pr-4 py-2.5 text-xs font-medium rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 transition-all"
            />
          </div>
        </div>

        {/* Category Filter Pills (Scrollable on Mobile) */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {CATEGORY_TABS.map((tab) => {
            const active = activeCategory === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveCategory(tab.key)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? "bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 shadow-xs"
                    : "bg-white dark:bg-slate-900/70 text-slate-600 dark:text-slate-400 border border-slate-200/90 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Subsystem Cards Grid */}
        {filteredPortals.length === 0 ? (
          <div className="p-10 rounded-3xl bg-white dark:bg-slate-900/60 border border-dashed border-slate-300 dark:border-slate-800 text-center space-y-2">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              No matching subsystems found
            </p>
            <p className="text-xs text-slate-500">
              Try clearing your search filter or switching subsystem categories.
            </p>
            <button
              type="button"
              onClick={() => {
                setPortalQuery("");
                setActiveCategory("all");
              }}
              className="mt-2 inline-flex items-center px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {filteredPortals.map((portal) => {
              const Icon = PORTAL_ICONS[portal.id];
              return (
                <Link
                  key={portal.id}
                  href={portal.href}
                  className={`group p-6 rounded-3xl bg-white dark:bg-slate-900/75 hover:bg-slate-50/90 dark:hover:bg-slate-900 border border-slate-200/90 dark:border-slate-800 ${portal.accent.hoverBorder} hover:-translate-y-0.5 transition-all flex flex-col justify-between shadow-sm dark:shadow-none`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-4">
                      <div
                        className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${portal.accent.iconWrap} shadow-2xs`}
                      >
                        <Icon className="h-6 w-6" />
                      </div>
                      {portal.badge && (
                        <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700">
                          {portal.badge}
                        </span>
                      )}
                    </div>

                    <h3 className="font-black text-slate-900 dark:text-white text-base group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                      {portal.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 line-clamp-2 leading-relaxed">
                      {portal.description}
                    </p>
                  </div>

                  <div className="mt-6 pt-3.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-bold text-slate-500 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                    <span>Access Console</span>
                    <ArrowRightIcon className="h-4 w-4 group-hover:translate-x-1 transition-transform text-amber-500" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Recently Provisioned Companies Feed */}
      <section
        aria-label="Recently Provisioned Companies"
        className="p-5 sm:p-6 lg:p-7 rounded-3xl bg-white dark:bg-slate-900/75 border border-slate-200/90 dark:border-slate-800 shadow-sm dark:shadow-none space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                Recently Provisioned Companies
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                Live Audit
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Latest merchant workspaces created across the platform
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 sm:w-56">
              <MagnifyingGlassIcon className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={companyQuery}
                onChange={(e) => setCompanyQuery(e.target.value)}
                placeholder="Search tenants..."
                aria-label="Search provisioned companies"
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>

            <Link
              href="/super-admin/stores"
              className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap"
            >
              View All
            </Link>
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {filteredCompanies.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              {companyQuery
                ? `No provisioned companies matching "${companyQuery}".`
                : "No companies provisioned yet."}
            </div>
          ) : (
            filteredCompanies.map((company) => {
              const initials = company.name
                .split(" ")
                .slice(0, 2)
                .map((word) => word[0]?.toUpperCase() || "")
                .join("") || "SP";

              return (
                <div
                  key={company.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 group hover:bg-slate-50/70 dark:hover:bg-slate-800/30 -mx-3 px-3 rounded-2xl transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-amber-500/20 to-indigo-500/20 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-xs font-black text-slate-800 dark:text-slate-100 shrink-0">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <p className="font-black text-slate-900 dark:text-white text-sm truncate">
                        {company.name}
                      </p>
                      <p className="text-xs text-slate-500 font-mono mt-0.5 truncate">
                        slug: {company.slug || company.id}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 pl-13 sm:pl-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700">
                      {company.category || "General"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 whitespace-nowrap">
                      <ClockIcon className="h-3.5 w-3.5 text-slate-400" />
                      {formatRelativeDate(company.createdAt)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}