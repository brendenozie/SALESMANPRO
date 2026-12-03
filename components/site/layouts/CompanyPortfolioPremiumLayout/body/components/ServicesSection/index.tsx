"use client";

import React, { useState } from 'react';
import { EditableElement, useEditableContent } from '@/components/site/EditableElement';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import {
  UsersIcon,
  BriefcaseIcon,
  CircleStackIcon,
  SparklesIcon,
  ChevronRightIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';

export interface ServiceItem {
  id: string;
  name: string;
  shortSubtitle?: string;
  description: string;
  imageUrl?: string;
  slug?: string;
  specs?: string[];
  metric?: string;
  metricLabel?: string;
}

interface GreyServicesSectionProps {
  services?: ServiceItem[];
  storeSlug?: string;
  themeSettings?: any;
}

const defaultServices: ServiceItem[] = [
  {
    id: 'business-investment-partnerships',
    name: 'Business Investment Partnerships',
    shortSubtitle: 'Working & growth capital, no debt obligations',
    description:
      'Direct growth and working capital partnerships structured around shared performance and long-term value creation rather than rigid debt repayments.',
    imageUrl:
      'https://images.unsplash.com/photo-1610375228911-c4ab455981ca?q=80&w=2070&auto=format&fit=crop',
    slug: 'business-investment-partnerships',
    specs: ['No Debt Burden', 'Aligned Growth Equity', 'Hands-On Advisory'],
    metric: '0%',
    metricLabel: 'Debt Interest',
  },
  {
    id: 'trade-finance-transaction-investment',
    name: 'Trade Finance & Transaction Investment',
    shortSubtitle: 'Export-season trade, farmgate sourcing, logistics',
    description:
      'Targeted capital deployment for verified cross-border trade cycles, agricultural aggregation, commodity procurement, and regional supply chain execution.',
    imageUrl:
      'https://images.unsplash.com/photo-1578575437130-527eed3abbec?q=80&w=2070&auto=format&fit=crop',
    slug: 'trade-finance-transaction-investment',
    specs: ['Export Cycle Funding', 'Farmgate & Offtake Support', 'Verified Settlement'],
    metric: 'Tier-1',
    metricLabel: 'Trade Governance',
  },
  {
    id: 'financial-instrument-sourcing',
    name: 'Financial Instrument Sourcing',
    shortSubtitle: 'Guarantees, letters of credit, structured facilities',
    description:
      'Structuring and sourcing institutional guarantees, letters of credit, and credit-enhancement facilities to unlock high-value commercial contracts.',
    imageUrl:
      'https://images.unsplash.com/photo-1642543492481-44e81e3914a7?q=80&w=2070&auto=format&fit=crop',
    slug: 'financial-instrument-sourcing',
    specs: ['Letters of Credit', 'Performance Guarantees', 'Structured Facilities'],
    metric: '24/7',
    metricLabel: 'Structuring Desk',
  },
  {
    id: 'startup-investment',
    name: 'Startup Investment',
    shortSubtitle: 'Equity & profit-share for early-stage ventures',
    description:
      'Patient early-stage capital and strategic partnership for high-potential ventures building scalable solutions across East and Southern Africa.',
    imageUrl:
      'https://images.unsplash.com/photo-1535615611114-358aaab13718?q=80&w=2070&auto=format&fit=crop',
    slug: 'startup-investment',
    specs: ['Early-Stage Equity', 'Profit-Share Models', 'Market Expansion'],
    metric: 'Partner',
    metricLabel: 'Outcome Alignment',
  },
];

const CARD_ICONS = [UsersIcon, BriefcaseIcon, CircleStackIcon, SparklesIcon];

function ZigzagRule({ color }: { color: string }) {
  return (
    <div aria-hidden="true" className="w-full h-[7px] overflow-hidden opacity-75 select-none">
      <svg className="w-full h-full block" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="services-zigzag-bottom" width="14" height="7" patternUnits="userSpaceOnUse">
            <polyline points="0,7 7,1 14,7" fill="none" stroke={color} strokeWidth="1.25" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#services-zigzag-bottom)" />
      </svg>
    </div>
  );
}

export default function GreyServicesSection({
  services = defaultServices,
  storeSlug,
  themeSettings,
}: GreyServicesSectionProps) {
  const router = useRouter();
  const { isEditorMode, isPreviewMode } = useEditableContent();
  const goldAccent = themeSettings?.primaryColor || '#EAB308';

  const items = services && services.length > 0 ? services : defaultServices;
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);
  const [activeIndex, setActiveIndex] = useState<number>(0);

  const resolvedStore = storeSlug || 'orchid-bridge';
  const allServicesHref = `/companyprofile/services?store=${resolvedStore}`;

  const handleSelectService = (svc: ServiceItem, idx: number) => {
    setActiveIndex(idx);
    if (isEditorMode && !isPreviewMode) return;
    setSelectedService((prev) => (prev?.id === svc.id ? null : svc));
  };

  return (
    <section
      id="services-portfolio"
      className="relative w-full bg-[#060504] text-white overflow-hidden"
    >
      {/* MAIN CONTENT CONTAINER */}
      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-24 lg:py-28">
        {/* Editor Service Selector */}
        {isEditorMode && !isPreviewMode && items.length > 1 && (
          <div className="mb-8 flex flex-wrap items-center gap-2 bg-zinc-900/95 text-white px-3.5 py-2 rounded-full text-xs font-mono border border-zinc-800 w-fit">
            <span className="text-zinc-400">Edit Service:</span>
            {items.map((s, idx) => (
              <button
                key={s.id || idx}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex(idx);
                }}
                style={activeIndex === idx ? { backgroundColor: goldAccent } : undefined}
                className={`px-2.5 py-0.5 rounded transition-colors ${
                  activeIndex === idx
                    ? 'text-black font-bold'
                    : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300'
                }`}
              >
                #{idx + 1}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
          {/* LEFT COLUMN: EDITORIAL HEADLINE, BODY & VIEW ALL CTA */}
          <div className="lg:col-span-6 space-y-6 sm:space-y-7 max-w-xl">
            {/* Eyebrow with Gold Prefix Bar */}
            <div className="flex items-center gap-3">
              <span
                className="w-5 h-[1.5px] shrink-0"
                style={{ backgroundColor: goldAccent }}
              />
              <EditableElement
                targetId="company-portfolio.home.services.badge"
                componentKey="GreyServicesSection"
                elementKey="badge"
                label="Eyebrow Label"
                type="text"
                defaultValue="WHAT WE DO"
                inline
              >
                {(val) => (
                  <span
                    className="font-mono text-[11px] font-semibold uppercase tracking-[0.24em]"
                    style={{ color: goldAccent }}
                  >
                    {val}
                  </span>
                )}
              </EditableElement>
            </div>

            {/* Serif Headline */}
            <EditableElement
              targetId="company-portfolio.home.services.title"
              componentKey="GreyServicesSection"
              elementKey="title"
              label="Section Serif Headline"
              type="textarea"
              defaultValue={"We bridge the gaps\nconventional\nlending\ncannot reach."}
              inline
            >
              {(val) => (
                <h2 className="font-serif font-normal text-[#F5F5F0] text-[clamp(2.25rem,4.5vw+0.75rem,4rem)] leading-[1.08] tracking-[-0.02em] whitespace-pre-line">
                  {val}
                </h2>
              )}
            </EditableElement>

            {/* Editorial Paragraph */}
            <EditableElement
              targetId="company-portfolio.home.services.description"
              componentKey="GreyServicesSection"
              elementKey="description"
              label="Section Description"
              type="textarea"
              defaultValue="Orchid Bridge Limited commits capital directly into businesses, trade transactions, and startups — as a partner with a stake in the outcome. We do not extend credit. We take a position in what we back."
              inline
            >
              {(val) => (
                <p className="text-zinc-400 text-sm sm:text-[15px] leading-[1.78] font-normal max-w-lg">
                  {val}
                </p>
              )}
            </EditableElement>

            {/* Bordered CTA Button */}
            <div className="pt-1">
              <button
                onClick={() => router.push(allServicesHref)}
                className="group inline-flex items-center gap-3 px-6 py-3.5 rounded-[4px] border border-amber-500/25 bg-[#0C0906] hover:bg-amber-500/10 hover:border-amber-400/60 text-white font-mono text-[11px] font-semibold uppercase tracking-[0.2em] transition-all duration-200"
              >
                <EditableElement
                  targetId="company-portfolio.home.services.ctaText"
                  componentKey="GreyServicesSection"
                  elementKey="ctaText"
                  label="Primary CTA Text"
                  type="text"
                  defaultValue="VIEW ALL SERVICES"
                  inline
                >
                  {(val) => <span>{val}</span>}
                </EditableElement>
                <ArrowRightIcon
                  className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1"
                  style={{ color: goldAccent }}
                />
              </button>
            </div>
          </div>

          {/* RIGHT COLUMN: STACKED SERVICE CARDS LIST */}
          <div className="lg:col-span-6 flex flex-col gap-3.5 sm:gap-4">
            {items.map((svc, idx) => {
              const IconComponent = CARD_ICONS[idx % CARD_ICONS.length];
              const isSelected = selectedService?.id === svc.id;
              const subtitle =
                svc.shortSubtitle ||
                (svc.specs && svc.specs.length > 0 ? svc.specs.join(', ') : svc.description);

              return (
                <motion.div
                  key={svc.id || idx}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.45, delay: idx * 0.06 }}
                  onClick={() => handleSelectService(svc, idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelectService(svc, idx);
                    }
                  }}
                  className={`group w-full rounded-[6px] border transition-all duration-250 cursor-pointer overflow-hidden ${
                    isSelected
                      ? 'bg-[#171109] border-amber-400/60 shadow-[0_12px_35px_rgba(234,179,8,0.08)]'
                      : 'bg-[#110C07]/90 hover:bg-[#171109] border-amber-500/15 hover:border-amber-500/40'
                  }`}
                >
                  <div className="px-4 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4 sm:gap-5 min-w-0">
                      {/* Gold Rounded Square Icon Badge */}
                      <div
                        className="w-10 h-10 sm:w-11 sm:h-11 rounded-[6px] flex items-center justify-center shrink-0 border border-amber-500/20 bg-amber-500/[0.07] transition-transform duration-200 group-hover:scale-105"
                        style={{ color: goldAccent }}
                      >
                        <IconComponent className="w-5 h-5 stroke-[1.6]" />
                      </div>

                      {/* Title & Subtitle */}
                      <div className="min-w-0">
                        <EditableElement
                          targetId={`company-portfolio.home.services.service${idx}.name`}
                          componentKey="GreyServicesSection"
                          elementKey="name"
                          label={`Service #${idx + 1} Title`}
                          type="text"
                          defaultValue={svc.name}
                          inline
                        >
                          {(val) => (
                            <h3 className="text-sm sm:text-[15px] font-semibold text-[#F5F5F0] group-hover:text-white transition-colors truncate">
                              {val}
                            </h3>
                          )}
                        </EditableElement>

                        <p className="text-xs text-zinc-400 group-hover:text-zinc-300 transition-colors mt-0.5 truncate">
                          {subtitle}
                        </p>
                      </div>
                    </div>

                    {/* Right Arrow / Chevron */}
                    <ChevronRightIcon
                      className={`w-4 h-4 shrink-0 transition-all duration-200 ${
                        isSelected ? 'rotate-90 text-amber-400' : 'text-zinc-500 group-hover:text-amber-400 group-hover:translate-x-0.5'
                      }`}
                    />
                  </div>

                  {/* Expandable Detail Drawer when Card is Clicked */}
                  <AnimatePresence initial={false}>
                    {isSelected && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.28 }}
                        onClick={(e) => e.stopPropagation()}
                        className="border-t border-amber-500/15 bg-black/35 px-4 sm:px-6 py-4 text-left space-y-3.5"
                      >
                        <p className="text-xs sm:text-[13px] text-zinc-300 leading-relaxed">
                          {svc.description}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          {svc.specs && svc.specs.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {svc.specs.slice(0, 3).map((spec, sIdx) => (
                                <span
                                  key={sIdx}
                                  className="px-2.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20 font-mono text-[10px] uppercase tracking-wider text-amber-300"
                                >
                                  {spec}
                                </span>
                              ))}
                            </div>
                          )}

                          <button
                            onClick={() =>
                              router.push(
                                `/companyprofile/services/${svc.slug || svc.id}?store=${resolvedStore}`
                              )
                            }
                            style={{ color: goldAccent }}
                            className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider hover:underline ml-auto"
                          >
                            <span>Explore Pillar</span>
                            <ArrowUpRightIcon className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>

      {/* BOTTOM DECORATIVE GOLD ZIGZAG RULE */}
      <ZigzagRule color={goldAccent} />

      {/* OPTIONAL MODAL / POPOVER ESCAPE HELPER */}
      {selectedService && (
        <button
          onClick={() => setSelectedService(null)}
          aria-label="Collapse Selected Service"
          className="sr-only"
        >
          <XMarkIcon className="w-4 h-4" />
        </button>
      )}
    </section>
  );
}