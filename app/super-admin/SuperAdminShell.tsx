"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ShieldCheckIcon,
  AdjustmentsHorizontalIcon,
  BanknotesIcon,
  CpuChipIcon,
  CommandLineIcon,
  DocumentCheckIcon,
  MegaphoneIcon,
  GlobeAltIcon,
  EnvelopeIcon,
  ChartBarIcon,
  ArrowLeftOnRectangleIcon,
  BellAlertIcon,
  KeyIcon,
  SparklesIcon,
  TruckIcon,
  BuildingStorefrontIcon,
  ArrowLeftIcon,
  CloudIcon,
  ChatBubbleLeftRightIcon,
  FilmIcon,
  UserGroupIcon,
  CubeIcon,
  Bars3Icon,
  XMarkIcon,
  MagnifyingGlassIcon,
  ClockIcon,
} from "@heroicons/react/24/outline";
import { SalesmanProMascot } from "@/components/ai/mascot/SalesmanProMascot";

export type NavItemId =
  | "overview"
  | "store-quality"
  | "support"
  | "cloud-storage"
  | "stores"
  | "deliveries"
  | "mascot"
  | "integrations"
  | "notifications"
  | "payments"
  | "packages"
  | "trials"
  | "benefits"
  | "observability"
  | "ai-workforce"
  | "ai"
  | "etims"
  | "creative-studio"
  | "ads"
  | "seo"
  | "leads"
  | "email"
  | "email-management"
  | "route-access";

export type NavGroupKey = "operations" | "commerce" | "ai-infra" | "system";

export interface NavItemConfig {
  id: NavItemId;
  name: string;
  href: string;
  group: Exclude<NavGroupKey, "system">;
  keywords?: string;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: "overview", name: "Overview", href: "/super-admin", group: "operations", keywords: "dashboard home metrics" },
  { id: "store-quality", name: "Store Quality & QA", href: "/super-admin/store-quality", group: "operations", keywords: "audit review" },
  { id: "support", name: "SaaS Support & Desk", href: "/super-admin/support", group: "operations", keywords: "tickets helpdesk" },
  { id: "stores", name: "Store Showcase Approvals", href: "/super-admin/stores", group: "operations", keywords: "merchants verify" },
  { id: "deliveries", name: "Riders & Deliveries", href: "/super-admin/deliveries", group: "operations", keywords: "logistics dispatch" },
  { id: "notifications", name: "Notification Center", href: "/super-admin/notifications", group: "operations", keywords: "alerts push sms" },

  { id: "payments", name: "Payments Intelligence", href: "/super-admin/payments", group: "commerce", keywords: "mpesa card payouts" },
  { id: "packages", name: "Packages & Entitlements", href: "/super-admin/packages", group: "commerce", keywords: "plans billing tiers" },
  { id: "trials", name: "Store Trials & Policies", href: "/super-admin/trials", group: "commerce", keywords: "trial days free period onboarding" },
  { id: "benefits", name: "Grants & Benefits", href: "/super-admin/benefits", group: "commerce", keywords: "credits promos" },
  { id: "etims", name: "eTIMS Compliance", href: "/super-admin/etims", group: "commerce", keywords: "kra tax invoice" },
  { id: "creative-studio", name: "Creative Studio & Marketing", href: "/super-admin/creative-studio", group: "commerce", keywords: "video media" },
  { id: "ads", name: "Ads Network", href: "/super-admin/ads", group: "commerce", keywords: "campaigns sponsored" },
  { id: "seo", name: "SEO Operations", href: "/super-admin/seo", group: "commerce", keywords: "search indexing" },
  { id: "leads", name: "Leads & Acquisition CRM", href: "/super-admin/leads", group: "commerce", keywords: "sales pipeline" },
  { id: "email", name: "Email Platform", href: "/super-admin/email", group: "commerce", keywords: "campaigns smtp" },
  { id: "email-management", name: "Email Billing & Credits", href: "/super-admin/email-management", group: "commerce", keywords: "quota usage" },

  { id: "cloud-storage", name: "Cloud Asset Manager (S3)", href: "/super-admin/cloud-storage", group: "ai-infra", keywords: "buckets files media" },
  { id: "integrations", name: "Integrations & APIs", href: "/super-admin/integrations", group: "ai-infra", keywords: "webhooks keys" },
  { id: "observability", name: "System Observability", href: "/super-admin/observability", group: "ai-infra", keywords: "logs telemetry health" },
  { id: "ai-workforce", name: "AI Workforce", href: "/super-admin/ai-workforce", group: "ai-infra", keywords: "agents automation" },
  { id: "ai", name: "AI Studio & Models", href: "/super-admin/ai", group: "ai-infra", keywords: "llm prompts" },
  { id: "mascot", name: "Mascot & Agents", href: "/super-admin/mascot", group: "ai-infra", keywords: "salesmanpro assistant" },
];

