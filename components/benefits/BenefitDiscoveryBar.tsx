"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  SparklesIcon,
  GiftIcon,
  AcademicCapIcon,
  TagIcon,
  CheckBadgeIcon,
} from "@heroicons/react/24/outline";

export type BenefitFilterKey =
  | "ALL"
  | "GRANTS"
  | "SPONSORED"
  | "FREE_OFFERS"
  | "DISCOUNTED";

interface BenefitDiscoveryBarProps {
  activeFilter: BenefitFilterKey;
  onSelectFilter: (filter: BenefitFilterKey) => void;
  slug?: string | null;
}

const FILTER_PILLS: Array<{
  key: BenefitFilterKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: "ALL", label: "All Listings", icon: SparklesIcon },
  { key: "GRANTS", label: "Grants Available", icon: GiftIcon },
  { key: "SPONSORED", label: "Sponsored", icon: CheckBadgeIcon },
  { key: "FREE_OFFERS", label: "Free Offers", icon: SparklesIcon },
  { key: "DISCOUNTED", label: "Discounted", icon: TagIcon },
];

export function BenefitDiscoveryBar({
  activeFilter,
  onSelectFilter,
  slug,
}: BenefitDiscoveryBarProps) {
  const pathname = usePathname() || "";
  const siteMatch = pathname.match(/^\/site\/([^/]+)/);
  const resolvedSlug = slug || (siteMatch ? siteMatch[1] : null);
  const basePrefix = resolvedSlug ? `/site/${resolvedSlug}/ghuba` : "/ghuba";

  return (
    <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-r from-emerald-50/90 via-teal-50/70 to-white dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-900 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
        {FILTER_PILLS.map(({ key, label, icon: Icon }) => {
          const selected = activeFilter === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectFilter(key)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
                selected
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-emerald-400"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          );
        })}

        <Link
          href={`${basePrefix}/opportunities?benefitType=SCHOLARSHIP`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors"
        >
          <AcademicCapIcon className="w-3.5 h-3.5" />
          <span>Scholarships</span>
        </Link>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Link
          href={`${basePrefix}/opportunities`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
        >
          <SparklesIcon className="w-3.5 h-3.5" />
          Grants &amp; Opportunities
        </Link>
        <Link
          href={`${basePrefix}/my-benefits`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-emerald-500 text-xs font-bold transition-colors"
        >
          <GiftIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          My Benefits
        </Link>
      </div>
    </div>
  );
}
