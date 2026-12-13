'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { motion, Variants } from 'framer-motion';
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement } from '@/components/site/EditableElement';
import { Award } from '@/types/typings';
import {
  TrophyIcon,
  CheckBadgeIcon,
  ShieldCheckIcon,
  RectangleGroupIcon,
  StarIcon,
} from '@heroicons/react/24/solid';

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08, delayChildren: 0.05 },
  },
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] },
  },
};

interface DefaultAwardItem {
  name: string;
  subtitle: string;
  code: string;
  Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
}

const defaultAwards: DefaultAwardItem[] = [
  {
    name: 'KEBS Standard Certified',
    subtitle: 'National Bureau Quality Mark',
    code: 'KEBS // 2026',
    Icon: CheckBadgeIcon,
  },
  {
    name: 'Industrial Grade 2026',
    subtitle: 'Heavy-Duty Continuous Duty',
    code: 'IND // SPEC',
    Icon: RectangleGroupIcon,
  },
  {
    name: 'High-Load Tested',
    subtitle: 'Verified Torque & Structural Rating',
    code: 'LOAD // MAX',
    Icon: ShieldCheckIcon,
  },
  {
    name: 'Regional Tech Leader',
    subtitle: 'East Africa Supply Excellence',
    code: 'EA // 01',
    Icon: TrophyIcon,
  },
];