const SYSTEM_ITEMS: { id: NavItemId; name: string; href: string; keywords?: string }[] = [
  {
    id: "route-access",
    name: "Route & Feature Access",
    href: "/super-admin/system/route-access",
    keywords: "permissions rbac flags",
  },
];

const GROUP_LABELS: Record<NavGroupKey, string> = {
  operations: "Operations & Trust",
  commerce: "Commerce & Growth",
  "ai-infra": "AI & Infrastructure",
  system: "System Management",
};

const NAV_ICONS: Record<NavItemId, React.ComponentType<{ className?: string }>> = {
  overview: ChartBarIcon,
  "store-quality": ShieldCheckIcon,
  support: ChatBubbleLeftRightIcon,
  "cloud-storage": CloudIcon,
  stores: BuildingStorefrontIcon,
  deliveries: TruckIcon,
  mascot: SparklesIcon,
  integrations: KeyIcon,
  notifications: BellAlertIcon,
  payments: BanknotesIcon,
  packages: CubeIcon,
  trials: ClockIcon,
  benefits: SparklesIcon,
  observability: CommandLineIcon,
  "ai-workforce": CpuChipIcon,
  ai: CpuChipIcon,
  etims: DocumentCheckIcon,
  "creative-studio": FilmIcon,
  ads: MegaphoneIcon,
  seo: GlobeAltIcon,
  leads: UserGroupIcon,
  email: EnvelopeIcon,
  "email-management": EnvelopeIcon,
  "route-access": AdjustmentsHorizontalIcon,
};

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/super-admin") {
    return pathname === "/super-admin";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

interface SuperAdminShellProps {
  children: React.ReactNode;
  user: {
    name?: string | null;
    email?: string | null;
    role: string;
  };
  restrictedPrefixes: string[];
}

