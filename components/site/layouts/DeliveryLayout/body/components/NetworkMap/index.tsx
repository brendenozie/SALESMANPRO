"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapPinIcon,
  ChevronRightIcon,
  GlobeAltIcon,
  TruckIcon,
  MapIcon,
  SignalIcon,
  ArrowUpRightIcon,
  ClockIcon,
} from "@heroicons/react/24/outline";
import { EditableElement } from "@/contexts/EditableContentContext";
import { money } from "@/lib/logistics/shipmentView";
import { useLogisticsInfo, useThemeContent } from "@/components/site/layouts/DeliveryLayout/logisticsSite";

interface RegionNode {
  id: string;
  title: string;
  stats: string;
  slaWindow: string;
  towns: string[];
}

/** Shown in the website builder until the business adds its zones under Services and rates. */

const EXAMPLE_REGIONS: RegionNode[] = [
  {
    id: "nairobi",
    title: "Nairobi Metro",
    stats: "Same-Day Express",
    slaWindow: "1–3 Hr Dispatch",
    towns: [
      "Nairobi CBD",
      "Kitengela",
      "Athi River",
      "Ngong",
      "Ongata Rongai",
      "Kikuyu",
      "Limuru",
      "Kimende",
      "Juja",
      "Kiambu",
    ],
  },
  {
    id: "mt-kenya",
    title: "Mount Kenya",
    stats: "Daily Scheduled Runs",
    slaWindow: "Next-Day Morning",
    towns: [
      "Thika",
      "Sagana",
      "Murang'a",
      "Kerugoya",
      "Embu",
      "Chuka",
      "Nkubu",
      "Meru",
      "Isiolo",
      "Nanyuki",
      "Nyeri",
    ],
  },
  {
    id: "rift-valley",
    title: "Rift Valley Corridor",
    stats: "Express Trunk Hubs",
    slaWindow: "24-Hr Linehaul",
    towns: [
      "Naivasha",
      "Gilgil",
      "Nakuru",
      "Molo",
      "Eldama Ravine",
      "Kabarnet",
      "Eldoret",
      "Kitale",
      "Kapenguria",
    ],
  },
  {
    id: "western",
    title: "Western & Nyanza",
    stats: "Cross-Border Gateway",
    slaWindow: "24–36 Hr Transit",
    towns: [
      "Kisumu",
      "Kakamega",
      "Bungoma",
      "Busia",
      "Malaba",
      "Kericho",
      "Bomet",
      "Kisii",
      "Migori",
      "Homa Bay",
    ],
  },
  {
    id: "coast",
    title: "Coast Region",
    stats: "Port-to-Door Sync",
    slaWindow: "Overnight SGR / Road",
    towns: [
      "Mombasa",
      "Voi",
      "Kilifi",
      "Malindi",
      "Diani",
      "Ukunda",
      "Wundanyi",
      "Kibwezi",
    ],
  },
  {
    id: "east-africa",
    title: "East Africa Regional",
    stats: "Cross-Border Freight",
    slaWindow: "48–72 Hr Customs",
    towns: ["Uganda", "Tanzania", "South Sudan", "Rwanda"],
  },
];

export interface NetworkMapProps {
  storeFormData?: {
    name?: string;
    slug?: string;
    themeSettings?: {
      primaryColor?: string;
    };
  };
  config?: {
    badge?: string;
    title?: string;
    quote?: string;
    fleetId?: string;
    currentLoad?: string;
  };
}

