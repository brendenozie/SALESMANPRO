'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { EditableElement } from '@/contexts/EditableContentContext';
import { Testimonial } from '@/types/typings';
import { useStoreContext } from '@/contexts/StoreContext';
import {
  ChatBubbleBottomCenterTextIcon,
  UserGroupIcon,
  FireIcon,
  WrenchScrewdriverIcon,
  SparklesIcon,
  CheckBadgeIcon
} from '@heroicons/react/24/solid';

const sampleLogs = [
  {
    authorName: 'David Omondi',
    role: 'Track & Motorsport Driver',
    vehicle: 'Subaru WRX STI',
    quote:
      'The high-performance coilover suspension kit completely stabilized my track car. Zero body roll on the final hairpin—essential for competitive lap times.',
    avatarUrl: 'https://i.pravatar.cc/150?u=david'
  },
  {
    authorName: 'Eng. Beatrice Kamau',
    role: 'Fleet Maintenance Lead',
    vehicle: 'Commercial & 4x4 Fleet',
    quote:
      'Build quality of these aftermarket rotors is unmatched. We installed them across our fleet; the ceramic pads handle sustained thermal load effortlessly.',
    avatarUrl: 'https://i.pravatar.cc/150?u=beatrice'
  },
  {
    authorName: 'Samuel Chen',
    role: 'Performance Tuning Specialist',
    vehicle: 'BMW M340i Stage II',
    quote:
      'Same-day express dispatch and even faster lap times. This garage is our primary pit-stop partner for all engine tuning and OEM+ replacement parts.',
    avatarUrl: 'https://i.pravatar.cc/150?u=samuel'
  }
];

