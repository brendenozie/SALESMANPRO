"use client";

import React, { useEffect, useState } from "react";
import { motion as Motion, AnimatePresence } from "framer-motion";
import { useSession } from "next-auth/react";
import Link from "next/link";
import {
  ChevronDownIcon,
  UserGroupIcon,
  CpuChipIcon,
  BuildingStorefrontIcon,
  ChatBubbleLeftRightIcon,
  ArrowRightIcon,
  CheckCircleIcon,
} from "@heroicons/react/24/outline";

import { AUTHORITATIVE_PLANS } from "@/lib/subscriptions/subscription-plans";

interface PlanFeatures {
  [key: string]: string[];
}

interface Plan {
  id: string;
  name: string;
  displayName: string;
  price?: string;
  priceMonthly?: number;
  priceAnnually?: number;
  currency: string;
  features: PlanFeatures;
  isPopular: boolean;
  tagline: string;
  limits?: {
    staffUsers: number;
    salesAgents: number;
    products: number;
    customers: number;
    monthlyAiCredits: number;
    locations: number;
    invoicesReceipts: number;
    customDomain: boolean;
    sslCertificate: boolean;
    bulkProductEdit: boolean;
    multiCounterPos: boolean;
    whatsAppAi: boolean;
    industryModules: string[];
  };
  highlightFeatures: string[];
}

const AUTHORITATIVE_HOMEPAGE_PLANS: Plan[] = AUTHORITATIVE_PLANS.map((p) => ({
  id: p.id,
  name: p.name,
  displayName: p.displayName,
  priceMonthly: p.priceMonthly,
  priceAnnually: p.priceAnnually,
  currency: "KES",
  tagline: p.tagline,
  isPopular: p.isPopular,
  limits: p.limits,
  highlightFeatures: p.highlightFeatures,
  features: Object.fromEntries(p.featureGroups.map((fg) => [fg.category, fg.items])),
}));

const handleSignIn = () => {
  const authUrl = new URL("https://auth.salesmanpro.store/signin");
  authUrl.searchParams.set("callbackUrl", window.location.origin);
  window.location.href = authUrl.toString();
};

