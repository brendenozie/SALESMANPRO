'use client';

import React from 'react';
import { EditableElement } from '@/components/site/EditableElement';
import { motion } from 'framer-motion';
import { useInView } from 'react-intersection-observer';
import {
  CurrencyDollarIcon,
  GlobeAsiaAustraliaIcon,
  ShieldCheckIcon,
  CpuChipIcon,
  ChartBarIcon,
  BriefcaseIcon,
  TrophyIcon,
  StarIcon,
} from '@heroicons/react/24/outline';

// --- TYPES & INTERFACES ---
export interface Stat {
  id?: string;
  label: string;
  value: number | string;
  icon?: string | null;
  suffix?: string | null;
  prefix?: string | null;
  order?: number;
}

export interface Metric {
  id?: string;
  value: any;
  unit?: string | null;
  label: string;
  icon?: string | null;
  order?: number;
}

export interface Award {
  id?: string;
  name: string;
  organization?: string | null;
  year?: number | null;
  category?: string | null;
  iconUrl?: string;
  order?: number;
}

interface ComponentProps {
  pagedata?: {
    name?: string;
    themeSettings?: any;
    stats?: Stat[] | null;
    metrics?: Metric[] | null;
    awards?: Award[] | null;
  };
}

interface UnifiedMetric {
  id: string;
  value: string;
  label: string;
  order: number;
  Icon: React.ElementType<React.SVGProps<SVGSVGElement>>;
}

// --- ICON REGISTRY ---
const iconMap: Record<string, React.ElementType<React.SVGProps<SVGSVGElement>>> = {
  CurrencyDollarIcon,
  GlobeAsiaAustraliaIcon,
  ShieldCheckIcon,
  CpuChipIcon,
  ChartBarIcon,
  BriefcaseIcon,
  TrophyIcon,
  StarIcon,
};

const defaultIcons = [CurrencyDollarIcon, GlobeAsiaAustraliaIcon, CpuChipIcon, ShieldCheckIcon];

// --- FALLBACK STATIC DATA ---
const fallbackPerformanceMetrics: UnifiedMetric[] = [
  {
    id: 'gt-metric-1',
    value: '$480M+',
    label: 'Settled Transactional Cleared Value',
    order: 1,
    Icon: CurrencyDollarIcon,
  },
  {
    id: 'gt-metric-2',
    value: '14',
    label: 'Active Sovereign Corridors',
    order: 2,
    Icon: GlobeAsiaAustraliaIcon,
  },
  {
    id: 'gt-metric-3',
    value: '99.84%',
    label: 'On-Time Operational Fulfillment',
    order: 3,
    Icon: CpuChipIcon,
  },
  {
    id: 'gt-metric-4',
    value: 'Tier-1',
    label: 'Regulatory Audit Classification',
    order: 4,
    Icon: ShieldCheckIcon,
  },
];

// --- ANIMATION VARIANTS ---
const gridContainerVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08, delayChildren: 0.1 } },
};

const metricTileVariants = {
  hidden: { opacity: 0, y: 22 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.65, ease: [0.16, 1, 0.3, 1] },
  },
};

function BottomZigzagBorder({ color }: { color: string }) {
  return (
    <div aria-hidden="true" className="w-full h-[7px] overflow-hidden opacity-75 select-none">
      <svg className="w-full h-full block" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="ledger-zigzag-bottom" width="14" height="7" patternUnits="userSpaceOnUse">
            <polyline points="0,7 7,1 14,7" fill="none" stroke={color} strokeWidth="1.25" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#ledger-zigzag-bottom)" />
      </svg>
    </div>
  );
}

