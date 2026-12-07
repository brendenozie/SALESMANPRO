"use client";

import React from 'react';
import { EditableElement } from '@/components/site/EditableElement';
import { motion } from 'framer-motion';
import { useInView } from 'react-intersection-observer';
import { useRouter } from 'next/navigation';
import {
  UsersIcon,
  BriefcaseIcon,
  CubeTransparentIcon,
  SparklesIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/outline';

const DEFAULT_PILLARS = [
  {
    id: 'p-1',
    indexLabel: '01 / 04',
    title: 'Business Investment\nPartnerships',
    description:
      'We invest directly in businesses experiencing a defined financial gap — bridging their capital need in exchange for a profit-share and ownership position in the outcome, never a debt obligation.',
    tags: ['WORKING CAPITAL', 'GROWTH CAPITAL', 'SMES'],
    Icon: UsersIcon,
  },
  {
    id: 'p-2',
    indexLabel: '02 / 04',
    title: 'Trade Finance &\nTransaction Investment',
    description:
      'We facilitate trade by investing directly in the transaction itself — funding purchase, logistics, or working capital to move goods from origin to buyer, earning a return from successful completion.',
    tags: ['EXPORT FINANCE', 'AGRIBUSINESS', 'TRADE'],
    Icon: BriefcaseIcon,
  },
  {
    id: 'p-3',
    indexLabel: '03 / 04',
    title: 'Financial Instrument\nSourcing',
    description:
      'Where transactions require more than direct capital — guarantees, letters of credit, or structured facilities — we draw on our network to source and structure these instruments alongside our investment.',
    tags: ['GUARANTEES', 'LETTERS OF CREDIT', 'INSTRUMENTS'],
    Icon: CubeTransparentIcon,
  },
  {
    id: 'p-4',
    indexLabel: '04 / 04',
    title: 'Startup Investment',
    description:
      'We invest in early-stage businesses with credible commercial models and genuine growth potential, taking an equity or profit-share stake that allows them to scale without the burden of debt they cannot yet service.',
    tags: ['EQUITY', 'PROFIT-SHARE', 'EARLY-STAGE'],
    Icon: SparklesIcon,
  },
];

function BottomZigzagBorder({ color }: { color: string }) {
  return (
    <div aria-hidden="true" className="w-full h-[7px] overflow-hidden opacity-75 select-none">
      <svg className="w-full h-full block" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="capital-zigzag-bottom" width="14" height="7" patternUnits="userSpaceOnUse">
            <polyline points="0,7 7,1 14,7" fill="none" stroke={color} strokeWidth="1.25" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#capital-zigzag-bottom)" />
      </svg>
    </div>
  );
}

export default function CorporateProfileSection({ pagedata }: { pagedata?: any }) {
  const router = useRouter();
  const [ref, inView] = useInView({ triggerOnce: true, threshold: 0.1 });

  const goldAccent = pagedata?.themeSettings?.primaryColor || '#EAB308';
  const storeSlug = pagedata?.slug || 'aurum';

  const handleExpressInterest = () => {
    const contactEl = document.getElementById('contact') || document.getElementById('trade-desk');
    if (contactEl) {
      contactEl.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    router.push(`/companyprofile/contact?store=${storeSlug}&topic=institutional-partnerships`);
  };

  return (
    <section
      id="corporate-profile"
      className="relative w-full bg-[#060504] text-white font-sans overflow-hidden"
    >
      <div
        ref={ref}
        className="max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-24 lg:py-28"
      >
        {/* SECTION HEADER */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-xl mb-12 sm:mb-14"
        >
          {/* Gold Rule + Eyebrow */}
          <div className="flex items-center gap-3 mb-4">
            <span
              className="w-5 h-[1.5px] shrink-0"
              style={{ backgroundColor: goldAccent }}
            />
            <EditableElement
              targetId="company-portfolio.home.aboutSpotlight.badge"
              componentKey="AboutUsSpotlight"
              elementKey="badge"
              label="Section Eyebrow"
              type="text"
              defaultValue="INVESTMENT SERVICES"
              inline
            >
              {(val) => (
                <span
                  className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.24em]"
                  style={{ color: goldAccent }}
                >
                  {val}
                </span>
              )}
            </EditableElement>
          </div>

          {/* Editorial Serif Title */}
          <h2 className="font-serif font-normal text-[#F5F5F0] text-[clamp(2rem,4vw+0.65rem,3.35rem)] leading-[1.1] tracking-[-0.02em] mb-4">
            <EditableElement
              targetId="company-portfolio.home.aboutSpotlight.title"
              componentKey="AboutUsSpotlight"
              elementKey="title"
              label="Section Serif Title"
              type="text"
              defaultValue="Four Ways We Deploy Capital"
              inline
            >
              {(val) => <>{val}</>}
            </EditableElement>
          </h2>

          {/* Subtitle Description */}
          <EditableElement
            targetId="company-portfolio.home.aboutSpotlight.description"
            componentKey="AboutUsSpotlight"
            elementKey="description"
            label="Section Description"
            type="textarea"
            defaultValue="Every service is structured as a partnership — not a loan. We commit capital in exchange for a share of the return, owning the outcome alongside the businesses we back."
            inline
          >
            {(val) => (
              <p className="text-zinc-400 text-sm sm:text-[15px] leading-[1.75] font-normal max-w-md">
                {val}
              </p>
            )}
          </EditableElement>
        </motion.div>

        {/* UNIFIED ARCHITECTURAL BORDERED FRAME */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.75, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-[6px] border border-amber-500/20 bg-[#090705] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
        >
          {/* 2x2 GRID OF CAPITAL DEPLOYMENT PILLARS */}
          <div className="grid grid-cols-1 md:grid-cols-2">
            {DEFAULT_PILLARS.map((pillar, index) => {
              const IconComponent = pillar.Icon;
              // Border dividers: bottom border on mobile for all except last; on md+, bottom border on top row (0,1) and right border on left column (0,2)
              const isLeftCol = index % 2 === 0;
              const isTopRow = index < 2;

              return (
                <div
                  key={pillar.id}
                  className={`group relative p-7 sm:p-10 lg:p-12 flex flex-col justify-between transition-colors duration-300 hover:bg-amber-500/[0.025] ${
                    isLeftCol ? 'md:border-r md:border-amber-500/15' : ''
                  } ${
                    isTopRow
                      ? 'border-b border-amber-500/15'
                      : index === 2
                      ? 'border-b md:border-b-0 border-amber-500/15'
                      : ''
                  }`}
                >
                  <div>
                    {/* Index Number (01 / 04) */}
                    <div className="font-mono text-[10px] sm:text-[11px] font-medium tracking-[0.2em] text-zinc-500 mb-5">
                      <span style={{ color: goldAccent }}>0{index + 1}</span>
                      <span className="mx-1.5 text-zinc-700">/</span>
                      <span>0{DEFAULT_PILLARS.length}</span>
                    </div>

                    {/* Minimalist Gold Line Icon */}
                    <div
                      className="mb-6 inline-flex items-center justify-center transition-transform duration-300 group-hover:scale-105"
                      style={{ color: goldAccent }}
                    >
                      <IconComponent className="w-7 h-7 stroke-[1.35]" />
                    </div>

                    {/* Serif Pillar Heading */}
                    <h3 className="font-serif text-xl sm:text-2xl font-normal text-[#F5F5F0] leading-[1.22] tracking-[-0.01em] whitespace-pre-line mb-3.5">
                      <EditableElement
                        targetId={`company-portfolio.home.aboutSpotlight.metric${index}.value`}
                        componentKey="AboutUsSpotlight"
                        elementKey="metricValue"
                        label={`Pillar #${index + 1} Title`}
                        type="textarea"
                        defaultValue={pillar.title}
                        inline
                      >
                        {(val) => <>{val}</>}
                      </EditableElement>
                    </h3>

                    {/* Narrative Description */}
                    <EditableElement
                      targetId={`company-portfolio.home.aboutSpotlight.metric${index}.label`}
                      componentKey="AboutUsSpotlight"
                      elementKey="metricLabel"
                      label={`Pillar #${index + 1} Description`}
                      type="textarea"
                      defaultValue={pillar.description}
                      inline
                    >
                      {(val) => (
                        <p className="text-zinc-400 text-xs sm:text-[13.5px] leading-[1.78] font-normal max-w-md">
                          {val}
                        </p>
                      )}
                    </EditableElement>
                  </div>

                  {/* Pill Tags Row */}
                  <div className="flex flex-wrap gap-2 mt-7 pt-1">
                    {pillar.tags.map((tag, tIdx) => (
                      <EditableElement
                        key={tIdx}
                        targetId={`company-portfolio.home.aboutSpotlight.metric${index}.tag${tIdx}`}
                        componentKey="AboutUsSpotlight"
                        elementKey={`metric${index}Tag${tIdx}`}
                        label={`Pillar #${index + 1} Chip #${tIdx + 1}`}
                        type="text"
                        defaultValue={tag}
                        inline
                      >
                        {(val) => (
                          <span className="px-3 py-1 rounded-full border border-amber-500/25 bg-amber-500/[0.04] font-mono text-[9px] sm:text-[10px] font-medium uppercase tracking-[0.16em] text-amber-300/90 group-hover:border-amber-400/45 transition-colors">
                            {val}
                          </span>
                        )}
                      </EditableElement>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* BOTTOM FULL-WIDTH "COMING SOON" INSTITUTIONAL BANNER */}
          <div className="border-t border-amber-500/20 bg-gradient-to-r from-[#130C06] via-[#170E07] to-[#110B06] px-7 sm:px-10 lg:px-12 py-8 sm:py-9 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-2.5">
              {/* Coming Soon Eyebrow */}
              <div className="flex items-center gap-2.5">
                <span
                  className="w-4 h-[1.5px] shrink-0"
                  style={{ backgroundColor: goldAccent }}
                />
                <EditableElement
                  targetId="company-portfolio.home.aboutSpotlight.bannerEyebrow"
                  componentKey="AboutUsSpotlight"
                  elementKey="bannerEyebrow"
                  label="Institutional Banner Eyebrow"
                  type="text"
                  defaultValue="COMING SOON"
                  inline
                >
                  {(val) => (
                    <span
                      className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em]"
                      style={{ color: goldAccent }}
                    >
                      {val}
                    </span>
                  )}
                </EditableElement>
              </div>

              {/* Serif Title */}
              <h3 className="font-serif text-lg sm:text-xl font-normal text-[#F5F5F0]">
                <EditableElement
                  targetId="company-portfolio.home.aboutSpotlight.bannerTitle"
                  componentKey="AboutUsSpotlight"
                  elementKey="bannerTitle"
                  label="Institutional Banner Title"
                  type="text"
                  defaultValue="Institutional Partnerships"
                  inline
                >
                  {(val) => <>{val}</>}
                </EditableElement>
              </h3>

              {/* Description */}
              <EditableElement
                targetId="company-portfolio.home.aboutSpotlight.bannerDescription"
                componentKey="AboutUsSpotlight"
                elementKey="bannerDescription"
                label="Institutional Banner Description"
                type="textarea"
                defaultValue="We are building the framework to partner directly with banks and SACCOs — stepping in to invest in their clients' transactions when those needs fall outside conventional lending mandates, extending what the institution can offer without expanding its balance sheet risk."
                inline
              >
                {(val) => (
                  <p className="text-zinc-400 text-xs sm:text-[13px] leading-[1.72] font-normal">
                    {val}
                  </p>
                )}
              </EditableElement>
            </div>

            {/* Express Interest CTA Button */}
            <div className="shrink-0">
              <button
                onClick={handleExpressInterest}
                className="group inline-flex items-center justify-center gap-2.5 w-full sm:w-auto px-6 py-3.5 rounded-[4px] border border-amber-500/35 bg-amber-500/[0.06] hover:bg-amber-500/15 hover:border-amber-400 font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.18em] transition-all duration-200"
                style={{ color: goldAccent }}
              >
                <EditableElement
                  targetId="company-portfolio.home.aboutSpotlight.ctaText"
                  componentKey="AboutUsSpotlight"
                  elementKey="ctaText"
                  label="Institutional CTA Text"
                  type="text"
                  defaultValue="EXPRESS INTEREST"
                  inline
                >
                  {(val) => <span>{val}</span>}
                </EditableElement>
                <ArrowRightIcon className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1" />
              </button>
            </div>
          </div>
        </motion.div>
      </div>

      {/* BOTTOM GOLD ZIGZAG FILIGREE BORDER */}
      <BottomZigzagBorder color={goldAccent} />
    </section>
  );
}
