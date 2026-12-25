'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowUpRightIcon,
  CubeIcon,
  GlobeAltIcon,
  MapPinIcon,
  UsersIcon,
  CheckBadgeIcon,
  PhoneArrowUpRightIcon,
} from '@heroicons/react/24/outline';
import Image from 'next/image';
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement } from '@/contexts/EditableContentContext';
import { useThemeContent } from '@/components/site/layouts/DeliveryLayout/logisticsSite';

/** Figures every new store of this kind was once created with. They describe no real business. */
const isStartingFigure = (s: any) => ['Deliveries Completed|10000', 'Average Delivery Time|3 days', 'Customer Satisfaction|95%'].includes(`${s?.label}|${s?.value}`);

interface StatItem {
  label: string;
  value: string;
  suffix?: string;
}

const STAT_ICONS = [
  UsersIcon,
  MapPinIcon,
  GlobeAltIcon,
  CheckBadgeIcon,
];

const DEFAULT_BG_IMAGE =
  'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1400&q=80';

export default function SocialProofSection() {
  const { storeFormData } = useStoreContext();

  const sampleData = useMemo(
    () => ({
      stats: [
        { label: 'For example, deliveries this year', value: '0' },
        { label: 'For example, vehicles', value: '0' },
        { label: 'For example, towns served', value: '0' },
        { label: 'For example, drivers', value: '0' },
      ] as StatItem[],
      themeSettings: { primaryColor: '#f7941d' },
      sectionTitle: 'In Numbers',
      sectionSubtitle: 'Our Record',
      sectionDescription: 'Add figures you can stand behind.',
    }),
    []
  );

  const {
    stats: rawStats,
    themeSettings,
    sectionSubtitle,
    sectionDescription,
    sectionTitle,
  }: any = storeFormData || sampleData;

  const primaryColor =
    themeSettings?.primaryColor || themeSettings?.primary || '#f7941d';

  const processedStats = useMemo<StatItem[]>(() => {
    const own = (Array.isArray(rawStats) ? rawStats : []).filter((s: any) => s?.label && s?.value !== undefined && s?.value !== '' && !isStartingFigure(s));
    return (own.length > 0 ? own : sampleData.stats).slice(0, 4);
  }, [rawStats, sampleData.stats]);
  const { isEditor, hasOwn, storeUrl } = useThemeContent();

  const primaryHref = '#booking';
  const secondaryHref = storeUrl('/logistics/contact');
  if (!isEditor && processedStats.every((s) => sampleData.stats.includes(s)) && !hasOwn('home.social.stats')) return null;

  return (
    <section
      id="network-proof"
      className="relative w-full overflow-hidden bg-slate-950 py-16 sm:py-24 lg:py-32"
    >
      {/* Subtle Technical Grid & Ambient Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -z-0 h-96 w-96 -translate-x-1/2 rounded-full blur-3xl opacity-15"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="container relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        {/* --- UPPER CINEMATIC HERO BANNER --- */}
        <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-slate-900 px-6 py-14 sm:px-10 sm:py-16 lg:px-16 lg:py-20 shadow-2xl">
          {/* Background Imagery & Scrim */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
            <EditableElement
              targetId="delivery.home.social.bgImage"
              componentKey="SocialProofSection"
              elementKey="bgImage"
              label="Background Image"
              defaultValue={DEFAULT_BG_IMAGE}
              type="image"
            >
              {(val) => (
                <Image
                  src={val || DEFAULT_BG_IMAGE}
                  alt="Global freight warehouse and distribution network"
                  fill
                  sizes="(max-width: 1280px) 100vw, 1280px"
                  className="object-cover opacity-30"
                />
              )}
            </EditableElement>
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/75 to-slate-950/85" />
          </div>

          <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center text-center space-y-5 sm:space-y-6">
            {/* Eyebrow Badge */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 backdrop-blur-md"
              style={{ color: primaryColor }}
            >
              <CubeIcon className="h-4 w-4 shrink-0" />
              <EditableElement
                targetId="delivery.home.social.subtitle"
                componentKey="SocialProofSection"
                elementKey="subtitle"
                label="Section Subtitle"
                defaultValue={sectionSubtitle || '24/7 Network Operations'}
                type="text"
              >
                {(val) => (
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.2em]">
                    {val || sectionSubtitle || '24/7 Network Operations'}
                  </span>
                )}
              </EditableElement>
            </motion.div>

            {/* Proportional Fluid Headline */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.08 }}
            >
              <EditableElement
                targetId="delivery.home.social.title"
                componentKey="SocialProofSection"
                elementKey="title"
                label="Section Title"
                defaultValue={sectionTitle || 'Always On. Everywhere.'}
                type="text"
              >
                {(val) => (
                  <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-[1.08]">
                    {val || sectionTitle || (
                      <>
                        Always On.{' '}
                        <span style={{ color: primaryColor }}>Everywhere.</span>
                      </>
                    )}
                  </h2>
                )}
              </EditableElement>
            </motion.div>

            {/* Narrative Description */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.14 }}
            >
              <EditableElement
                targetId="delivery.home.social.description"
                componentKey="SocialProofSection"
                elementKey="description"
                label="Narrative Description"
                defaultValue={
                  sectionDescription ||
                  'Round-the-clock dispatch coordination, real-time route telemetry, and dependable hub-to-doorstep execution across every corridor.'
                }
                type="textarea"
              >
                {(val) => (
                  <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-slate-300">
                    {val || sectionDescription}
                  </p>
                )}
              </EditableElement>
            </motion.div>

            {/* Action Buttons */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.2 }}
              className="flex w-full flex-col sm:flex-row items-center justify-center gap-3.5 sm:gap-4 pt-2"
            >
              <EditableElement
                targetId="delivery.home.social.cta1"
                componentKey="SocialProofSection"
                elementKey="cta1"
                label="Primary CTA Text"
                defaultValue="Get Route Estimate"
                type="text"
              >
                {(val) => (
                  <Link
                    href={primaryHref}
                    className="group inline-flex h-12 sm:h-12 w-full sm:w-auto items-center justify-center gap-2.5 rounded-full px-7 text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white shadow-lg transition-all hover:brightness-110 active:scale-[0.99]"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <span>{val || 'Get Route Estimate'}</span>
                    <ArrowUpRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </Link>
                )}
              </EditableElement>

              <EditableElement
                targetId="delivery.home.social.cta2"
                componentKey="SocialProofSection"
                elementKey="cta2"
                label="Secondary CTA Text"
                defaultValue="Contact Dispatch"
                type="text"
              >
                {(val) => (
                  <Link
                    href={secondaryHref}
                    className="inline-flex h-12 sm:h-12 w-full sm:w-auto items-center justify-center gap-2.5 rounded-full border border-white/20 bg-white/10 px-7 text-xs sm:text-sm font-bold uppercase tracking-wider text-white backdrop-blur-md transition-colors hover:bg-white hover:text-slate-950"
                  >
                    <PhoneArrowUpRightIcon className="h-4 w-4" />
                    <span>{val || 'Contact Dispatch'}</span>
                  </Link>
                )}
              </EditableElement>
            </motion.div>
          </div>
        </div>

        {/* --- OPERATIONAL SCALE METRICS GRID --- */}
        <div className="mt-6 sm:mt-8 grid grid-cols-1 gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {processedStats.map((stat, i) => {
            const Icon = STAT_ICONS[i % STAT_ICONS.length];

            return (
              <motion.div
                key={`${stat.label}-${i}`}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: i * 0.08, duration: 0.45 }}
                className="group relative flex flex-col justify-between rounded-3xl border border-white/10 bg-slate-900/90 p-6 sm:p-7 transition-all duration-300 hover:-translate-y-1 hover:border-white/20 hover:bg-slate-900"
              >
                <div className="mb-5 flex items-center justify-between">
                  <div
                    className="flex h-12 w-12 items-center justify-center rounded-2xl transition-transform duration-300 group-hover:scale-105"
                    style={{
                      backgroundColor: `${primaryColor}1A`,
                      color: primaryColor,
                    }}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-slate-500 tabular-nums">
                    0{i + 1}
                  </span>
                </div>

                <div>
                  <div className="flex items-baseline gap-0.5">
                    <EditableElement
                      targetId={`delivery.home.social.stats.${i}.value`}
                      componentKey="SocialProofSection"
                      elementKey={`stats.${i}.value`}
                      label={`Stat ${i + 1} Value`}
                      defaultValue={stat.value}
                      type="text"
                    >
                      {(val) => (
                        <span className="text-3xl sm:text-4xl font-black tracking-tight text-white tabular-nums">
                          {val || stat.value}
                        </span>
                      )}
                    </EditableElement>

                    <EditableElement
                      targetId={`delivery.home.social.stats.${i}.suffix`}
                      componentKey="SocialProofSection"
                      elementKey={`stats.${i}.suffix`}
                      label={`Stat ${i + 1} Suffix`}
                      defaultValue={stat.suffix || '+'}
                      type="text"
                    >
                      {(val) => (
                        <span
                          className="text-xl sm:text-2xl font-black"
                          style={{ color: primaryColor }}
                        >
                          {val ?? stat.suffix ?? '+'}
                        </span>
                      )}
                    </EditableElement>
                  </div>

                  <EditableElement
                    targetId={`delivery.home.social.stats.${i}.label`}
                    componentKey="SocialProofSection"
                    elementKey={`stats.${i}.label`}
                    label={`Stat ${i + 1} Label`}
                    defaultValue={stat.label}
                    type="text"
                  >
                    {(val) => (
                      <p className="mt-1.5 text-xs sm:text-sm font-semibold text-slate-400 group-hover:text-slate-200 transition-colors">
                        {val || stat.label}
                      </p>
                    )}
                  </EditableElement>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}