// --- DATA CELL COMPONENT ---
const MetricTile = ({
  metric,
  index,
  total,
  goldAccent,
  cellBorderClass,
}: {
  metric: UnifiedMetric;
  index: number;
  total: number;
  goldAccent: string;
  cellBorderClass: string;
}) => {
  const IconComponent = metric.Icon;

  return (
    <motion.div
      variants={metricTileVariants}
      className={`group relative bg-[#090705] p-7 sm:p-9 lg:p-10 flex flex-col justify-between overflow-hidden transition-colors duration-300 hover:bg-amber-500/[0.025] w-full ${cellBorderClass}`}
    >
      {/* Subtle Top Hover Indicator Line */}
      <span
        className="absolute top-0 left-0 w-0 group-hover:w-full h-[1.5px] transition-all duration-500"
        style={{ backgroundColor: goldAccent }}
      />

      <div>
        {/* Top Row: Gold Icon Badge & Monospace Index */}
        <div className="flex items-center justify-between mb-8">
          <div
            className="w-10 h-10 rounded-[6px] border border-amber-500/20 bg-amber-500/[0.06] flex items-center justify-center transition-transform duration-300 group-hover:scale-105"
            style={{ color: goldAccent }}
          >
            <IconComponent className="w-5 h-5 stroke-[1.5]" />
          </div>

          <span className="font-mono text-[10px] sm:text-[11px] tracking-[0.2em] text-zinc-500 select-none">
            <span style={{ color: goldAccent }}>0{metric.order}</span>
            <span className="mx-1 text-zinc-700">/</span>
            <span>0{total}</span>
          </span>
        </div>

        {/* Gold Serif Value */}
        <EditableElement
          targetId={`company-portfolio.home.impactStats.metric${index}.value`}
          componentKey="ImpactStatsSection"
          elementKey="metricValue"
          label={`Stat #${index + 1} Value`}
          type="text"
          defaultValue={metric.value}
          inline
        >
          {(val) => (
            <h3
              style={{ color: goldAccent }}
              className="font-serif text-3xl sm:text-4xl lg:text-[42px] font-normal tracking-[-0.02em] leading-[1.08] break-words transition-transform duration-300 group-hover:translate-x-0.5"
            >
              {val}
            </h3>
          )}
        </EditableElement>
      </div>

      {/* Uppercase Monospace Caption */}
      <EditableElement
        targetId={`company-portfolio.home.impactStats.metric${index}.label`}
        componentKey="ImpactStatsSection"
        elementKey="metricLabel"
        label={`Stat #${index + 1} Label`}
        type="text"
        defaultValue={metric.label}
        inline
      >
        {(val) => (
          <p className="mt-6 pt-4 border-t border-amber-500/15 font-mono text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.16em] leading-[1.6] text-zinc-400 group-hover:text-zinc-200 transition-colors">
            {val}
          </p>
        )}
      </EditableElement>
    </motion.div>
  );
};

