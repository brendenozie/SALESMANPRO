"use client";

import React from 'react';
import { EditableElement } from '@/components/site/EditableElement';
import { motion } from 'framer-motion';
import { useInView } from 'react-intersection-observer';
import { useRouter } from 'next/navigation';
import {
  GlobeAltIcon,
  ShieldCheckIcon,
  TruckIcon,
  CircleStackIcon,
  CubeIcon,
  ChartBarIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/outline';

export interface ICoreValue {
  id?: string;
  title: string;
  description: string | null;
  icon: string | null;
}

interface Pillar {
  id: string;
  title: string;
  description: string;
  Icon: React.ElementType<React.SVGProps<SVGSVGElement>>;
}

const iconMap: Record<string, React.ElementType<React.SVGProps<SVGSVGElement>>> = {
  CircleStackIcon,
  CubeIcon,
  TruckIcon,
  ShieldCheckIcon,
  ChartBarIcon,
  GlobeAltIcon,
};

const corporatePillars: Pillar[] = [
  {
    id: 'pillar-1',
    title: 'Outcome-Aligned Capital',
    description:
      'We structure partnerships around shared success and commercial alignment rather than rigid debt repayments or punitive interest schedules.',
    Icon: CircleStackIcon,
  },
  {
    id: 'pillar-2',
    title: 'Transaction-Level Execution',
    description:
      'Capital is deployed directly into verified trade cycles, supply movements, and growth milestones with clear accountability at every stage.',
    Icon: CubeIcon,
  },
  {
    id: 'pillar-3',
    title: 'Cross-Border & Corridor Reach',
    description:
      'Operating out of Nairobi with deep regional insight across East and Southern Africa to connect local enterprises with broader commercial markets.',
    Icon: GlobeAltIcon,
  },
  {
    id: 'pillar-4',
    title: 'Disciplined Due Diligence',
    description:
      'Every opportunity is evaluated on cash-flow fundamentals, counterparty credibility, operational readiness, and clear value-creation pathways.',
    Icon: ShieldCheckIcon,
  },
  {
    id: 'pillar-5',
    title: 'Structured Risk Governance',
    description:
      'Practical safeguards, milestone-based tranches, and structured oversight protect capital while giving partners room to execute.',
    Icon: ChartBarIcon,
  },
  {
    id: 'pillar-6',
    title: 'End-to-End Logistics & Settlement',
    description:
      'Coordinated structuring across trade documentation, fulfillment milestones, and transparent settlement so deals move from commitment to completion.',
    Icon: TruckIcon,
  },
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08 },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] },
  },
};

function BottomZigzagBorder({ color }: { color: string }) {
  return (
    <div aria-hidden="true" className="w-full h-[7px] overflow-hidden opacity-75 select-none">
      <svg className="w-full h-full block" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="pillars-zigzag-bottom" width="14" height="7" patternUnits="userSpaceOnUse">
            <polyline points="0,7 7,1 14,7" fill="none" stroke={color} strokeWidth="1.25" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#pillars-zigzag-bottom)" />
      </svg>
    </div>
  );
}

interface CorporatePillarsProps {
  pagedata?: {
    companyName?: string;
    slug?: string;
    themeSettings?: { primaryColor?: string };
    companyDescription?: string;
    companyTagline?: string;
    sectionSubtitle?: string | null | undefined;
    sectionTitle?: string | null | undefined;
    sectionDescription?: string | null | undefined;
    CoreValues?: ICoreValue[];
  };
}

