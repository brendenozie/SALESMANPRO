'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { EditableElement } from '@/contexts/EditableContentContext';
import { Testimonial } from '@/types/typings';
import { useStoreContext } from '@/contexts/StoreContext';
import {
  StarIcon,
  CommandLineIcon,
  ChatBubbleBottomCenterTextIcon,
  CheckBadgeIcon,
  UserGroupIcon,
} from '@heroicons/react/24/solid';

interface ExtendedTestimonial extends Partial<Testimonial> {
  authorName?: string;
  role?: string;
  company?: string;
  quote?: string;
  avatarUrl?: string;
  rating?: number;
}

const sampleLogs: ExtendedTestimonial[] = [
  {
    authorName: 'David Omondi',
    role: 'Site Operations Lead',
    company: 'Nairobi Infrastructure Works',
    quote:
      'The solar-integrated power systems stabilized our entire site. Zero downtime during the last grid fluctuation—essential for continuous operations.',
    avatarUrl: 'https://i.pravatar.cc/150?u=david',
    rating: 5,
  },
  {
    authorName: 'Eng. Beatrice Kamau',
    role: 'Lead Civil Engineer',
    company: 'Rift Valley Contractors',
    quote:
      'Build quality is unmatched. We deployed the hardware across three construction sites; the reinforced casing handles heavy dust and heat effortlessly.',
    avatarUrl: 'https://i.pravatar.cc/150?u=beatrice',
    rating: 5,
  },
  {
    authorName: 'Samuel Chen',
    role: 'Procurement Director',
    company: 'Apex Industrial Supply',
    quote:
      'Fast bulk procurement and even faster site dispatch. Our primary partner for all regional hardware scaling—reliable, transparent, and professional.',
    avatarUrl: 'https://i.pravatar.cc/150?u=samuel',
    rating: 5,
  },
];

