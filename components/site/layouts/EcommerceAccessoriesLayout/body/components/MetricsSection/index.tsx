'use client';

import React from 'react';
import { motion } from 'framer-motion';
import * as HeroIconsSolid from '@heroicons/react/24/solid';
import { EditableElement } from '@/contexts/EditableContentContext';
import { ICoreValue } from '@/types/typings';
import { useStoreContext } from '@/contexts/StoreContext';

const MetricCard = ({
  title,
  description,
  Icon,
  index,
  color
}: {
  title: string;
  description: string;
  Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  index: number;
  color: string;
}) => {
  return (
    <motion.article
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.08, ease: [0.16, 1, 0.3, 1] }}
      viewport={{ once: true, amount: 0.2 }}
      className="group relative p-6 sm:p-8 bg-zinc-50/80 dark:bg-zinc-900/75 hover:bg-white dark:hover:bg-zinc-900 rounded-2xl sm:rounded-3xl border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm hover:shadow-2xl hover:shadow-zinc-950/10 dark:hover:shadow-black/60 transition-all duration-300 hover:-translate-y-1 overflow-hidden flex flex-col justify-between"
    >
      {/* Top Dynamic Accent Line on Hover */}
      <div
        className="absolute top-0 inset-x-0 h-1 scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-500 z-20"
        style={{ backgroundColor: color }}
      />

      {/* Subtle Ambient Corner Glow */}
      <div
        className="absolute -top-16 -right-16 w-44 h-44 rounded-full opacity-0 group-hover:opacity-20 blur-3xl transition-opacity duration-500 pointer-events-none z-0"
        style={{ backgroundColor: color }}
      />

      <div className="relative z-10">
        {/* Top Row: Icon Chamber + Telemetry Index */}
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="relative w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center rounded-2xl bg-white dark:bg-zinc-950 border border-zinc-200/90 dark:border-zinc-800 shadow-sm group-hover:scale-105 transition-transform duration-300">
            <Icon className="w-6 h-6 sm:w-7 sm:h-7" style={{ color }} />
          </div>

          <span className="font-mono text-xs font-black tracking-wider px-2.5 py-1 rounded-md bg-white/90 dark:bg-zinc-950/90 border border-zinc-200/80 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
            <span style={{ color }}>{String(index + 1).padStart(2, '0')}</span> // STD
          </span>
        </div>

        {/* Title & Description */}
        <div className="space-y-2.5">
          <EditableElement
            targetId={`home.metrics.items.${index}.title`}
            componentKey="MetricsSection"
            elementKey="title"
            label={`Metric ${index + 1} Title`}
            defaultValue={title}
          >
            {(val) => (
              <h3 className="text-xl sm:text-2xl font-black text-zinc-950 dark:text-white uppercase tracking-tight leading-snug">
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
              <p className="text-sm text-zinc-600 dark:text-zinc-300 font-medium leading-relaxed">
                {val ?? description}
              </p>
            )}
          </EditableElement>
        </div>
      </div>

      {/* Bottom RPM Telemetry Bar */}
      <div className="relative z-10 mt-6 pt-4 border-t border-zinc-200/80 dark:border-zinc-800/80">
        <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-500 mb-2">
          <span>Spec Verification</span>
          <span style={{ color }}>100% Active</span>
        </div>
        <div className="w-full h-1.5 bg-zinc-200/80 dark:bg-zinc-800 rounded-full overflow-hidden">
          <div
            className="h-full w-1/3 group-hover:w-full rounded-full transition-all duration-700 ease-out"
            style={{ backgroundColor: color }}
          />
        </div>
      </div>
    </motion.article>
  );
};

export default function AutomotiveMetricsSection({
  coreValues
}: {
  coreValues: ICoreValue[];
}) {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F59E0B';

  const defaultValues = [
    {
      id: '1',
      title: 'OEM Certified',
      description:
        'Genuine aftermarket and factory-spec parts strictly verified for precision fitment and endurance.',
      icon: 'ShieldCheckIcon',
      color: primaryColor
    },
    {
      id: '2',
      title: 'Express Dispatch',
      description:
        'Same-day fulfillment protocols for high-priority performance components and service kits.',
      icon: 'TruckIcon',
      color: primaryColor
    },
    {
      id: '3',
      title: 'Pit-Stop Support',
      description:
        'Experienced automotive technicians on standby for fitment verification and installation guidance.',
      icon: 'WrenchScrewdriverIcon',
      color: primaryColor
    }
  ];

  const valuesToUse = coreValues?.length > 0 ? coreValues : defaultValues;

  const gridColsClass =
    valuesToUse.length === 4
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      : valuesToUse.length === 2
        ? 'grid-cols-1 md:grid-cols-2 max-w-4xl mx-auto'
        : 'grid-cols-1 md:grid-cols-3';

  return (
    <section
      style={{ '--primary-color': primaryColor } as React.CSSProperties}
      className="relative py-14 sm:py-20 lg:py-24 bg-white dark:bg-[#09090b] border-t border-zinc-200/80 dark:border-zinc-900 transition-colors duration-300 overflow-hidden"
    >
      {/* Subtle Architectural Dot Grid */}
      <div
        className="absolute inset-0 opacity-[0.035] dark:opacity-[0.06] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
          backgroundSize: '32px 32px'
        }}
      />

      {/* Ambient Accent Glow */}
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[380px] sm:w-[680px] h-[280px] sm:h-[380px] rounded-full blur-[160px] opacity-10 dark:opacity-15 pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Header: High-Octane Telemetry Title */}
        <div className="flex flex-col items-center text-center mb-10 sm:mb-14 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 shadow-xs mb-4">
            <span
              className="w-2 h-2 rounded-full animate-pulse"
              style={{ backgroundColor: primaryColor }}
            />
            <span className="font-mono text-[10px] sm:text-xs font-black uppercase tracking-[0.22em] text-zinc-700 dark:text-zinc-300">
              Performance Standards
            </span>
          </div>

          <h2 className="text-3xl sm:text-5xl md:text-6xl font-black text-zinc-950 dark:text-white tracking-tight leading-[0.96] uppercase">
            Engineered for{' '}
            <span style={{ color: primaryColor }}>
              Maximum RPM
            </span>
          </h2>
        </div>

        {/* Grid: Proportional Telemetry Pillars */}
        <div className={`grid ${gridColsClass} gap-4 sm:gap-5 lg:gap-6 relative`}>
          {valuesToUse.map((value: any, index: number) => {
            const iconKey = value.icon || 'FireIcon';
            const Icon = (HeroIconsSolid as any)[iconKey] || HeroIconsSolid.FireIcon;

            return (
              <MetricCard
                key={value.id || index}
                index={index}
                title={value.title}
                description={value.description}
                Icon={Icon}
                color={primaryColor}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}