export default function AutomotiveTestimonialSection({
  testimonials
}: {
  testimonials?: Testimonial[] | null;
}) {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F59E0B';

  const itemsToDisplay =
    testimonials && testimonials.length > 0 ? testimonials : sampleLogs;

  const gridColsClass =
    itemsToDisplay.length === 1
      ? 'grid-cols-1 max-w-xl mx-auto'
      : itemsToDisplay.length === 2
        ? 'grid-cols-1 md:grid-cols-2 max-w-5xl mx-auto'
        : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';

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
        className="absolute -bottom-28 right-[10%] w-[380px] sm:w-[620px] h-[380px] sm:h-[620px] rounded-full blur-[160px] opacity-10 dark:opacity-15 pointer-events-none"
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
              className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 shadow-xs mb-4"
            >
              <WrenchScrewdriverIcon
                className="w-4 h-4 animate-pulse"
                style={{ color: primaryColor }}
              />
              <EditableElement
                targetId="home.testimonials.badge"
                label="Badge Text"
                defaultValue="Driver Telemetry"
              >
                <span className="font-mono text-[10px] sm:text-xs font-black uppercase tracking-[0.22em] text-zinc-700 dark:text-zinc-300">
                  Driver Telemetry
                </span>
              </EditableElement>
            </motion.div>

            <EditableElement
              targetId="home.testimonials.title"
              label="Section Title"
              defaultValue="Verified Track Records"
            >
              <motion.h2
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ delay: 0.06 }}
                className="text-3xl sm:text-5xl md:text-6xl font-black text-zinc-950 dark:text-white leading-[0.96] tracking-tight uppercase"
              >
                Verified{' '}
                <span style={{ color: primaryColor }}>
                  Track Records
                </span>
              </motion.h2>
            </EditableElement>
          </div>

          <div className="lg:col-span-5">
            <EditableElement
              targetId="home.testimonials.description"
              label="Section Description"
              type="textarea"
              defaultValue="Real-world performance feedback from our active drivers, mechanics, and tuning partners across the East African automotive sector."
            >
              <p
                className="text-sm sm:text-base font-medium text-zinc-600 dark:text-zinc-300 leading-relaxed border-l-2 pl-4 sm:pl-5"
                style={{ borderColor: primaryColor }}
              >
                Real-world performance feedback from our active drivers, mechanics, and tuning
                partners across the East African automotive sector.
              </p>
            </EditableElement>
          </div>
        </div>

        {/* Driver Logs Grid */}
        <div className={`grid ${gridColsClass} gap-4 sm:gap-5 lg:gap-6 items-stretch`}>
          {itemsToDisplay.map((t: any, index: number) => {
            const author = t.authorName || 'Verified Driver';
            const initials = author
              .split(' ')
              .map((part: string) => part[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();

            return (
              <motion.article
                key={t.id || index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: index * 0.08, ease: [0.16, 1, 0.3, 1] }}
                viewport={{ once: true, amount: 0.15 }}
                className="group relative p-6 sm:p-8 rounded-2xl sm:rounded-3xl bg-zinc-50/85 dark:bg-zinc-900/75 hover:bg-white dark:hover:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800/90 shadow-sm hover:shadow-2xl hover:shadow-zinc-950/10 dark:hover:shadow-black/60 hover:-translate-y-1 transition-all duration-300 overflow-hidden flex flex-col justify-between"
              >
                {/* Top Dynamic Accent Line */}
                <div
                  className="absolute top-0 inset-x-0 h-1 scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-500 z-20"
                  style={{ backgroundColor: primaryColor }}
                />

                {/* Subtle Ambient Corner Glow */}
                <div
                  className="absolute -top-16 -right-16 w-40 h-40 rounded-full opacity-0 group-hover:opacity-15 blur-3xl transition-opacity duration-500 pointer-events-none z-0"
                  style={{ backgroundColor: primaryColor }}
                />

                <div className="relative z-10">
                  {/* Top Telemetry Bar: Ascending RPM Rating + Driver Log ID */}
                  <div className="flex items-center justify-between gap-3 mb-6">
                    <div
                      className="flex items-end gap-1 h-4"
                      aria-label="5 out of 5 performance rating"
                    >
                      {[1, 2, 3, 4, 5].map((bar) => (
                        <span
                          key={bar}
                          className="w-1.5 rounded-t-xs transition-transform duration-300 group-hover:scale-y-110"
                          style={{
                            height: `${45 + bar * 11}%`,
                            backgroundColor: primaryColor
                          }}
                        />
                      ))}
                    </div>

                    <span className="font-mono text-[10px] font-bold px-2.5 py-1 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 tracking-wider">
                      LOG-{String(index + 1).padStart(2, '0')}
                    </span>
                  </div>

                  {/* Quote Content */}
                  <EditableElement
                    targetId={`home.testimonials.items.${index}.quote`}
                    label={`Testimonial ${index + 1} Quote`}
                    type="textarea"
                    defaultValue={t.quote}
                  >
                    <blockquote className="text-base sm:text-lg text-zinc-800 dark:text-zinc-100 font-medium leading-relaxed mb-7">
                      &ldquo;{t.quote}&rdquo;
                    </blockquote>
                  </EditableElement>
                </div>

                {/* Identity Block */}
                <div className="relative z-10 flex items-center gap-3.5 pt-5 border-t border-zinc-200/80 dark:border-zinc-800/80">
                  {t.avatarUrl ? (
                    <img
                      src={t.avatarUrl}
                      alt={author}
                      className="w-11 h-11 sm:w-12 sm:h-12 rounded-full object-cover border-2 border-white dark:border-zinc-800 shadow-sm flex-shrink-0"
                      loading="lazy"
                    />
                  ) : (
                    <div
                      className="w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center font-black text-xs text-zinc-950 flex-shrink-0 shadow-sm"
                      style={{ backgroundColor: primaryColor }}
                    >
                      {initials}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <EditableElement
                        targetId={`home.testimonials.items.${index}.author`}
                        label={`Testimonial ${index + 1} Author`}
                        defaultValue={author}
                      >
                        <h4 className="text-sm font-black text-zinc-950 dark:text-white uppercase tracking-tight truncate">
                          {author}
                        </h4>
                      </EditableElement>
                      <CheckBadgeIcon
                        className="w-4 h-4 flex-shrink-0"
                        style={{ color: primaryColor }}
                      />
                    </div>

                    <EditableElement
                      targetId={`home.testimonials.items.${index}.role`}
                      label={`Testimonial ${index + 1} Role`}
                      defaultValue={t.role || 'Verified Tuner'}
                    >
                      <p
                        className="font-mono text-[10px] font-extrabold uppercase tracking-wider truncate mt-0.5"
                        style={{ color: primaryColor }}
                      >
                        {t.role || 'Verified Tuner'}
                      </p>
                    </EditableElement>
                  </div>
                </div>

                {/* Subtle Background Watermark Icon */}
                <ChatBubbleBottomCenterTextIcon className="absolute -bottom-3 -right-3 w-24 h-24 opacity-[0.03] dark:opacity-[0.04] text-zinc-900 dark:text-white group-hover:scale-110 transition-transform duration-500 pointer-events-none" />
              </motion.article>
            );
          })}
        </div>

        {/* Global Performance Telemetry Bar */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55 }}
          className="mt-10 sm:mt-14 p-6 sm:p-8 lg:p-10 rounded-2xl sm:rounded-3xl bg-zinc-50/90 dark:bg-zinc-900/75 border border-zinc-200/90 dark:border-zinc-800/90 shadow-lg flex flex-col lg:flex-row items-center justify-between gap-8 relative overflow-hidden"
        >
          {/* Left Metrics */}
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-6 sm:gap-12 w-full lg:w-auto justify-items-center sm:justify-start">
            <div className="text-center sm:text-left">
              <span className="block text-3xl sm:text-5xl font-black text-zinc-950 dark:text-white tracking-tight leading-none mb-1.5">
                99.8%
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                <SparklesIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
                Part Reliability
              </span>
            </div>

            <div className="hidden sm:block w-px h-14 bg-zinc-200 dark:bg-zinc-800" />

            <div className="text-center sm:text-left">
              <span
                className="block text-3xl sm:text-5xl font-black tracking-tight leading-none mb-1.5"
                style={{ color: primaryColor }}
              >
                10k+
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                <FireIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
                Orders Dispatched
              </span>
            </div>
          </div>

          {/* Right Active Network Cluster */}
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5 w-full lg:w-auto justify-center lg:justify-end pt-4 lg:pt-0 border-t lg:border-t-0 border-zinc-200/80 dark:border-zinc-800/80">
            <div className="flex -space-x-3">
              {[1, 2, 3, 4].map((node) => (
                <div
                  key={node}
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white dark:bg-zinc-950 border-2 border-zinc-200 dark:border-zinc-800 shadow-xs flex items-center justify-center"
                >
                  <UserGroupIcon className="w-4 h-4" style={{ color: primaryColor }} />
                </div>
              ))}
            </div>

            <div className="text-center sm:text-left">
              <p className="text-xs sm:text-sm font-black uppercase tracking-wider text-zinc-950 dark:text-white">
                Active Tuner Network
              </p>
              <p className="font-mono text-[10px] font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mt-0.5">
                Verified Garages & Drivers
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}