export default function PricingSectionRedesign() {
  const [plans, setPlans] = useState<Plan[]>(AUTHORITATIVE_HOMEPAGE_PLANS);
  const [loading, setLoading] = useState(false);
  const [isAnnual, setIsAnnual] = useState(false);
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null);

  const { data: session } = useSession();

  useEffect(() => {
    const fetchPlans = async () => {
      try {
        setLoading(true);
        const defaultCompanyId =
          process.env.NEXT_PUBLIC_DEFAULT_COMPANY_ID || "68a4420ea20efd318d51db70";
        const res = await fetch(`/api/plans?companyId=${defaultCompanyId}`);
        if (res.ok) {
          const data = await res.json();
          if (data?.plans?.length) {
            setPlans(data.plans);
          }
        }
      } catch (err) {
        console.warn("Utilizing authoritative default plans:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchPlans();
  }, []);

  const getPriceDisplay = (plan: Plan) => {
    const value = isAnnual ? plan.priceAnnually : plan.priceMonthly;
    if (value !== undefined) {
      return `${plan.currency} ${value.toLocaleString("en-KE")}`;
    }
    return plan.price || `${plan.currency} 0`;
  };

  const getCoreFeatures = (plan: Plan) => {
    return Object.values(plan.features).flat().slice(0, 4);
  };

  if (loading) {
    return (
      <section className="py-24 bg-[#FAF9F6] dark:bg-[#090C12] text-center flex flex-col items-center justify-center min-h-[520px]">
        <div className="w-10 h-10 rounded-full border-2 border-slate-200 dark:border-slate-800 border-t-[#EA580C] animate-spin" />
        <p className="mt-4 text-xs font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Loading plans...
        </p>
      </section>
    );
  }

  return (
    <section
      id="pricing"
      className="py-24 lg:py-32 px-6 lg:px-12 bg-[#FAF9F6] dark:bg-[#090C12] text-slate-950 dark:text-slate-50 border-b border-slate-200/80 dark:border-slate-800/80 transition-colors duration-200"
    >
      <div className="max-w-7xl mx-auto">
        {/* Section Header */}
        <div className="max-w-3xl space-y-4 text-left">
          <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#EA580C]">
            Subscription Plans
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-[2.85rem] font-black tracking-[-0.03em] leading-[1.1] text-slate-950 dark:text-white">
            Straightforward pricing for{" "}
            <span className="underline decoration-[#EA580C] decoration-[4px] underline-offset-[6px]">
              every stage.
            </span>
          </h2>

          <p className="text-slate-600 dark:text-slate-400 text-sm sm:text-base max-w-2xl leading-relaxed">
            Start with counter POS, storefront checkout, and inventory tracking, then enable WhatsApp workflows and higher team limits as your operation expands.
          </p>

          {/* Billing Cycle Switcher */}
          <div className="pt-3 flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Billing cycle"
              className="inline-flex items-center p-1 rounded-xl bg-white dark:bg-[#111622] border border-slate-200 dark:border-slate-800"
            >
              <button
                type="button"
                onClick={() => setIsAnnual(false)}
                className={`px-4 py-2 rounded-lg font-bold text-xs transition-colors cursor-pointer ${!isAnnual
                    ? "bg-slate-950 text-white dark:bg-white dark:text-slate-950"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white"
                  }`}
              >
                Monthly
              </button>

              <button
                type="button"
                onClick={() => setIsAnnual(true)}
                className={`px-4 py-2 rounded-lg font-bold text-xs transition-colors flex items-center gap-2 cursor-pointer ${isAnnual
                    ? "bg-slate-950 text-white dark:bg-white dark:text-slate-950"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white"
                  }`}
              >
                <span>Annual</span>
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/70">
                  Save 20%
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Pricing Cards Grid */}
        <div className="mt-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
          {plans.map((plan) => {
            const isPopular = plan.isPopular;
            const isExpanded = expandedPlanId === plan.id;

            return (
              <Motion.div
                key={plan.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                viewport={{ once: true }}
                className={`relative flex flex-col justify-between p-6 sm:p-7 rounded-2xl transition-colors duration-150 ${isPopular
                    ? "bg-white dark:bg-[#101622] text-slate-950 dark:text-white border-2 border-[#EA580C] shadow-lg shadow-orange-950/5"
                    : "bg-white dark:bg-[#0D121C] text-slate-950 dark:text-white border border-slate-200/90 dark:border-slate-800"
                  }`}
              >
                <div>
                  {/* Tier Header */}
                  <div className="pb-5 border-b border-slate-200/80 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2 min-h-[22px]">
                      <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        {plan.name}
                      </span>
                      {isPopular && (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-orange-50 dark:bg-orange-950/60 text-[#EA580C] border border-orange-200 dark:border-orange-900/60">
                          Recommended
                        </span>
                      )}
                    </div>

                    <h3 className="text-xl font-black tracking-tight text-slate-950 dark:text-white mt-1.5">
                      {plan.displayName || plan.name}
                    </h3>

                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed min-h-[36px]">
                      {plan.tagline}
                    </p>

                    <div className="mt-5 flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-3xl font-mono font-black tracking-tight text-slate-950 dark:text-white tabular-nums">
                        {getPriceDisplay(plan)}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        / {isAnnual ? "yr" : "mo"}
                      </span>
                    </div>
                  </div>

                  {/* Resource Limits Summary */}
                  {plan.limits && (
                    <div className="mt-5 p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#090D16] border border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                          <UserGroupIcon className="w-3.5 h-3.5 text-slate-400" />
                          <span>Staff Users</span>
                        </span>
                        <span className="font-mono font-bold text-slate-950 dark:text-white tabular-nums">
                          {plan.limits.staffUsers === -1
                            ? "Unlimited"
                            : `${plan.limits.staffUsers} Staff`}
                        </span>
                      </div>

                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                          <UserGroupIcon className="w-3.5 h-3.5 text-slate-400" />
                          <span>Sales Agents</span>
                        </span>
                        <span className="font-mono font-bold text-slate-950 dark:text-white tabular-nums">
                          {plan.limits.salesAgents === -1
                            ? "Unlimited"
                            : plan.limits.salesAgents === 0
                              ? "—"
                              : `${plan.limits.salesAgents} Agents`}
                        </span>
                      </div>

                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                          <CpuChipIcon className="w-3.5 h-3.5 text-slate-400" />
                          <span>AI Credits</span>
                        </span>
                        <span className="font-mono font-bold text-slate-950 dark:text-white tabular-nums">
                          {plan.limits.monthlyAiCredits > 0
                            ? `${plan.limits.monthlyAiCredits.toLocaleString("en-KE")} / mo`
                            : "—"}
                        </span>
                      </div>

                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                          <BuildingStorefrontIcon className="w-3.5 h-3.5 text-slate-400" />
                          <span>POS Register</span>
                        </span>
                        <span className="font-bold text-slate-950 dark:text-white">
                          {plan.limits.multiCounterPos ? "Multi-Counter" : "Single Counter"}
                        </span>
                      </div>

                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                          <ChatBubbleLeftRightIcon className="w-3.5 h-3.5 text-slate-400" />
                          <span>WhatsApp AI</span>
                        </span>
                        <span
                          className={`font-bold ${plan.limits.whatsAppAi
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-slate-400"
                            }`}
                        >
                          {plan.limits.whatsAppAi ? "Included" : "—"}
                        </span>
                      </div>

                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                          <BuildingStorefrontIcon className="w-3.5 h-3.5 text-slate-400" />
                          <span>Invoices &amp; Receipts</span>
                        </span>
                        <span className="font-mono font-bold text-slate-950 dark:text-white tabular-nums">
                          {plan.limits.invoicesReceipts === -1
                            ? "Unlimited"
                            : plan.limits.invoicesReceipts.toLocaleString("en-KE")}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Included Highlights */}
                  <div className="py-5 space-y-3">
                    <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Included in Plan
                    </p>

                    <ul className="space-y-2.5 text-left">
                      {(plan.highlightFeatures?.length
                        ? plan.highlightFeatures.slice(0, 4)
                        : getCoreFeatures(plan)
                      ).map((feature, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-xs">
                          <CheckCircleIcon
                            className={`w-4 h-4 flex-shrink-0 mt-0.5 ${isPopular ? "text-[#EA580C]" : "text-emerald-600 dark:text-emerald-400"
                              }`}
                          />
                          <span className="text-slate-700 dark:text-slate-300 font-medium leading-snug">
                            {feature}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {/* Expandable Full Specs */}
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setExpandedPlanId(isExpanded ? null : plan.id)}
                        className="text-xs font-bold text-[#EA580C] hover:text-[#C2410C] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>{isExpanded ? "Hide full specifications" : "View full specifications"}</span>
                        <ChevronDownIcon
                          className={`w-3.5 h-3.5 transition-transform duration-150 ${isExpanded ? "rotate-180" : ""
                            }`}
                        />
                      </button>
                    </div>

                    <AnimatePresence>
                      {isExpanded && (
                        <Motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden pt-2 text-left space-y-3"
                        >
                          {Object.entries(plan.features).map(([section, items]) => (
                            <div
                              key={section}
                              className="text-[11px] pt-2.5 border-t border-slate-200/80 dark:border-slate-800"
                            >
                              <span className="font-bold font-mono text-slate-400 uppercase text-[10px] block mb-1.5">
                                {section}
                              </span>
                              <ul className="space-y-1.5">
                                {items.map((item, idx) => (
                                  <li
                                    key={idx}
                                    className="text-slate-600 dark:text-slate-400 flex items-start gap-1.5"
                                  >
                                    <span className="w-1 h-1 rounded-full bg-[#EA580C] mt-1.5 flex-shrink-0" />
                                    <span>{item}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </Motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {/* Primary Plan CTA */}
                <div className="pt-4 mt-auto border-t border-slate-200/80 dark:border-slate-800">
                  {!session ? (
                    <button
                      type="button"
                      onClick={handleSignIn}
                      className={`w-full py-3.5 px-4 rounded-xl font-bold text-xs tracking-tight transition-colors duration-150 flex items-center justify-center gap-2 cursor-pointer ${isPopular
                          ? "bg-[#EA580C] hover:bg-[#C2410C] text-white shadow-sm"
                          : "bg-slate-950 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950"
                        }`}
                    >
                      <span>Start With {plan.displayName || plan.name}</span>
                      <ArrowRightIcon className="w-3.5 h-3.5 stroke-[2.5]" />
                    </button>
                  ) : (
                    <Link
                      href={`/stores?plan=${plan.id}`}
                      className={`block text-center w-full py-3.5 px-4 rounded-xl font-bold text-xs tracking-tight transition-colors duration-150 ${isPopular
                          ? "bg-[#EA580C] hover:bg-[#C2410C] text-white shadow-sm"
                          : "bg-slate-950 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950"
                        }`}
                    >
                      Select {plan.displayName || plan.name}
                    </Link>
                  )}
                </div>
              </Motion.div>
            );
          })}
        </div>

        {/* Custom / Multi-Branch Enterprise Row */}
        <div className="mt-12 p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#0D121C] border border-slate-200/90 dark:border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-left">
          <div className="space-y-1.5 max-w-2xl">
            <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#EA580C]">
              Multi-Branch &amp; Custom Deployments
            </div>
            <h3 className="text-lg sm:text-xl font-black tracking-tight text-slate-950 dark:text-white">
              Running multiple branches, custom ERP workflows, or high-volume paybills?
            </h3>
            <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm leading-relaxed">
              Talk with our team for tailored branch onboarding, dedicated M-PESA settlement routing, and custom operational support.
            </p>
          </div>

          <a
            href="https://wa.me/254706448146?text=Hi,%20I%20am%20interested%20in%20an%20Enterprise%20SalesmanPro%20Custom%20Plan"
            target="_blank"
            rel="noopener noreferrer"
            className="px-6 py-3.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-slate-950 dark:hover:border-slate-400 bg-[#FAF9F6] dark:bg-[#111622] text-slate-950 dark:text-white font-bold text-xs transition-colors whitespace-nowrap flex-shrink-0"
          >
            Talk to Sales
          </a>
        </div>
      </div>
    </section>
  );
}