// --- MAIN DASHBOARD SECTION ---
export default function PerformanceMetricsDashboard({ pagedata }: ComponentProps) {
  const [ref, inView] = useInView({ triggerOnce: true, threshold: 0.1 });

  const goldAccent = pagedata?.themeSettings?.primaryColor || '#EAB308';
  const sectionTitle = 'Delivering Results at Scale';
  const firmName = pagedata?.name || 'Orchid Bridge Limited';

  // --- 1. NORMALIZATION & AGGREGATION PIPELINE ---
  const normalizedMetrics = (pagedata?.metrics || []).map((m) => ({
    id: m.id,
    value: `${m.value || ''}${m.unit || ''}`.trim(),
    label: m.label,
    icon: m.icon,
    order: m.order ?? 99,
  }));

  const normalizedStats = (pagedata?.stats || []).map((s) => ({
    id: s.id,
    value: `${s.prefix || ''}${s.value || ''}${s.suffix || ''}`.trim(),
    label: s.label,
    icon: s.icon,
    order: s.order ?? 99,
  }));

  const normalizedAwards = (pagedata?.awards || []).map((a) => ({
    id: a.id,
    value: a.name,
    label:
      [a.category, a.organization, a.year].filter(Boolean).join(' • ') ||
      'Industry Recognition',
    icon: 'TrophyIcon',
    order: a.order ?? 99,
  }));

  // --- 2. MERGE & CAP PIPELINE ---
  const pooledData = [...normalizedMetrics, ...normalizedStats, ...normalizedAwards]
    .sort((a, b) => a.order - b.order)
    .slice(0, 4);

  // --- 3. FINAL MAP TO COMPONENT PROPS ---
  const finalMetrics: UnifiedMetric[] =
    pooledData.length > 0
      ? pooledData.map((item, index) => {
          const iconKey = item.icon || '';
          const SelectedIcon =
            iconMap[iconKey] || defaultIcons[index % defaultIcons.length];
          return {
            id: item.id || `pooled-${index}`,
            value: item.value,
            label: item.label,
            order: item.order !== 99 ? item.order : index + 1,
            Icon: SelectedIcon,
          };
        })
      : fallbackPerformanceMetrics;

  // --- 4. DYNAMIC ARCHITECTURAL GRID CLASSES & INTERIOR DIVIDERS ---
  const itemCount = finalMetrics.length;
  let dynamicGridClass = 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';
  let containerWidth = 'max-w-[1360px]';

  if (itemCount === 1) {
    dynamicGridClass = 'grid-cols-1';
    containerWidth = 'max-w-2xl';
  } else if (itemCount === 2) {
    dynamicGridClass = 'grid-cols-1 sm:grid-cols-2';
    containerWidth = 'max-w-4xl';
  } else if (itemCount === 3) {
    dynamicGridClass = 'grid-cols-1 sm:grid-cols-3';
    containerWidth = 'max-w-6xl';
  }

  const getCellDividerClasses = (idx: number, count: number) => {
    const classes: string[] = [];
    // Mobile vertical stacking divider
    if (idx < count - 1) {
      classes.push('border-b border-amber-500/15');
    }
    if (count === 4) {
      // 2x2 on sm, 4x1 on lg
      if (idx >= 2) classes.push('sm:border-b-0');
      classes.push('lg:border-b-0');
      if (idx % 2 === 0) classes.push('sm:border-r sm:border-amber-500/15');
      if (idx < 3) classes.push('lg:border-r lg:border-amber-500/15');
    } else if (count === 3) {
      classes.push('sm:border-b-0');
      if (idx < 2) classes.push('sm:border-r sm:border-amber-500/15');
    } else if (count === 2) {
      classes.push('sm:border-b-0');
      if (idx === 0) classes.push('sm:border-r sm:border-amber-500/15');
    }
    return classes.join(' ');
  };

  return (
    <section
      id="performance-ledger"
      className="relative w-full bg-[#060504] text-white font-sans overflow-hidden"
    >
      {/* Subtle Ambient Gold Radial Glow & Fine Architectural Grid */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[80vw] max-w-[900px] h-[450px] rounded-full opacity-[0.07] blur-[140px]"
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
        {/* EDITORIAL HEADER BLOCK */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-end mb-14 sm:mb-16">
          <div className="lg:col-span-5">
            {/* Gold Rule + Monospace Eyebrow */}
            <div className="flex items-center gap-3 mb-4">
              <span
                className="w-5 h-[1.5px] shrink-0"
                style={{ backgroundColor: goldAccent }}
              />
              <EditableElement
                targetId="company-portfolio.home.impactStats.badge"
                componentKey="ImpactStatsSection"
                elementKey="badge"
                label="Impact Stats Badge"
                type="text"
                defaultValue="AUDITED CAPITAL & PERFORMANCE"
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

            {/* Editorial Serif Headline */}
            <h2 className="font-serif font-normal text-[#F5F5F0] text-[clamp(2rem,4vw+0.65rem,3.35rem)] leading-[1.1] tracking-[-0.02em]">
              <EditableElement
                targetId="company-portfolio.home.impactStats.title"
                componentKey="ImpactStatsSection"
                elementKey="title"
                label="Impact Stats Title"
                type="text"
                defaultValue={sectionTitle}
                inline
              >
                {(val) => <>{val}</>}
              </EditableElement>
            </h2>
          </div>

          {/* Right Narrative Column */}
          <div className="lg:col-span-7 lg:border-l lg:border-amber-500/20 lg:pl-10">
            <EditableElement
              targetId="company-portfolio.home.impactStats.description"
              componentKey="ImpactStatsSection"
              elementKey="description"
              label="Impact Stats Description"
              type="textarea"
              defaultValue={`The strength of our partnerships is built on disciplined underwriting, transparent governance, and direct alignment with outcomes. Every transaction is structured for clarity, speed, and shared value across the markets served by ${firmName}.`}
              inline
            >
              {(val) => (
                <p className="text-zinc-400 text-sm sm:text-[15px] font-normal leading-[1.78]">
                  {val}
                </p>
              )}
            </EditableElement>
          </div>
        </div>

        {/* UNIFIED ARCHITECTURAL LEDGER MATRIX */}
        <div className={`mx-auto w-full ${containerWidth}`}>
          <motion.div
            ref={ref}
            variants={gridContainerVariants}
            initial="hidden"
            animate={inView ? 'visible' : 'hidden'}
            className={`grid rounded-[6px] border border-amber-500/20 bg-[#090705] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.75)] ${dynamicGridClass}`}
          >
            {finalMetrics.map((metric, index) => (
              <MetricTile
                key={metric.id}
                metric={metric}
                index={index}
                total={itemCount}
                goldAccent={goldAccent}
                cellBorderClass={getCellDividerClasses(index, itemCount)}
              />
            ))}
          </motion.div>
        </div>
      </div>

      {/* BOTTOM GOLD ZIGZAG FILIGREE BORDER */}
      <BottomZigzagBorder color={goldAccent} />
    </section>
  );
}