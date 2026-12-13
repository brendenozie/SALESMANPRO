'use client';

import React from 'react';
import Image from 'next/image';
import { motion, Variants } from 'framer-motion';
import {
  TrophyIcon,
  CheckBadgeIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StarIcon,
} from '@heroicons/react/24/outline';

import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement } from '@/components/site/EditableElement';
import { Award } from '@/types/typings';

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1, delayChildren: 0.15 },
  },
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 24, scale: 0.96 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] },
  },
};

export default function AwardsSection({ awards }: { awards?: Award[] | null }) {
  const { storeFormData } = useStoreContext();
  const primary = storeFormData?.themeSettings?.primaryColor || '#FF8FA3';
  const secondary = storeFormData?.themeSettings?.secondaryColor || '#70D6FF';

  const defaultAwards = [
    {
      name: 'Mother & Baby Gold 2026',
      subtitle: 'Best Nursery Essentials',
      icon: CheckBadgeIcon,
    },
    {
      name: 'Eco-Friendly Choice',
      subtitle: '100% Organic Materials',
      icon: SparklesIcon,
    },
    {
      name: 'Dermatologically Tested',
      subtitle: 'Hypoallergenic Certified',
      icon: ShieldCheckIcon,
    },
    {
      name: 'Top Rated Nursery Brand',
      subtitle: '4.9★ Parent Satisfaction',
      icon: TrophyIcon,
    },
  ];

  const awardsToDisplay = awards && awards.length > 0 ? awards : defaultAwards;
  const gridColsClass =
    awardsToDisplay.length === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : 'grid-cols-2 lg:grid-cols-4';

  return (
    <section
      aria-label="Awards and Safety Certifications"
      className="relative py-16 sm:py-20 lg:py-28 bg-white dark:bg-zinc-950 transition-colors duration-500 overflow-hidden"
    >
      {/* Ambient Dual-Tone Nursery Glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-24 right-[10%] w-[300px] sm:w-[460px] lg:w-[600px] h-[300px] sm:h-[460px] lg:h-[600px] blur-[120px] sm:blur-[150px] opacity-25 dark:opacity-15 rounded-full"
          style={{ backgroundColor: `${primary}45` }}
        />
        <div
          className="absolute -bottom-24 left-[10%] w-[280px] sm:w-[440px] lg:w-[580px] h-[280px] sm:h-[440px] lg:h-[580px] blur-[120px] sm:blur-[150px] opacity-25 dark:opacity-15 rounded-full"
          style={{ backgroundColor: `${secondary}40` }}
        />
      </div>

      <div className="max-w-[1680px] mx-auto px-4 sm:px-8 lg:px-12 relative z-10">
        {/* Editorial Header */}
        <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-14 lg:mb-16 space-y-3 sm:space-y-4">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-zinc-50/95 dark:bg-zinc-900/95 backdrop-blur-md border border-zinc-200/70 dark:border-zinc-800 shadow-2xs"
          >
            <StarIcon className="w-4 h-4" style={{ color: primary }} />
            <EditableElement
              targetId="home.awards.badgeText"
              componentKey="AwardsSection"
              elementKey="badgeText"
              label="Awards Badge"
              defaultValue="Excellence in Care"
              inline
            >
              <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.24em] text-zinc-600 dark:text-zinc-300">
                Excellence in Care
              </span>
            </EditableElement>
          </motion.div>

          <EditableElement
            targetId="home.awards.title"
            componentKey="AwardsSection"
            elementKey="title"
            label="Awards Title"
            defaultValue="Globally Recognized for Safety & Quality"
          >
            <h2 className="text-[clamp(2.1rem,4.4vw,4.15rem)] font-black text-zinc-900 dark:text-white leading-[0.98] tracking-tight">
              Globally Recognized for{' '}
              <span
                className="bg-clip-text text-transparent italic pr-1"
                style={{
                  backgroundImage: `linear-gradient(135deg, ${primary}, ${secondary})`,
                }}
              >
                Safety & Quality
              </span>
            </h2>
          </EditableElement>

          <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 font-medium max-w-xl mx-auto leading-relaxed">
            Independently tested, parent-trusted, and honored for gentle craftsmanship in every detail.
          </p>
        </div>

        {/* Responsive Awards Crest Grid */}
        <motion.div
          className={`grid ${gridColsClass} gap-3.5 sm:gap-6 lg:gap-8`}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-50px' }}
          variants={containerVariants}
        >
          {awardsToDisplay.map((award: any, idx: number) => {
            const src = award?.imageUrl ?? award?.iconUrl;
            const FallbackIcon =
              defaultAwards[idx % defaultAwards.length]?.icon || TrophyIcon;
            const IconComponent =
              typeof award?.icon === 'function' ? award.icon : FallbackIcon;
            const accentColor = idx % 2 === 0 ? primary : secondary;

            return (
              <motion.article
                key={award?.id || idx}
                variants={cardVariants}
                whileHover={{ y: -6 }}
                className="group relative flex flex-col items-center justify-between text-center p-5 sm:p-8 lg:p-10 rounded-[1.75rem] sm:rounded-[2.5rem] lg:rounded-[3rem] bg-zinc-50/85 dark:bg-zinc-900/75 backdrop-blur-md border border-zinc-200/75 dark:border-zinc-800/90 shadow-xs hover:shadow-2xl hover:bg-white dark:hover:bg-zinc-900 hover:border-zinc-300/80 dark:hover:border-zinc-700 transition-all duration-400 overflow-hidden"
              >
                {/* Top Corner Honor Number */}
                <div className="w-full flex items-center justify-between mb-3 sm:mb-5">
                  <span className="text-[10px] font-black tabular-nums tracking-widest text-zinc-400 dark:text-zinc-500">
                    0{idx + 1}
                  </span>
                  <span
                    className="w-2 h-2 rounded-full opacity-50 group-hover:opacity-100 group-hover:scale-125 transition-all duration-300"
                    style={{ backgroundColor: accentColor }}
                  />
                </div>

                {/* Crest Medallion Wrapper */}
                <div className="relative w-18 h-18 sm:w-24 sm:h-24 lg:w-28 lg:h-28 mb-4 sm:mb-7 flex items-center justify-center">
                  {/* Ambient Hover Halo */}
                  <div
                    className="absolute inset-0 rounded-full blur-2xl opacity-15 group-hover:opacity-35 transition-opacity duration-500 pointer-events-none"
                    style={{ backgroundColor: accentColor }}
                  />

                  {/* Outer Ring */}
                  <div
                    className="relative w-full h-full rounded-full p-3.5 sm:p-5 bg-white dark:bg-zinc-800/90 border border-zinc-200/80 dark:border-zinc-700/80 shadow-md flex items-center justify-center transition-transform duration-500 group-hover:scale-105 group-hover:rotate-3"
                  >
                    {src ? (
                      <div className="relative w-full h-full">
                        <Image
                          decoding="async"
                          src={src}
                          alt={award.name || 'Award badge'}
                          fill
                          sizes="(max-width: 640px) 72px, 112px"
                          className="object-contain transition-all duration-500"
                        />
                      </div>
                    ) : React.isValidElement(award?.icon) ? (
                      React.cloneElement(award.icon as React.ReactElement<any>, {
                        className: 'w-9 h-9 sm:w-11 sm:h-11 lg:w-12 lg:h-12 transition-transform duration-500',
                        style: { color: accentColor },
                      })
                    ) : (
                      <IconComponent
                        className="w-9 h-9 sm:w-11 sm:h-11 lg:w-12 lg:h-12 transition-transform duration-500"
                        style={{ color: accentColor }}
                      />
                    )}
                  </div>
                </div>

                {/* Title & Subtitle */}
                <div className="space-y-1.5 sm:space-y-2 w-full">
                  <EditableElement
                    targetId={`home.awards.awards.${idx}.name`}
                    componentKey="AwardsSection"
                    elementKey="name"
                    label={`Award #${idx + 1} Name`}
                    defaultValue={award?.name}
                    inline
                  >
                    <h3 className="text-xs sm:text-sm lg:text-base font-black text-zinc-900 dark:text-white tracking-tight leading-snug">
                      {award.name}
                    </h3>
                  </EditableElement>

                  {(award?.subtitle || award?.year) && (
                    <p className="text-[11px] sm:text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                      {award.subtitle || award.year}
                    </p>
                  )}

                  {/* Animated Bottom Bar */}
                  <div className="pt-2 sm:pt-3 flex justify-center">
                    <div
                      className="h-1 w-8 rounded-full opacity-35 group-hover:w-16 group-hover:opacity-100 transition-all duration-400"
                      style={{
                        background: `linear-gradient(90deg, ${primary}, ${secondary})`,
                      }}
                    />
                  </div>
                </div>
              </motion.article>
            );
          })}
        </motion.div>

        {/* Refined Certification Strip */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="mt-12 sm:mt-16 lg:mt-20 pt-8 sm:pt-10 border-t border-zinc-200/70 dark:border-zinc-800/80 flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-10"
        >
          <div className="flex items-center gap-3.5 px-5 py-3 rounded-2xl bg-zinc-50/90 dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800 w-full sm:w-auto justify-center sm:justify-start">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${secondary}18` }}
            >
              <ShieldCheckIcon className="w-5 h-5" style={{ color: secondary }} />
            </div>
            <div className="text-left">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-400 dark:text-zinc-500">
                Facility Standard
              </p>
              <p className="text-xs sm:text-sm font-black text-zinc-800 dark:text-zinc-200">
                ISO 9001:2026 Certified
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 px-5 py-3 rounded-2xl bg-zinc-50/90 dark:bg-zinc-900/80 border border-zinc-200/60 dark:border-zinc-800 w-full sm:w-auto justify-center sm:justify-start">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${primary}18` }}
            >
              <CheckBadgeIcon className="w-5 h-5" style={{ color: primary }} />
            </div>
            <div className="text-left">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-400 dark:text-zinc-500">
                Sustainability
              </p>
              <p className="text-xs sm:text-sm font-black text-zinc-800 dark:text-zinc-200">
                OEKO-TEX® Confirmed
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}