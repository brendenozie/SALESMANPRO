'use client';

import React from 'react';
import Image from 'next/image';
import { motion, Variants } from 'framer-motion';
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement } from '@/components/site/EditableElement';
import { Award } from '@/types/typings';
import {
  TrophyIcon,
  CheckBadgeIcon,
  ShieldCheckIcon,
  Cog8ToothIcon,
  FireIcon,
  SparklesIcon
} from '@heroicons/react/24/solid';

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08, delayChildren: 0.06 }
  }
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 140, damping: 20 }
  }
};

export default function AutomotiveAccreditations({ awards }: { awards?: Award[] | null }) {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F59E0B';

  const defaultAwards = [
    {
      name: 'KEBS Auto Certified',
      code: 'KEBS-STD',
      detail: 'Regional Road Compliance',
      icon: CheckBadgeIcon
    },
    {
      name: 'OEM Standard 2026',
      code: 'ISO-TS16949',
      detail: 'Factory Tolerance Spec',
      icon: Cog8ToothIcon
    },
    {
      name: 'Track-Tested Durability',
      code: 'DYNO-VER',
      detail: 'High-Load Endurance',
      icon: ShieldCheckIcon
    },
    {
      name: 'Performance Leader',
      code: 'EA-TIER1',
      detail: 'Top Rated Parts Supplier',
      icon: TrophyIcon
    }
  ];

  const awardsToDisplay = awards && awards.length > 0 ? awards : defaultAwards;

  return (
    <section
      style={{ '--primary-color': primaryColor } as React.CSSProperties}
      className="relative py-14 sm:py-20 lg:py-24 bg-zinc-50/70 dark:bg-[#09090b] border-t border-zinc-200/80 dark:border-zinc-900 transition-colors duration-300 overflow-hidden"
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
        className="absolute -top-24 right-[15%] w-[380px] sm:w-[600px] h-[380px] sm:h-[600px] rounded-full blur-[160px] opacity-10 dark:opacity-15 pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Header: High-Contrast Split Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 mb-10 sm:mb-14 items-end">
          <div className="lg:col-span-7">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 shadow-xs mb-4"
            >
              <FireIcon className="w-4 h-4 animate-pulse" style={{ color: primaryColor }} />
              <EditableElement
                targetId="home.awards.badgeText"
                componentKey="AwardsSection"
                elementKey="badgeText"
                label="Awards Badge"
                defaultValue="Quality Assurance"
                inline
              >
                <span className="font-mono text-[10px] sm:text-xs font-black uppercase tracking-[0.22em] text-zinc-700 dark:text-zinc-300">
                  Quality Assurance
                </span>
              </EditableElement>
            </motion.div>

            <EditableElement
              targetId="home.awards.title"
              componentKey="AwardsSection"
              elementKey="title"
              label="Awards Title"
              defaultValue="Certified For The Road"
            >
              <motion.h2
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ delay: 0.06 }}
                className="text-3xl sm:text-5xl md:text-6xl font-black text-zinc-950 dark:text-white leading-[0.96] tracking-tight uppercase"
              >
                Certified For{' '}
                <span style={{ color: primaryColor }}>
                  The Road
                </span>
              </motion.h2>
            </EditableElement>
          </div>

          <div className="lg:col-span-5">
            <EditableElement
              targetId="home.awards.description"
              componentKey="AwardsSection"
              elementKey="description"
              label="Awards Description"
              type="textarea"
            >
              <p
                className="text-sm sm:text-base font-medium text-zinc-600 dark:text-zinc-300 leading-relaxed border-l-2 pl-4 sm:pl-5"
                style={{ borderColor: primaryColor }}
              >
                Every system, spare, and component in our garage undergoes rigorous field testing
                tailored for East African roads and high-performance tracks.
              </p>
            </EditableElement>
          </div>
        </div>

        {/* Accreditations Grid */}
        <motion.div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 lg:gap-6"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
          variants={containerVariants}
        >
          {awardsToDisplay.map((award: any, idx: number) => {
            const src = award?.imageUrl ?? award?.iconUrl;
            const IconComponent = award?.icon || CheckBadgeIcon;
            const specCode = award?.code || `SPEC-0${idx + 1}`;
            const specDetail = award?.detail || 'Verified Compliance';

            return (
              <motion.article
                key={award?.id || idx}
                variants={cardVariants}
                className="group relative p-6 sm:p-8 rounded-2xl sm:rounded-3xl bg-white dark:bg-zinc-900/80 border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm hover:shadow-2xl hover:shadow-zinc-950/10 dark:hover:shadow-black/60 transition-all duration-300 hover:-translate-y-1 overflow-hidden flex flex-col justify-between"
              >
                {/* Top Dynamic Accent Bar */}
                <div
                  className="absolute top-0 inset-x-0 h-1 scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-500 z-20"
                  style={{ backgroundColor: primaryColor }}
                />

                {/* Subtle Ambient Corner Glow */}
                <div
                  className="absolute -top-16 -right-16 w-40 h-40 rounded-full opacity-0 group-hover:opacity-20 blur-3xl transition-opacity duration-500 pointer-events-none z-0"
                  style={{ backgroundColor: primaryColor }}
                />

                {/* Top Telemetry Row */}
                <div className="relative z-10 flex items-center justify-between gap-2 mb-6">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: primaryColor }}
                    />
                    {specCode}
                  </span>

                  <span className="font-mono text-[10px] font-bold px-2.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400">
                    #{String(idx + 1).padStart(2, '0')}
                  </span>
                </div>

                {/* Center Emblem / Image Chamber */}
                <div className="relative z-10 flex flex-col items-center text-center my-2">
                  <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/90 dark:border-zinc-800 flex items-center justify-center mb-5 shadow-inner group-hover:scale-105 transition-transform duration-300">
                    {src ? (
                      <div className="relative w-11 h-11 sm:w-12 sm:h-12">
                        <Image
                          decoding="async"
                          src={src}
                          alt={award.name || 'Certification Badge'}
                          fill
                          sizes="48px"
                          className="object-contain"
                        />
                      </div>
                    ) : (
                      <IconComponent
                        className="w-8 h-8 sm:w-9 sm:h-9"
                        style={{ color: primaryColor }}
                      />
                    )}
                  </div>

                  <EditableElement
                    targetId={`home.awards.awards.${idx}.name`}
                    componentKey="AwardsSection"
                    elementKey="name"
                    label={`Award #${idx + 1} Name`}
                    defaultValue={award?.name}
                    inline
                  >
                    <h3 className="text-base sm:text-lg font-black text-zinc-950 dark:text-white uppercase tracking-tight leading-snug">
                      {award.name}
                    </h3>
                  </EditableElement>

                  <p className="mt-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    {specDetail}
                  </p>
                </div>

                {/* Bottom Verification Footer */}
                <div className="relative z-10 mt-6 pt-3.5 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    Status: Active
                  </span>

                  <div className="flex items-center gap-1">
                    {[1, 2, 3].map((dot) => (
                      <span
                        key={dot}
                        className="w-1.5 h-1.5 rounded-full"
                        style={{
                          backgroundColor: primaryColor,
                          opacity: dot === 1 ? 1 : dot === 2 ? 0.65 : 0.35
                        }}
                      />
                    ))}
                  </div>
                </div>
              </motion.article>
            );
          })}
        </motion.div>

        {/* Global Compliance Telemetry Footer */}
        <div className="mt-10 sm:mt-14 p-5 sm:p-7 lg:p-8 rounded-2xl sm:rounded-3xl bg-zinc-950 dark:bg-zinc-900 border border-zinc-800/90 text-white flex flex-col lg:flex-row items-center justify-between gap-6 shadow-xl">
          {/* Left Standard */}
          <div className="flex items-center gap-4 w-full lg:w-auto justify-center sm:justify-start">
            <div className="w-12 h-12 rounded-2xl bg-zinc-900 dark:bg-zinc-950 border border-zinc-800 flex items-center justify-center flex-shrink-0">
              <ShieldCheckIcon className="w-6 h-6" style={{ color: primaryColor }} />
            </div>
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-zinc-400">
                Parts Authentication
              </p>
              <p className="text-lg sm:text-xl font-black uppercase tracking-tight">
                OEM & ISO Certified
              </p>
            </div>
          </div>

          {/* Center Signal Telemetry Bars */}
          <div className="hidden xl:flex items-center gap-2.5 flex-1 max-w-xs justify-center">
            {[1, 2, 3, 4, 5].map((bar) => (
              <span
                key={bar}
                className="h-1.5 flex-1 rounded-full transition-opacity duration-500"
                style={{
                  backgroundColor: bar <= 4 ? primaryColor : '#27272a',
                  opacity: bar <= 4 ? 1 - (bar - 1) * 0.15 : 1
                }}
              />
            ))}
          </div>

          {/* Right Compliance Standard */}
          <div className="flex items-center gap-4 w-full lg:w-auto justify-center sm:justify-end">
            <div className="text-center sm:text-right">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-zinc-400">
                Compliance Standard
              </p>
              <p className="text-lg sm:text-xl font-black uppercase tracking-tight">
                KEBS Approved
              </p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-zinc-900 dark:bg-zinc-950 border border-zinc-800 flex items-center justify-center flex-shrink-0">
              <SparklesIcon className="w-6 h-6" style={{ color: primaryColor }} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}