export default function CorporatePillarsSection({ pagedata }: CorporatePillarsProps) {
  const router = useRouter();
  const [ref, inView] = useInView({ triggerOnce: true, threshold: 0.1 });

  const goldAccent = pagedata?.themeSettings?.primaryColor || '#EAB308';
  const storeSlug = pagedata?.slug || 'orchid-bridge';

  const sectionEyebrow =
    pagedata?.sectionSubtitle || 'OPERATIONAL ARCHITECTURE';
  const sectionHeadline =
    pagedata?.sectionTitle || 'Built for $Disciplined$ Execution';
  const sectionNarrative =
    pagedata?.sectionDescription ||
    'We combine structured capital, practical underwriting, and regional market insight to back credible businesses and high-value transactions across East and Southern Africa.';

  const featuresToRender: Pillar[] =
    pagedata?.CoreValues && pagedata.CoreValues.length > 0
      ? pagedata.CoreValues.map((value, idx) => ({
        id: value.id || `dynamic-pillar-${idx}`,
        title: value.title,
        description: value.description || '',
        Icon: value.icon && iconMap[value.icon] ? iconMap[value.icon] : GlobeAltIcon,
      }))
      : corporatePillars;

  const total = featuresToRender.length;

  const renderFormattedTitle = (rawText: string) => {
    return rawText.split('\n').map((line, i, arr) => {
      if (!line.trim()) return null;
      const segments = line.split('$');
      return (
        <React.Fragment key={i}>
          {segments.map((segment, idx) =>
            idx % 2 === 1 ? (
              <span key={idx} className="italic font-normal" style={{ color: goldAccent }}>
                {segment}
              </span>
            ) : (
              <React.Fragment key={idx}>{segment}</React.Fragment>
            )
          )}
          {i < arr.length - 1 && <br />}
        </React.Fragment>
      );
    });
  };

  const handlePillarClick = () => {
    const targetEl =
      document.getElementById('services-portfolio') || document.getElementById('contact');
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    router.push(`/companyprofile/services?store=${storeSlug}`);
  };

  return (
    <section
      id="operations"
      className="relative w-full bg-[#060504] text-white font-sans overflow-hidden"
    >
      {/* Subtle Ambient Gold Radial Glow & Architectural Grid */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div
          className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[85vw] max-w-[920px] h-[460px] rounded-full opacity-[0.07] blur-[140px]"
          style={{
            background: `radial-gradient(circle, ${goldAccent} 0%, transparent 70%)`,
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '96px 96px',
          }}
        />
      </div>

      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-24 lg:py-28 relative z-10">
        {/* EDITORIAL SECTION HEADER */}
        <div className="max-w-3xl mb-14 sm:mb-16 space-y-4">
          {/* Gold Rule + Eyebrow */}
          <div className="flex items-center gap-3">
            <span className="w-5 h-[1.5px] shrink-0" style={{ backgroundColor: goldAccent }} />
            <EditableElement
              targetId="company-portfolio.home.coreHighlights.badge"
              componentKey="CoreHighlightsSection"
              elementKey="badge"
              label="Core Highlights Badge"
              type="text"
              defaultValue={sectionEyebrow}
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
          <h2 className="font-serif font-normal text-[#F5F5F0] text-[clamp(2rem,4.2vw+0.65rem,3.45rem)] leading-[1.1] tracking-[-0.02em]">
            <EditableElement
              targetId="company-portfolio.home.coreHighlights.title"
              componentKey="CoreHighlightsSection"
              elementKey="title"
              label="Core Highlights Title (wrap words in $...$ for gold italic)"
              type="textarea"
              defaultValue={sectionHeadline}
              inline
            >
              {(val) => <>{renderFormattedTitle(val || sectionHeadline)}</>}
            </EditableElement>
          </h2>

          {/* Narrative Copy */}
          <EditableElement
            targetId="company-portfolio.home.coreHighlights.description"
            componentKey="CoreHighlightsSection"
            elementKey="description"
            label="Core Highlights Description"
            type="textarea"
            defaultValue={sectionNarrative}
            inline
          >
            {(val) => (
              <p className="text-zinc-400 text-sm sm:text-[15px] font-normal leading-[1.78] max-w-2xl">
                {val}
              </p>
            )}
          </EditableElement>
        </div>

        {/* UNIFIED ARCHITECTURAL BORDERED PILLARS GRID */}
        <motion.div
          ref={ref}
          variants={containerVariants}
          initial="hidden"
          animate={inView ? 'visible' : 'hidden'}
          className="rounded-[6px] border border-amber-500/20 bg-[#090705] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.75)] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
        >
          {featuresToRender.map((pillar, idx) => {
            const IconComponent = pillar.Icon;
            const isLastOverall = idx === total - 1;
            const isLastInLgRow = (idx + 1) % 3 === 0;
            const isInLastLgRow = idx >= Math.floor((total - 1) / 3) * 3;
            const isLastInMdRow = (idx + 1) % 2 === 0;
            const isInLastMdRow = idx >= Math.floor((total - 1) / 2) * 2;

            const borderClasses = [
              !isLastOverall ? 'border-b border-amber-500/15' : '',
              !isLastInMdRow ? 'md:border-b border-amber-500/15' : 'md:border-b-0',
              !isLastInMdRow && !isLastInLgRow ? '' : '',
              !isLastInMdRow ? 'md:border-r md:border-amber-500/15' : 'md:border-r-0',
              !isLastInLgRow ? 'lg:border-r lg:border-amber-500/15' : 'lg:border-r-0',
              isInLastLgRow ? 'lg:border-b-0' : 'lg:border-b lg:border-amber-500/15',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <motion.div
                key={pillar.id}
                variants={cardVariants}
                onClick={handlePillarClick}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handlePillarClick();
                  }
                }}
                className={`group relative p-7 sm:p-9 lg:p-10 flex flex-col justify-between transition-colors duration-300 hover:bg-amber-500/[0.025] cursor-pointer ${borderClasses}`}
              >
                {/* Top Hover Accent Bar */}
                <span
                  className="absolute top-0 left-0 w-0 group-hover:w-full h-[1.5px] transition-all duration-500"
                  style={{ backgroundColor: goldAccent }}
                />

                <div>
                  {/* Index & Gold Line Icon Row */}
                  <div className="flex items-center justify-between mb-6">
                    <div
                      className="w-10 h-10 rounded-[6px] border border-amber-500/20 bg-amber-500/[0.06] flex items-center justify-center transition-transform duration-300 group-hover:scale-105"
                      style={{ color: goldAccent }}
                    >
                      <IconComponent className="w-5 h-5 stroke-[1.5]" />
                    </div>

                    <span className="font-mono text-[10px] sm:text-[11px] tracking-[0.2em] text-zinc-500 select-none">
                      <span style={{ color: goldAccent }}>0{idx + 1}</span>
                      <span className="mx-1 text-zinc-700">/</span>
                      <span>{String(total).padStart(2, '0')}</span>
                    </span>
                  </div>

                  {/* Serif Pillar Title */}
                  <EditableElement
                    targetId={`company-portfolio.home.coreHighlights.pillar${idx}.title`}
                    componentKey="CoreHighlightsSection"
                    elementKey="pillarTitle"
                    label={`Pillar #${idx + 1} Title`}
                    type="text"
                    defaultValue={pillar.title}
                    inline
                  >
                    {(val) => (
                      <h3 className="font-serif text-xl sm:text-2xl font-normal text-[#F5F5F0] group-hover:text-white tracking-[-0.01em] leading-snug mb-3 transition-colors">
                        {val}
                      </h3>
                    )}
                  </EditableElement>

                  {/* Pillar Description */}
                  <EditableElement
                    targetId={`company-portfolio.home.coreHighlights.pillar${idx}.description`}
                    componentKey="CoreHighlightsSection"
                    elementKey="pillarDescription"
                    label={`Pillar #${idx + 1} Description`}
                    type="textarea"
                    defaultValue={pillar.description}
                    inline
                  >
                    {(val) => (
                      <p className="text-zinc-400 text-xs sm:text-[13.5px] leading-[1.78] font-normal group-hover:text-zinc-300 transition-colors">
                        {val}
                      </p>
                    )}
                  </EditableElement>
                </div>

                {/* Bottom Action Cue */}
                <div className="mt-8 pt-4 border-t border-amber-500/15 flex items-center justify-between font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-400 group-hover:text-white transition-colors">
                  <span>Explore Pillar</span>
                  <ArrowRightIcon
                    className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1"
                    style={{ color: goldAccent }}
                  />
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      </div>

      {/* BOTTOM GOLD ZIGZAG FILIGREE BORDER */}
      <BottomZigzagBorder color={goldAccent} />
    </section>
  );
}