export function NetworkMap({ storeFormData, config }: NetworkMapProps) {
  const info = useLogisticsInfo();
  const { isEditor, hasOwn, storeUrl } = useThemeContent();
  const [activeRegionId, setActiveRegionId] = useState<string>("");
  const own: RegionNode[] = (info?.zones || []).map((z) => ({
    id: z.id,
    title: z.name,
    stats: z.fee !== null ? `From ${money(z.fee, info!.currency)}` : "Priced by distance",
    slaWindow: z.timing,
    towns: z.areas.length ? z.areas : [z.name],
  }));
  const REGIONS = own.length > 0 ? own : EXAMPLE_REGIONS;
  const activeRegion = REGIONS.find((r) => r.id === activeRegionId) || REGIONS[0];

  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#f7941d";

  const badgeText = config?.badge || "Where We Deliver";
  const titleText = config?.title || "Areas We Cover";
  const quoteText =
    config?.quote ||
    "Find your area below. If it is not listed, ask us for a price.";
  const fleetIdText = config?.fleetId || "Your reference";
  const currentLoadText = config?.currentLoad || "0%";
  // Figures about the fleet appear only when the business has typed them.
  const showFleet = isEditor || Boolean(config?.fleetId || config?.currentLoad) || hasOwn("home.map.fleetId") || hasOwn("home.map.currentLoad");

  if (!isEditor && own.length === 0) return null;

  return (
    <section
      id="network"
      className="relative overflow-hidden bg-slate-50/80 dark:bg-slate-950 py-16 sm:py-24 lg:py-32"
    >
      {/* Subtle Technical Grid & Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.03]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #0f172a 1px, transparent 1px), linear-gradient(to bottom, #0f172a 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-24 -z-10 h-96 w-96 rounded-full blur-3xl opacity-15"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="container relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        {/* --- HEADER --- */}
        <div className="mb-10 sm:mb-14 lg:mb-16 flex flex-col justify-between gap-6 lg:flex-row lg:items-end lg:gap-12">
          <div className="max-w-2xl space-y-4">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="inline-flex items-center gap-2 rounded-full px-4 py-1.5"
              style={{
                backgroundColor: `${primaryColor}15`,
                color: primaryColor,
              }}
            >
              <SignalIcon className="h-4 w-4 animate-pulse" />
              <EditableElement
                targetId="delivery.home.map.badge"
                componentKey="NetworkMap"
                elementKey="badge"
                label="Badge Text"
                defaultValue={badgeText}
                type="text"
              >
                {(val) => (
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.2em]">
                    {val || badgeText}
                  </span>
                )}
              </EditableElement>
            </motion.div>

            <EditableElement
              targetId="delivery.home.map.title"
              componentKey="NetworkMap"
              elementKey="title"
              label="Section Title"
              defaultValue={titleText}
              type="text"
            >
              {(val) => (
                <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-950 dark:text-white leading-[1.08]">
                  {val ? (
                    val
                  ) : (
                    <>
                      Areas We{" "}
                      <span style={{ color: primaryColor }}>Cover</span>
                    </>
                  )}
                </h2>
              )}
            </EditableElement>
          </div>

          <div
            className="max-w-md border-l-4 pl-4 sm:pl-5"
            style={{ borderColor: primaryColor }}
          >
            <EditableElement
              targetId="delivery.home.map.quote"
              componentKey="NetworkMap"
              elementKey="quote"
              label="Map Quote"
              defaultValue={quoteText}
              type="textarea"
            >
              {(val) => (
                <p className="text-sm sm:text-base font-medium leading-relaxed text-slate-600 dark:text-slate-300">
                  {val || quoteText}
                </p>
              )}
            </EditableElement>
          </div>
        </div>

        {/* --- INTERACTIVE COVERAGE EXPLORER --- */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8 items-stretch">
          
          {/* --- LEFT: REGION SELECTOR (Horizontal Scroll Chips on Mobile, Stacked Cards on Desktop) --- */}
          <div
            role="tablist"
            aria-label="Delivery coverage regions"
            className="lg:col-span-4 flex flex-row lg:flex-col gap-3 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0 -mx-4 px-4 sm:mx-0 sm:px-0"
          >
            {REGIONS.map((region) => {
              const isSelected = activeRegion.id === region.id;
              const Icon = region.id === "east-africa" ? GlobeAltIcon : MapIcon;

              return (
                <button
                  key={region.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveRegionId(region.id)}
                  className={`group shrink-0 lg:shrink flex items-center justify-between gap-3.5 rounded-2xl border p-3.5 sm:p-4 text-left transition-all duration-200 ${
                    isSelected
                      ? "border-slate-950 bg-slate-950 text-white shadow-lg"
                      : "border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl transition-colors"
                      style={
                        isSelected
                          ? { backgroundColor: primaryColor, color: "#ffffff" }
                          : {
                              backgroundColor: `${primaryColor}15`,
                              color: primaryColor,
                            }
                      }
                    >
                      <Icon className="h-5 w-5" />
                    </div>

                    <div className="min-w-0">
                      <EditableElement
                        targetId={`delivery.home.map.regions.${region.id}.title`}
                        componentKey="NetworkMap"
                        elementKey={`regions.${region.id}.title`}
                        label={`${region.title} Name`}
                        defaultValue={region.title}
                        type="text"
                      >
                        {(val) => (
                          <h3
                            className={`truncate text-sm sm:text-base font-extrabold tracking-tight ${
                              isSelected ? "text-white" : "text-slate-900 dark:text-white"
                            }`}
                          >
                            {val || region.title}
                          </h3>
                        )}
                      </EditableElement>

                      <EditableElement
                        targetId={`delivery.home.map.regions.${region.id}.stats`}
                        componentKey="NetworkMap"
                        elementKey={`regions.${region.id}.stats`}
                        label={`${region.title} Stats`}
                        defaultValue={region.stats}
                        type="text"
                      >
                        {(val) => (
                          <p
                            className={`mt-0.5 truncate text-[11px] font-bold uppercase tracking-wider ${
                              isSelected ? "text-slate-300" : "text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            {val || region.stats}
                          </p>
                        )}
                      </EditableElement>
                    </div>
                  </div>

                  <ChevronRightIcon
                    className={`hidden lg:block h-4 w-4 shrink-0 transition-transform duration-200 ${
                      isSelected
                        ? "translate-x-0.5 text-white"
                        : "text-slate-400 group-hover:translate-x-0.5"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* --- RIGHT: ACTIVE CORRIDOR HUB DISPLAY --- */}
          <div className="lg:col-span-8">
            <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 sm:p-8 lg:p-10 shadow-sm">
              {/* Subtle Route Topology Watermark */}
              <svg
                aria-hidden="true"
                viewBox="0 0 400 260"
                className="pointer-events-none absolute -right-10 -bottom-10 h-72 w-96 opacity-[0.04] stroke-slate-950 fill-none"
              >
                <path d="M20,180 Q150,40 360,120" strokeWidth="2" strokeDasharray="6 6" />
                <path d="M60,220 Q220,140 380,210" strokeWidth="1.5" />
                <circle cx="150" cy="112" r="8" strokeWidth="2" />
                <circle cx="280" cy="116" r="12" strokeWidth="2" />
              </svg>

              {/* Top Corridor Status Header */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-5">
                <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1 text-xs font-bold text-emerald-700">
                  <span>{activeRegion.stats}</span>
                </div>

                {activeRegion.slaWindow && <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">
                  <ClockIcon className="h-4 w-4" style={{ color: primaryColor }} />
                  <span>{activeRegion.slaWindow}</span>
                </div>}
              </div>

              {/* Animated Active Region Content */}
              <div className="relative z-10 my-6 sm:my-8 flex-1">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeRegion.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.25 }}
                    className="space-y-6"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <EditableElement
                        targetId={`delivery.home.map.regions.${activeRegion.id}.title`}
                        componentKey="NetworkMap"
                        elementKey={`regions.${activeRegion.id}.title`}
                        label="Active Region Title"
                        defaultValue={activeRegion.title}
                        type="text"
                      >
                        {(val) => (
                          <h3 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-slate-950 dark:text-white">
                            {val || activeRegion.title}
                          </h3>
                        )}
                      </EditableElement>

                      <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                        {activeRegion.towns.length} {activeRegion.towns.length === 1 ? "area" : "areas"}
                      </span>
                    </div>

                    {/* Responsive Town / Hub Pills */}
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
                      {activeRegion.towns.map((town, idx) => (
                        <motion.div
                          key={town}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: idx * 0.025, duration: 0.2 }}
                          className="flex items-center gap-2.5 rounded-xl border border-slate-200/70 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 px-3.5 py-2.5 transition-colors hover:border-slate-300 dark:hover:border-slate-500 hover:bg-white dark:hover:bg-slate-800"
                        >
                          <MapPinIcon
                            className="h-4 w-4 shrink-0"
                            style={{ color: primaryColor }}
                          />
                          <span className="truncate text-xs sm:text-sm font-bold text-slate-800 dark:text-white">
                            {town}
                          </span>
                        </motion.div>
                      ))}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Telemetry & Quick Quote Footer */}
              <div className="relative z-10 flex flex-col justify-between gap-4 border-t border-slate-100 dark:border-slate-800 pt-5 sm:flex-row sm:items-center">
                {!showFleet ? <span /> : <div className="flex flex-wrap items-center gap-6">
                  <div>
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      Network Grid ID
                    </span>
                    <EditableElement
                      targetId="delivery.home.map.fleetId"
                      componentKey="NetworkMap"
                      elementKey="fleetId"
                      label="Fleet Identity"
                      defaultValue={fleetIdText}
                      type="text"
                    >
                      {(val) => (
                        <span className="font-mono text-xs sm:text-sm font-extrabold text-slate-950 dark:text-white">
                          {val || fleetIdText}
                        </span>
                      )}
                    </EditableElement>
                  </div>

                  <div>
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                      Fleet Utilization
                    </span>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: currentLoadText,
                            backgroundColor: primaryColor,
                          }}
                        />
                      </div>
                      <EditableElement
                        targetId="delivery.home.map.currentLoad"
                        componentKey="NetworkMap"
                        elementKey="currentLoad"
                        label="Current Load"
                        defaultValue={currentLoadText}
                        type="text"
                      >
                        {(val) => (
                          <span className="text-xs font-extrabold tabular-nums text-slate-950 dark:text-white">
                            {val || currentLoadText}
                          </span>
                        )}
                      </EditableElement>
                    </div>
                  </div>
                </div>}

                <Link
                  href={storeUrl("/logistics/book")}
                  className="group inline-flex h-11 items-center justify-center gap-2 rounded-full bg-slate-950 px-5 text-xs font-extrabold uppercase tracking-wider text-white transition-all hover:opacity-90 active:scale-[0.99]"
                >
                  <TruckIcon
                    className="h-4 w-4"
                    style={{ color: primaryColor }}
                  />
                  <span>Ship to {activeRegion.title}</span>
                  <ArrowUpRightIcon className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}