export function SuperAdminShell({
  children,
  user,
  restrictedPrefixes,
}: SuperAdminShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");

  const isRestrictedForRole = (href: string) =>
    user.role !== "SUPER_ADMIN" &&
    restrictedPrefixes.some((prefix) => href === prefix || href.startsWith(`${prefix}/`));

  const filteredNav = useMemo(() => {
    const q = query.trim().toLowerCase();
    return NAV_ITEMS.filter((item) => {
      if (isRestrictedForRole(item.href)) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.href.toLowerCase().includes(q) ||
        (item.keywords && item.keywords.toLowerCase().includes(q))
      );
    });
  }, [query, user.role, restrictedPrefixes]);

  const filteredSystemNav = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SYSTEM_ITEMS.filter((item) => {
      if (isRestrictedForRole(item.href)) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.href.toLowerCase().includes(q) ||
        (item.keywords && item.keywords.toLowerCase().includes(q))
      );
    });
  }, [query, user.role, restrictedPrefixes]);

  const activePageTitle = useMemo(() => {
    const all = [...NAV_ITEMS, ...SYSTEM_ITEMS];
    const match = all.find((item) => isRouteActive(pathname, item.href));
    return match?.name ?? "Super Admin";
  }, [pathname]);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Escape key & body scroll lock when mobile drawer is open
  useEffect(() => {
    if (!mobileOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full justify-between">
      <div className="min-h-0 flex flex-col">
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 shadow-inner shrink-0">
              <ShieldCheckIcon className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <span className="block text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-500">
                Root Authority
              </span>
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight truncate">
                Super Admin
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="md:hidden p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Back to Stores */}
        <div className="mb-4">
          <Link
            href="/dashboards"
            className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-xs font-bold text-amber-700 dark:text-amber-400 transition-all group"
          >
            <ArrowLeftIcon className="h-4 w-4 text-amber-500 group-hover:-translate-x-0.5 transition-transform shrink-0" />
            <span className="truncate">My Stores &amp; Dashboards</span>
          </Link>
        </div>

        {/* Quick Search Filter */}
        <div className="relative mb-4">
          <MagnifyingGlassIcon className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter console routes..."
            aria-label="Filter console routes"
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-100/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 transition-all"
          />
        </div>

        {/* Grouped Navigation */}
        <nav
          aria-label="Super Admin Navigation"
          className="space-y-5 overflow-y-auto pr-1 flex-1 min-h-0 pb-2"
        >
          {(["operations", "commerce", "ai-infra"] as const).map((groupKey) => {
            const items = filteredNav.filter((item) => item.group === groupKey);
            if (items.length === 0) return null;

            return (
              <div key={groupKey} className="space-y-1">
                <p className="px-3 pb-1 text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">
                  {GROUP_LABELS[groupKey]}
                </p>
                {items.map((item) => {
                  const Icon = NAV_ICONS[item.id];
                  const active = isRouteActive(pathname, item.href);

                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                        active
                          ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 shadow-2xs"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 border border-transparent"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-slate-400 dark:text-slate-500"
                        }`}
                      />
                      <span className="truncate">{item.name}</span>
                    </Link>
                  );
                })}
              </div>
            );
          })}

          {filteredSystemNav.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-1">
              <p className="px-3 pb-1 text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-500">
                {GROUP_LABELS.system}
              </p>
              {filteredSystemNav.map((item) => {
                const Icon = NAV_ICONS[item.id];
                const active = isRouteActive(pathname, item.href);

                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                      active
                        ? "bg-amber-500/20 text-amber-900 dark:text-amber-200 border-amber-500/40"
                        : "text-amber-700 dark:text-amber-400 bg-amber-500/10 hover:bg-amber-500/15 border-amber-500/20"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span className="truncate">{item.name}</span>
                  </Link>
                );
              })}
            </div>
          )}

          {filteredNav.length === 0 && filteredSystemNav.length === 0 && (
            <div className="px-3 py-6 text-center text-xs text-slate-500">
              No routes match &ldquo;{query}&rdquo;.
            </div>
          )}
        </nav>
      </div>

      {/* Footer User Summary */}
      <div className="pt-4 border-t border-slate-200 dark:border-slate-800/80 mt-4 shrink-0">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <div className="min-w-0">
            <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
              {user.name || user.email}
            </p>
            <p className="text-[10px] uppercase font-black tracking-wider text-amber-600 dark:text-amber-500">
              {user.role}
            </p>
          </div>
          <Link
            href="/api/auth/signout"
            className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 transition-colors shrink-0"
            title="Sign Out"
            aria-label="Sign Out"
          >
            <ArrowLeftOnRectangleIcon className="h-5 w-5" />
          </Link>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col md:flex-row font-sans transition-colors duration-200">
      {/* Mobile & Tablet Sticky Top Bar */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between gap-3 px-4 py-3 bg-white/90 dark:bg-slate-900/95 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            className="p-2 -ml-1 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Bars3Icon className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <span className="block text-[9px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-500">
              Super Admin
            </span>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {activePageTitle}
            </h1>
          </div>
        </div>

        <Link
          href="/dashboards"
          className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 shrink-0"
        >
          Stores
        </Link>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-80 max-w-[85vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-5 shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Desktop Sticky Sidebar */}
      <aside className="hidden md:flex md:w-72 lg:w-80 md:sticky md:top-0 md:h-screen bg-white/85 dark:bg-slate-900/90 border-r border-slate-200 dark:border-slate-800 p-5 lg:p-6 flex-col shrink-0 backdrop-blur-xl">
        {renderSidebarContent()}
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 overflow-x-clip bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8 xl:p-10 transition-colors">
        <div className="max-w-[1600px] mx-auto w-full">{children}</div>
      </main>

      <SalesmanProMascot companyId="platform" />
    </div>
  );
}