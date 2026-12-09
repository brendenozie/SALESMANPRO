"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, useInView, AnimatePresence } from "framer-motion";
import { useLiveStorePackages } from "@/hooks/useLiveStorePackages";
import { useStoreContext } from "@/contexts/StoreContext";
import { EditableElement } from "@/components/site/EditableElement";
import {
  CheckIcon,
  StarIcon,
  UsersIcon,
  TruckIcon,
  SparklesIcon,
  ShieldCheckIcon,
  ChevronRightIcon,
  InboxStackIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";

interface StatItem {
  label: string;
  value: number | string;
  suffix?: string;
  icon?: string;
}

interface PricingTier {
  name: string;
  subtitle?: string;
  monthlyPrice?: number;
  price?: number;
  isFeatured?: boolean;
  features?: string[];
}

interface PricingAndStatsProps {
  stats?: StatItem[] | null;
  pricingTiers?: PricingTier[] | null;
}

const StatIconMap: Record<string, React.ElementType> = {
  "Items Processed": InboxStackIcon,
  "Delivery Partners": TruckIcon,
  "Active Subscriptions": UsersIcon,
  "Satisfaction Score": StarIcon,
};

const CountUp = ({
  end,
  duration = 1800,
  decimals = 0,
}: {
  end: number;
  duration?: number;
  decimals?: number;
}) => {
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLSpanElement | null>(null);
  const isInView = useInView(ref, { once: true, amount: 0.4 });

  useEffect(() => {
    if (!isInView || Number.isNaN(end)) return;
    let startTimestamp: number | null = null;
    let frameId: number;

    const step = (timestamp: number) => {
      if (startTimestamp === null) startTimestamp = timestamp;
      const progress = Math.min(1, (timestamp - startTimestamp) / duration);
      const easedProgress = 1 - Math.pow(1 - progress, 4);
      setCount(easedProgress * end);
      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [end, duration, isInView]);

  return (
    <span ref={ref}>
      {count.toFixed(decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}
    </span>
  );
};

export default function PricingAndStatsSection({
  stats,
  pricingTiers,
}: PricingAndStatsProps) {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#00A880";
  const storeName = storeFormData?.storeName || "Pristine Care";

  const [billingCycle, setBillingCycle] = useState<"monthly" | "annually">(
    "monthly"
  );

  const sampleStats: StatItem[] = [
    { label: "Items Processed", value: 420.5, suffix: "K+", icon: "InboxStackIcon" },
    { label: "Delivery Partners", value: 85, suffix: "+", icon: "TruckIcon" },
    { label: "Active Subscriptions", value: 12.8, suffix: "K", icon: "UsersIcon" },
    { label: "Satisfaction Score", value: 4.9, suffix: "/5", icon: "StarIcon" },
  ];

  const defaultPricingTiers: PricingTier[] = [
    {
      name: "Essential",
      subtitle: "Ideal for weekly everyday wardrobe refreshes",
      monthlyPrice: 49,
      isFeatured: false,
      features: [
        "Up to 15 garments per month",
        "48-hour standard turnaround",
        "100% eco-friendly organic wash",
        "Crisp protective garment packaging",
      ],
    },
    {
      name: "Atelier",
      subtitle: "Our signature care plan for busy professionals",
      monthlyPrice: 99,
      isFeatured: true,
      features: [
        "Up to 35 garments per month",
        "24-hour express turnaround",
        "Artisanal hand-pressed finishing",
        "Complimentary doorstep pickup & delivery",
        "Priority stain pre-treatment",
      ],
    },
    {
      name: "Couture",
      subtitle: "White-glove concierge care for full households",
      monthlyPrice: 199,
      isFeatured: false,
      features: [
        "Unlimited monthly garments",
        "Same-day priority express service",
        "Complimentary minor tailor repairs",
        "Custom breathable cedar garment bags",
        "Dedicated wardrobe care concierge",
      ],
    },
  ];

  const { livePackages } = useLiveStorePackages();
  const normalizedStats = stats && stats.length > 0 ? stats : sampleStats;
  const tiers: PricingTier[] =
    livePackages.length > 0
      ? livePackages
      : pricingTiers && pricingTiers.length > 0
      ? pricingTiers
      : defaultPricingTiers;

  const handleSelectPlan = () => {
    if (typeof window === "undefined") return;
    const match = window.location.pathname.match(/\/site\/([^/]+)/);
    const slug = match?.[1];
    window.location.href = slug ? `/site/${slug}/packages` : "/packages";
  };

  return (
    <section
      id="pricing"
      className="relative py-20 sm:py-28 lg:py-36 px-4 sm:px-6 lg:px-10 bg-white dark:bg-[#070a12] transition-colors duration-500 overflow-hidden"
    >
      {/* Subtle Ambient Brand Glow */}
      <div
        className="pointer-events-none absolute top-10 left-1/2 -translate-x-1/2 w-[780px] h-[420px] rounded-full opacity-[0.07] dark:opacity-[0.12] blur-[130px]"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1380px] mx-auto relative z-10">
        {/* --- 1. OPERATIONAL STATS PULSE --- */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200/90 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-800/80 rounded-3xl overflow-hidden mb-20 sm:mb-28 lg:mb-32 shadow-lg shadow-slate-200/40 dark:shadow-none">
          {normalizedStats.map((stat, i) => {
            const Icon = StatIconMap[stat.label] || SparklesIcon;
            const numericVal = parseFloat(String(stat.value));
            const hasDecimal = String(stat.value).includes(".");

            return (
              <motion.div
                key={stat.label || i}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08, duration: 0.45 }}
                className="bg-white dark:bg-[#0c111d] p-6 sm:p-8 lg:p-11 flex flex-col items-center text-center group hover:bg-slate-50/90 dark:hover:bg-[#101726] transition-colors"
              >
                <div
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center mb-4 sm:mb-5 group-hover:scale-105 transition-transform"
                  style={{ backgroundColor: `${primaryColor}15` }}
                >
                  <Icon
                    className="w-5 h-5 sm:w-6 sm:h-6"
                    style={{ color: primaryColor }}
                  />
                </div>

                <EditableElement
                  targetId={`drycleaning.home.pricing.stat${i}.value`}
                  label={`Metric ${i + 1} Value`}
                >
                  <h3 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white mb-1.5">
                    <CountUp
                      end={Number.isNaN(numericVal) ? 0 : numericVal}
                      decimals={hasDecimal ? 1 : 0}
                    />
                    <span style={{ color: primaryColor }}>
                      {stat.suffix || ""}
                    </span>
                  </h3>
                </EditableElement>

                <EditableElement
                  targetId={`drycleaning.home.pricing.stat${i}.label`}
                  label={`Metric ${i + 1} Label`}
                >
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                    {stat.label}
                  </p>
                </EditableElement>
              </motion.div>
            );
          })}
        </div>

        {/* --- 2. PRICING HEADER & BILLING SWITCHER --- */}
        <div className="text-center max-w-3xl mx-auto mb-14 sm:mb-20">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="inline-flex items-center justify-center gap-3 mb-4"
          >
            <span
              className="h-[2px] w-8 rounded-full"
              style={{ backgroundColor: primaryColor }}
            />
            <EditableElement
              targetId="drycleaning.home.pricing.badge"
              label="Badge Text"
            >
              <span
                className="text-xs font-extrabold uppercase tracking-[0.25em]"
                style={{ color: primaryColor }}
              >
                Membership & Care Plans
              </span>
            </EditableElement>
            <span
              className="h-[2px] w-8 rounded-full"
              style={{ backgroundColor: primaryColor }}
            />
          </motion.div>

          <EditableElement
            targetId="drycleaning.home.pricing.title"
            label="Section Title"
          >
            <h2 className="text-4xl sm:text-6xl lg:text-[4.25rem] font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.04] mb-4">
              Care for Every{" "}
              <span
                className="font-serif italic font-normal"
                style={{ color: primaryColor }}
              >
                Wardrobe.
              </span>
            </h2>
          </EditableElement>

          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-xl mx-auto mb-8">
            Predictable monthly garment care with rollover credits, zero hidden
            fees, and pause-anytime flexibility.
          </p>

          {/* Accessible Billing Toggle */}
          <div className="inline-flex items-center p-1.5 bg-slate-100 dark:bg-[#0e1420] border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs">
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={`px-5 sm:px-8 py-2.5 sm:py-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                billingCycle === "monthly"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Monthly
            </button>

            <button
              type="button"
              onClick={() => setBillingCycle("annually")}
              className={`px-5 sm:px-8 py-2.5 sm:py-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer ${
                billingCycle === "annually"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <span>Annually</span>
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-extrabold text-white"
                style={{ backgroundColor: primaryColor }}
              >
                Save 20%
              </span>
            </button>
          </div>
        </div>

        {/* --- 3. PROPORTIONAL PRICING CARDS --- */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-7 lg:gap-8 items-stretch">
          {tiers.map((tier, i) => {
            const featured = Boolean(tier.isFeatured);
            const basePrice = Number(tier.monthlyPrice ?? tier.price ?? 0);
            const displayPrice =
              billingCycle === "monthly"
                ? basePrice
                : Math.round(basePrice * 0.8);
            const tierFeatures = Array.isArray(tier.features)
              ? tier.features
              : [];

            return (
              <motion.article
                key={tier.name || i}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ delay: i * 0.1, duration: 0.55 }}
                className={`relative flex flex-col p-7 sm:p-9 lg:p-10 rounded-3xl border transition-all duration-300 ${
                  featured
                    ? "bg-white dark:bg-[#0f1623] shadow-2xl dark:shadow-[0_25px_70px_-15px_rgba(0,0,0,0.75)] lg:-translate-y-2"
                    : "bg-slate-50/70 dark:bg-[#0c111d] border-slate-200/80 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
                style={
                  featured
                    ? {
                        borderColor: `${primaryColor}66`,
                      }
                    : undefined
                }
              >
                {featured && (
                  <div
                    className="absolute -top-3.5 left-1/2 -translate-x-1/2 text-white text-[10px] font-extrabold px-5 py-1.5 rounded-full tracking-[0.2em] uppercase shadow-md whitespace-nowrap"
                    style={{ backgroundColor: primaryColor }}
                  >
                    Most Popular
                  </div>
                )}

                {/* Plan Header */}
                <div className="mb-7 pb-7 border-b border-slate-200/80 dark:border-slate-800/80">
                  <EditableElement
                    targetId={`drycleaning.home.pricing.tier${i}.name`}
                    label={`Tier ${i + 1} Name`}
                  >
                    <h4
                      className="text-xs font-extrabold uppercase tracking-[0.25em] mb-2"
                      style={{ color: primaryColor }}
                    >
                      {tier.name}
                    </h4>
                  </EditableElement>

                  {tier.subtitle && (
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-5">
                      {tier.subtitle}
                    </p>
                  )}

                  <div className="flex items-baseline gap-1.5">
                    <AnimatePresence mode="wait">
                      <motion.span
                        key={`${billingCycle}-${displayPrice}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.2 }}
                        className="text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight text-slate-900 dark:text-white"
                      >
                        ${displayPrice}
                      </motion.span>
                    </AnimatePresence>
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                      /month
                    </span>
                  </div>

                  <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 mt-1.5">
                    {billingCycle === "annually"
                      ? `Billed $${displayPrice * 12}/year (save $${
                          (basePrice - displayPrice) * 12
                        }/yr)`
                      : "Billed monthly • Cancel or pause anytime"}
                  </p>
                </div>

                {/* Included Benefits */}
                <ul className="flex-1 space-y-3.5 sm:space-y-4 mb-8">
                  {tierFeatures.map((feature, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-300"
                    >
                      <span
                        className="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${primaryColor}18` }}
                      >
                        <CheckIcon
                          className="w-3.5 h-3.5 stroke-[2.5]"
                          style={{ color: primaryColor }}
                        />
                      </span>
                      <span className="leading-snug">{feature}</span>
                    </li>
                  ))}
                </ul>

                {/* Action Trigger */}
                <button
                  type="button"
                  onClick={handleSelectPlan}
                  className={`w-full py-4 px-6 rounded-2xl font-bold uppercase tracking-wider text-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] ${
                    featured
                      ? "text-white shadow-lg hover:brightness-110"
                      : "bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90"
                  }`}
                  style={
                    featured
                      ? {
                          backgroundColor: primaryColor,
                          boxShadow: `0 12px 28px -8px ${primaryColor}66`,
                        }
                      : undefined
                  }
                >
                  <span>Select {tier.name}</span>
                  <ChevronRightIcon className="w-4 h-4 stroke-[2.5]" />
                </button>
              </motion.article>
            );
          })}
        </div>

        {/* --- 4. OPERATIONAL STATUS & GUARANTEE BAR --- */}
        <div className="mt-16 sm:mt-24 pt-8 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-5 sm:gap-7">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Express Dispatch Active
              </span>
            </div>

            <div className="hidden sm:block w-px h-4 bg-slate-200 dark:bg-slate-800" />

            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              <ShieldCheckIcon
                className="w-4 h-4 shrink-0"
                style={{ color: primaryColor }}
              />
              <span>100% Eco-Safe Solvents</span>
            </div>

            <div className="hidden md:block w-px h-4 bg-slate-200 dark:bg-slate-800" />

            <div className="hidden md:flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              <ArrowPathIcon
                className="w-4 h-4 shrink-0"
                style={{ color: primaryColor }}
              />
              <span>Unused Credits Roll Over</span>
            </div>
          </div>

          <p className="text-xs font-semibold text-slate-400 dark:text-slate-500 text-center sm:text-right">
            © {new Date().getFullYear()} {storeName}. All rights reserved.
          </p>
        </div>
      </div>
    </section>
  );
}