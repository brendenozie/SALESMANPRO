'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { EditableElement } from '@/contexts/EditableContentContext';
import * as HeroIconsSolid from '@heroicons/react/24/solid';
import { ICoreValue } from '@/types/typings';
import { useStoreContext } from '@/contexts/StoreContext';

interface MetricCardProps {
  title: string;
  description: string;
  Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  index: number;
  color: string;
  statLabel?: string;
}

const MetricCard = ({
  title,
  description,
  Icon,
  index,
  color,
  statLabel,
}: MetricCardProps) => {
  const [hovered, setHovered] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: index * 0.08, ease: [0.16, 1, 0.3, 1] }}
      viewport={{ once: true, amount: 'some' }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        borderColor: hovered ? `${color}66` : undefined,
      }}
      className="group relative h-full rounded-2xl sm:rounded-3xl bg-gradient-to-b from-white via-zinc-50/70 to-zinc-100/80 dark:from-zinc-900 dark:via-[#121215] dark:to-zinc-950 border border-zinc-200/90 dark:border-zinc-800/90 p-6 sm:p-8 lg:p-10 flex flex-col justify-between overflow-hidden shadow-xs hover:shadow-xl dark:hover:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)] transition-all duration-300 hover:-translate-y-1"
    >
      {/* Top Accent Edge Bar on Hover */}
      <div
        className="absolute top-0 inset-x-0 h-1 origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 z-20"
        style={{ backgroundColor: color }}
      />

      {/* Subtle Ambient Corner Glow */}
      <div
        className="absolute -top-16 -right-16 w-44 h-44 rounded-full blur-[80px] opacity-0 group-hover:opacity-20 transition-opacity duration-500 pointer-events-none"
        style={{ backgroundColor: color }}
      />

      <div>
        {/* Top Row: Icon Badge + Spec Telemetry */}
        <div className="flex items-center justify-between gap-4 mb-6 sm:mb-8">
          <div
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl flex items-center justify-center border border-zinc-200/80 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 transition-all duration-300 group-hover:scale-105 group-hover:border-transparent shadow-2xs"
            style={{
              backgroundColor: hovered ? color : undefined,
            }}
          >
            <Icon
              className="w-6 h-6 sm:w-7 sm:h-7 transition-colors duration-300"
              style={{ color: hovered ? '#ffffff' : color }}
            />
          </div>

          <div className="text-right">
            <span className="block font-mono text-[10px] font-bold tracking-widest uppercase text-zinc-400 dark:text-zinc-500">
              SLA // 0{index + 1}
            </span>
            {statLabel && (
              <span
                className="inline-block mt-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-extrabold uppercase tracking-wider"
                style={{
                  backgroundColor: `${color}1A`,
                  color,
                }}
              >
                {statLabel}
              </span>
            )}
          </div>
        </div>

        {/* Title & Description */}
        <div className="space-y-2.5 sm:space-y-3">
          <EditableElement
            targetId={`home.metrics.items.${index}.title`}
            componentKey="MetricsSection"
            elementKey="title"
            label={`Metric ${index + 1} Title`}
            defaultValue={title}
          >
            {(val) => (
              <h3 className="text-lg sm:text-xl lg:text-2xl font-black text-zinc-900 dark:text-white uppercase tracking-tight leading-snug">
                {val ?? title}
              </h3>
            )}
          </EditableElement>

          <EditableElement
            targetId={`home.metrics.items.${index}.description`}
            componentKey="MetricsSection"
            elementKey="description"
            label={`Metric ${index + 1} Description`}
            type="textarea"
            defaultValue={description}
          >
            {(val) => (
              <p className="text-xs sm:text-sm font-medium text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {val ?? description}
              </p>
            )}
          </EditableElement>
        </div>
      </div>

      {/* Bottom Status Rail */}
      <div className="mt-7 sm:mt-8 pt-4 border-t border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className="w-1.5 h-1.5 rounded-full animate-pulse"
            style={{ backgroundColor: color }}
          />
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
            Verified Standard
          </span>
        </div>

        <div className="w-16 h-1.5 rounded-full bg-zinc-200/80 dark:bg-zinc-800 overflow-hidden">
          <div
            className="h-full w-1/2 group-hover:w-full rounded-full transition-all duration-500"
            style={{ backgroundColor: color }}
          />
        </div>
      </div>
    </motion.div>
  );
};