export default function IndustrialAccreditations({
  awards,
}: {
  awards?: Award[] | null;
}) {
  const { storeFormData } = useStoreContext();
  const primary = storeFormData?.themeSettings?.primaryColor || '#F59E0B';
  const secondary = storeFormData?.themeSettings?.secondaryColor || '#0EA5E9';

  const awardsToDisplay =
    awards && awards.length > 0 ? awards : defaultAwards;

  // Symmetrical column scaling for 2, 3, or 4+ items
  const gridColsClass =
    awardsToDisplay.length === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : awardsToDisplay.length === 3
      ? 'grid-cols-1 md:grid-cols-3'
      : 'grid-cols-1 xs:grid-cols-2 lg:grid-cols-4';

  return (
    <section
      aria-label="Industrial Accreditations and Compliance"
      className="relative w-full py-14 sm:py-20 lg:py-24 bg-white dark:bg-[#09090b] overflow-hidden border-t border-zinc-100 dark:border-zinc-900 transition-colors duration-300"
    >
      {/* Precision Blueprint Grid Overlay */}
      <div
        className="absolute inset-0 opacity-[0.03] dark:opacity-[0.055] pointer-events-none text-zinc-900 dark:text-white"
        style={{
          backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
          backgroundSize: '36px 36px',
        }}
      />

      {/* Subtle Ambient Brand Spotlight */}
      <div
        className="absolute -top-24 left-1/2 -translate-x-1/2 w-[360px] sm:w-[600px] h-[360px] sm:h-[600px] rounded-full blur-[140px] opacity-12 dark:opacity-18 pointer-events-none"
        style={{ backgroundColor: primary }}
      />

      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8 relative z-10">
        {/* =====================================================================
            HEADER: BALANCED ASYMMETRIC LAYOUT
        ====================================================================== */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 mb-10 sm:mb-14 lg:mb-16 items-end">
          <div className="lg:col-span-7">
            <motion.div
              initial={{ opacity: 0, x: -12 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 'some' }}
              className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.24em] mb-4"
              style={{
                backgroundColor: `${primary}18`,
                borderColor: `${primary}45`,
                color: primary,
              }}
            >
              <StarIcon className="w-3.5 h-3.5 flex-shrink-0" />
              <EditableElement
                targetId="home.awards.badgeText"
                componentKey="AwardsSection"
                elementKey="badgeText"
                label="Awards Badge"
                defaultValue="Audit Compliance"
                inline
              >
                <span>Audit Compliance</span>
              </EditableElement>
            </motion.div>

            <EditableElement
              targetId="home.awards.title"
              componentKey="AwardsSection"
              elementKey="title"
              label="Awards Title"
            >
              <h2 className="text-[clamp(2rem,4.8vw,4.25rem)] font-black text-zinc-900 dark:text-white leading-[0.95] tracking-tight uppercase">
                Built For{' '}
                <span className="block sm:inline text-zinc-400 dark:text-zinc-500">
                  Performance
                </span>
              </h2>
            </EditableElement>
          </div>

          <div className="lg:col-span-5 lg:pb-1">
            <p
              className="text-xs sm:text-sm md:text-base font-medium text-zinc-600 dark:text-zinc-400 leading-relaxed border-l-4 pl-4 sm:pl-5"
              style={{ borderColor: primary }}
            >
              Every tool, fastener, and heavy-duty system in our hardware
              catalog undergoes rigorous field verification and compliance
              auditing for demanding jobsite conditions.
            </p>
          </div>
        </div>

        {/* =====================================================================
            ACCREDITATION CARDS GRID
        ====================================================================== */}
        <motion.div
          className={`grid ${gridColsClass} gap-4 sm:gap-5 lg:gap-6 items-stretch`}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 'some' }}
          variants={containerVariants}
        >
          {awardsToDisplay.map((award: any, idx: number) => (
            <AccreditationCard
              key={award?.id || idx}
              award={award}
              index={idx}
              primary={primary}
              fallbackMeta={defaultAwards[idx % defaultAwards.length]}
            />
          ))}
        </motion.div>

        {/* =====================================================================
            GLOBAL COMPLIANCE CERTIFICATION BAR
        ====================================================================== */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.45 }}
          className="mt-8 sm:mt-12 lg:mt-14 rounded-2xl sm:rounded-3xl bg-gradient-to-r from-zinc-900 via-[#121215] to-zinc-950 dark:from-zinc-900 dark:via-zinc-900 dark:to-black border border-zinc-800/90 p-5 sm:p-8 lg:p-10 shadow-xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 group relative overflow-hidden"
        >
          {/* Top Brand Accent Line */}
          <div
            className="absolute top-0 inset-x-0 h-1"
            style={{ backgroundColor: primary }}
          />

          {/* Left Certification */}
          <div className="flex items-center gap-4 sm:gap-5">
            <div
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl flex items-center justify-center flex-shrink-0 border border-white/10"
              style={{ backgroundColor: `${primary}22` }}
            >
              <ShieldCheckIcon
                className="w-6 h-6 sm:w-7 sm:h-7"
                style={{ color: primary }}
              />
            </div>
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-zinc-400">
                Facility Authentication
              </p>
              <p className="text-lg sm:text-2xl font-black text-white uppercase tracking-tight leading-tight">
                ISO 9001:2026 Certified
              </p>
            </div>
          </div>

          {/* Center Interactive Calibration Bars */}
          <div className="hidden xl:flex items-center gap-2.5">
            {[0, 1, 2, 3, 4].map((step) => (
              <span
                key={step}
                className="w-10 h-1.5 rounded-full bg-white/15 transition-colors duration-500"
                style={{
                  backgroundColor: step < 3 ? primary : undefined,
                }}
              />
            ))}
          </div>

          {/* Divider on Mobile/Tablet */}
          <div className="w-full h-px bg-white/10 lg:hidden" />

          {/* Right Certification */}
          <div className="flex items-center gap-4 sm:gap-5 lg:flex-row-reverse lg:text-right">
            <div
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl flex items-center justify-center flex-shrink-0 border border-white/10"
              style={{ backgroundColor: `${secondary}22` }}
            >
              <CheckBadgeIcon
                className="w-6 h-6 sm:w-7 sm:h-7"
                style={{ color: secondary }}
              />
            </div>
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-zinc-400">
                Compliance Agency
              </p>
              <p className="text-lg sm:text-2xl font-black text-white uppercase tracking-tight leading-tight">
                KEBS Accredited
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