export default function FieldLogSection({
  testimonials,
}: {
  testimonials?: Testimonial[] | null;
}) {
  const { storeFormData } = useStoreContext();
  const primary = storeFormData?.themeSettings?.primaryColor || '#F59E0B';
  const secondary = storeFormData?.themeSettings?.secondaryColor || '#0EA5E9';

  const logsToDisplay: ExtendedTestimonial[] =
    testimonials && testimonials.length > 0 ? testimonials : sampleLogs;

  const gridColsClass =
    logsToDisplay.length === 1
      ? 'grid-cols-1 max-w-2xl mx-auto'
      : logsToDisplay.length === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';

  return (
    <section
      aria-label="Verified Field Reports and Testimonials"
      className="relative w-full py-14 sm:py-20 lg:py-24 bg-white dark:bg-[#09090b] border-t border-zinc-100 dark:border-zinc-900 overflow-hidden transition-colors duration-300"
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
        className="absolute -bottom-24 right-1/4 w-[340px] sm:w-[560px] h-[340px] sm:h-[560px] rounded-full blur-[140px] opacity-12 dark:opacity-18 pointer-events-none"
        style={{ backgroundColor: primary }}
      />

      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8 relative z-10">
        {/* =====================================================================
            SECTION HEADER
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
              <CommandLineIcon className="w-3.5 h-3.5 flex-shrink-0" />
              <span>Operator Testimonials</span>
            </motion.div>

            <h2 className="text-[clamp(2rem,4.8vw,4.25rem)] font-black text-zinc-900 dark:text-white leading-[0.95] tracking-tight uppercase">
              Verified{' '}
              <span className="block sm:inline text-zinc-400 dark:text-zinc-500">
                Field Reports
              </span>
            </h2>
          </div>

          <div className="lg:col-span-5 lg:pb-1">
            <p
              className="text-xs sm:text-sm md:text-base font-medium text-zinc-600 dark:text-zinc-400 leading-relaxed border-l-4 pl-4 sm:pl-5"
              style={{ borderColor: primary }}
            >
              Real-world performance feedback from engineers, contractors, and
              active deployment partners operating in demanding industrial
              environments.
            </p>
          </div>
        </div>

        {/* =====================================================================
            FIELD REPORT CARDS GRID
        ====================================================================== */}
        <div className={`grid ${gridColsClass} gap-4 sm:gap-5 lg:gap-6 items-stretch`}>
          {logsToDisplay.map((item, index) => (
            <FieldReportCard
              key={item.id || index}
              item={item}
              index={index}
              primary={primary}
              fallbackRole={sampleLogs[index % sampleLogs.length]?.role}
            />
          ))}
        </div>

        {/* =====================================================================
            GLOBAL PERFORMANCE TELEMETRY BAR
        ====================================================================== */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.45 }}
          className="mt-8 sm:mt-12 lg:mt-14 rounded-2xl sm:rounded-3xl bg-gradient-to-r from-zinc-50 via-white to-zinc-100/90 dark:from-zinc-900 dark:via-[#121215] dark:to-zinc-950 border border-zinc-200/90 dark:border-zinc-800/90 p-5 sm:p-8 lg:p-10 shadow-xs flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 sm:gap-8 relative overflow-hidden"
        >
          {/* Top Brand Accent Bar */}
          <div
            className="absolute top-0 inset-x-0 h-1"
            style={{ backgroundColor: primary }}
          />

          {/* KPI Metrics Pair */}
          <div className="flex flex-wrap items-center gap-6 sm:gap-10 lg:gap-14 w-full lg:w-auto">
            <div>
              <span className="block font-mono text-3xl sm:text-4xl lg:text-5xl font-black text-zinc-900 dark:text-white tracking-tight leading-none">
                98.4%
              </span>
              <span className="block mt-1.5 font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                Uptime &amp; Reliability
              </span>
            </div>

            <div className="w-px h-10 sm:h-12 bg-zinc-200 dark:bg-zinc-800" />

            <div>
              <span
                className="block font-mono text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-none"
                style={{ color: primary }}
              >
                500+
              </span>
              <span className="block mt-1.5 font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                Sites Equipped
              </span>
            </div>
          </div>

          <div className="w-full h-px bg-zinc-200/80 dark:bg-zinc-800/80 lg:hidden" />

          {/* Active Network Cluster */}
          <div className="flex items-center gap-4">
            <div className="flex -space-x-2.5">
              {sampleLogs.map((sample, i) => (
                <img
                  key={i}
                  src={sample.avatarUrl}
                  alt={sample.authorName || 'Partner'}
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover border-2 border-white dark:border-zinc-900 shadow-xs"
                />
              ))}
              <div
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border-2 border-white dark:border-zinc-900 flex items-center justify-center text-white font-mono text-[10px] font-extrabold shadow-xs"
                style={{ backgroundColor: secondary }}
              >
                <UserGroupIcon className="w-4 h-4" />
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full animate-pulse"
                  style={{ backgroundColor: primary }}
                />
                <p className="text-xs sm:text-sm font-black uppercase tracking-wider text-zinc-900 dark:text-white">
                  Active Field Network
                </p>
              </div>
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Verified Contractors &amp; Trade Partners
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

function FieldReportCard({
  item,
  index,
  primary,
  fallbackRole,
}: {
  item: ExtendedTestimonial;
  index: number;
  primary: string;
  fallbackRole?: string;
}) {
  const [hovered, setHovered] = useState(false);
  const rating = Math.min(5, Math.max(1, item.rating || 5));

  const initials = (item.authorName || 'OP')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: index * 0.08, ease: [0.16, 1, 0.3, 1] }}
      viewport={{ once: true, amount: 'some' }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        borderColor: hovered ? `${primary}66` : undefined,
      }}
      className="group relative rounded-2xl sm:rounded-3xl bg-gradient-to-b from-zinc-50 via-white to-zinc-100/90 dark:from-zinc-900 dark:via-[#121215] dark:to-zinc-950 border border-zinc-200/90 dark:border-zinc-800/90 p-5 sm:p-7 lg:p-8 flex flex-col justify-between overflow-hidden shadow-xs hover:shadow-xl dark:hover:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)] transition-all duration-300 hover:-translate-y-1"
    >
      {/* Top Hover Accent Bar */}
      <div
        className="absolute top-0 inset-x-0 h-1 origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 z-20"
        style={{ backgroundColor: primary }}
      />

      {/* Subtle Ambient Corner Glow */}
      <div
        className="absolute -top-16 -right-16 w-40 h-40 rounded-full blur-[75px] opacity-0 group-hover:opacity-20 transition-opacity duration-500 pointer-events-none"
        style={{ backgroundColor: primary }}
      />

      <div>
        {/* Top Metadata Row: Star Rating + Log ID */}
        <div className="flex items-center justify-between gap-3 mb-5 sm:mb-6">
          <div
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800"
            aria-label={`${rating} out of 5 stars`}
          >
            {Array.from({ length: rating }).map((_, i) => (
              <StarIcon
                key={i}
                className="w-3.5 h-3.5"
                style={{ color: primary }}
              />
            ))}
          </div>

          <span className="font-mono text-[10px] font-bold tracking-widest uppercase text-zinc-400 dark:text-zinc-500">
            LOG // #00{index + 1}
          </span>
        </div>

        {/* Readable, Balanced Quote */}
        <EditableElement
          targetId={`home.testimonials.items.${index}.quote`}
          label={`Testimonial ${index + 1} Quote`}
          type="textarea"
          defaultValue={item.quote}
        >
          <blockquote className="text-sm sm:text-base lg:text-lg font-semibold text-zinc-800 dark:text-zinc-100 leading-relaxed mb-6 sm:mb-8">
            &ldquo;{item.quote}&rdquo;
          </blockquote>
        </EditableElement>
      </div>

      {/* Bottom Author Identity Block */}
      <div className="pt-4 sm:pt-5 border-t border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {item.avatarUrl ? (
            <img
              src={item.avatarUrl}
              alt={item.authorName || 'Operator'}
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl object-cover border border-zinc-200 dark:border-zinc-700 grayscale-[0.25] group-hover:grayscale-0 transition-all flex-shrink-0"
            />
          ) : (
            <div
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center font-mono text-xs font-black text-white flex-shrink-0"
              style={{ backgroundColor: primary }}
            >
              {initials}
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <EditableElement
                targetId={`home.testimonials.items.${index}.author`}
                label={`Testimonial ${index + 1} Author`}
                defaultValue={item.authorName}
              >
                <h4 className="text-xs sm:text-sm font-black text-zinc-900 dark:text-white uppercase tracking-tight truncate">
                  {item.authorName}
                </h4>
              </EditableElement>
              <CheckBadgeIcon
                className="w-4 h-4 flex-shrink-0"
                style={{ color: primary }}
              />
            </div>

            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">
              {item.role || fallbackRole || 'Operational Partner'}
            </p>
          </div>
        </div>

        <ChatBubbleBottomCenterTextIcon className="w-5 h-5 text-zinc-300 dark:text-zinc-700 flex-shrink-0 group-hover:scale-110 transition-transform" />
      </div>
    </motion.article>
  );
}