export default function HardwareMetricsSection({
  coreValues,
}: {
  coreValues: ICoreValue[];
}) {
  const { storeFormData } = useStoreContext();
  const primary = storeFormData?.themeSettings?.primaryColor || '#F59E0B';

  const defaultValues = [
    {
      id: '1',
      title: 'Tactical Security',
      description:
        'Encrypted trade-portal architecture and verified supplier invoicing for bulk procurement.',
      icon: 'ShieldCheckIcon',
      statLabel: '256-BIT SSL',
    },
    {
      id: '2',
      title: 'Site Logistics',
      description:
        'Same-day regional dispatch and coordinated heavy-equipment delivery straight to your jobsite.',
      icon: 'TruckIcon',
      statLabel: '24/7 DISPATCH',
    },
    {
      id: '3',
      title: 'ISO Certified',
      description:
        'Full compliance with international industrial safety, torque, and structural load standards.',
      icon: 'CheckBadgeIcon',
      statLabel: 'ISO-9001',
    },
  ];

  const valuesToUse =
    coreValues && coreValues.length > 0 ? coreValues : defaultValues;

  // Adaptive grid columns based on count so 2, 3, or 4 items stay symmetrical
  const gridColsClass =
    valuesToUse.length === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : valuesToUse.length >= 4
      ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'
      : 'grid-cols-1 md:grid-cols-3';

  return (
    <section
      aria-label="Service Level Guarantees and Standards"
      className="relative w-full py-14 sm:py-20 lg:py-24 bg-zinc-50 dark:bg-[#09090b] border-t border-zinc-200/80 dark:border-zinc-900 overflow-hidden transition-colors duration-300"
    >
      {/* Precision Blueprint Grid Overlay */}
      <div
        className="absolute inset-0 opacity-[0.03] dark:opacity-[0.055] pointer-events-none text-zinc-900 dark:text-white"
        style={{
          backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
          backgroundSize: '36px 36px',
        }}
      />

      {/* Ambient Brand Spotlight */}
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[360px] sm:w-[640px] h-[360px] sm:h-[640px] rounded-full blur-[140px] opacity-10 dark:opacity-15 pointer-events-none"
        style={{ backgroundColor: primary }}
      />

      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8 relative z-10">
        {/* =====================================================================
            SECTION HEADER
        ====================================================================== */}
        <div className="flex flex-col items-center text-center max-w-3xl mx-auto mb-10 sm:mb-14 lg:mb-16">
          <div
            className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.24em] mb-4"
            style={{
              backgroundColor: `${primary}18`,
              borderColor: `${primary}45`,
              color: primary,
            }}
          >
            <HeroIconsSolid.ShieldCheckIcon className="w-3.5 h-3.5 flex-shrink-0" />
            <span>Service Level Agreement</span>
          </div>

          <h2 className="text-[clamp(2rem,4.8vw,4.25rem)] font-black text-zinc-900 dark:text-white tracking-tight leading-[0.96] uppercase">
            Engineered For{' '}
            <span className="block text-zinc-400 dark:text-zinc-500">
              Extreme Performance
            </span>
          </h2>
        </div>

        {/* =====================================================================
            RESPONSIVE METRIC CARDS GRID
        ====================================================================== */}
        <div className={`grid ${gridColsClass} gap-4 sm:gap-5 lg:gap-6 items-stretch`}>
          {valuesToUse.map((value: any, index: number) => {
            const iconKey = value.icon || 'BoltIcon';
            const Icon =
              (HeroIconsSolid as any)[iconKey] || HeroIconsSolid.BoltIcon;
            const fallbackStat = defaultValues[index]?.statLabel;

            return (
              <MetricCard
                key={value.id || index}
                index={index}
                title={value.title}
                description={value.description}
                Icon={Icon}
                color={value.color || primary}
                statLabel={value.statLabel || fallbackStat}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}