function AccreditationCard({
  award,
  index,
  primary,
  fallbackMeta,
}: {
  award: any;
  index: number;
  primary: string;
  fallbackMeta: DefaultAwardItem;
}) {
  const [hovered, setHovered] = useState(false);
  const src = award?.imageUrl ?? award?.iconUrl;
  const FallbackIcon = fallbackMeta.Icon;

  return (
    <motion.div
      variants={cardVariants}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        borderColor: hovered ? `${primary}66` : undefined,
      }}
      className="group relative rounded-2xl sm:rounded-3xl bg-gradient-to-b from-zinc-50 via-white to-zinc-100/90 dark:from-zinc-900 dark:via-[#121215] dark:to-zinc-950 border border-zinc-200/90 dark:border-zinc-800/90 p-5 sm:p-7 lg:p-8 flex flex-col justify-between overflow-hidden shadow-xs hover:shadow-xl dark:hover:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)] transition-all duration-300 hover:-translate-y-1"
    >
      {/* Top Accent Bar on Hover */}
      <div
        className="absolute top-0 inset-x-0 h-1 origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 z-20"
        style={{ backgroundColor: primary }}
      />

      {/* Ambient Hover Glow */}
      <div
        className="absolute -bottom-16 -right-16 w-40 h-40 rounded-full blur-[75px] opacity-0 group-hover:opacity-20 transition-opacity duration-500 pointer-events-none"
        style={{ backgroundColor: primary }}
      />

      {/* Top Serial Code Row */}
      <div className="flex items-center justify-between gap-2 mb-6 sm:mb-8">
        <span className="font-mono text-[10px] font-bold tracking-widest uppercase text-zinc-400 dark:text-zinc-500">
          REG // 00{index + 1}
        </span>

        <span
          className="px-2 py-0.5 rounded-md font-mono text-[9px] font-extrabold uppercase tracking-wider"
          style={{
            backgroundColor: `${primary}18`,
            color: primary,
          }}
        >
          {fallbackMeta.code}
        </span>
      </div>

      {/* Central Crest / Badge Bay */}
      <div className="my-auto flex flex-col items-center text-center py-2">
        <div
          className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 flex items-center justify-center mb-5 shadow-2xs transition-all duration-300 group-hover:scale-105 group-hover:border-transparent"
          style={{
            backgroundColor: hovered && !src ? primary : undefined,
          }}
        >
          {src ? (
            <div className="relative w-11 h-11 sm:w-14 sm:h-14">
              <Image
                decoding="async"
                src={src}
                alt={award?.name || 'Certification Badge'}
                fill
                sizes="64px"
                className="object-contain grayscale group-hover:grayscale-0 contrast-125 transition-all duration-300"
              />
            </div>
          ) : (
            <FallbackIcon
              className="w-8 h-8 sm:w-9 sm:h-9 transition-colors duration-300"
              style={{ color: hovered ? '#ffffff' : primary }}
            />
          )}
        </div>

        <EditableElement
          targetId={`home.awards.awards.${index}.name`}
          componentKey="AwardsSection"
          elementKey="name"
          label={`Award #${index + 1} Name`}
          defaultValue={award?.name}
          inline
        >
          <h3 className="text-sm sm:text-base lg:text-lg font-black text-zinc-900 dark:text-white uppercase tracking-tight leading-snug">
            {award?.name}
          </h3>
        </EditableElement>

        <p className="mt-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
          {award?.description || fallbackMeta.subtitle}
        </p>
      </div>

      {/* Bottom Verification Indicator */}
      <div className="mt-6 pt-3.5 border-t border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-center gap-1.5">
        {[0, 1, 2].map((dot) => (
          <span
            key={dot}
            className="w-1.5 h-1.5 rounded-full transition-opacity duration-300"
            style={{
              backgroundColor: primary,
              opacity: hovered ? 1 : 0.45 + dot * 0.2,
            }}
          />
        ))}
      </div>
    </motion.div>
  );
}