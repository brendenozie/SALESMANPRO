'use client';

import React from 'react';
import { motion } from 'framer-motion';
import * as HeroIconsOutline from '@heroicons/react/24/outline';

import { EditableElement } from '@/contexts/EditableContentContext';
import { ICoreValue } from '@/types/typings';
import { useStoreContext } from '@/contexts/StoreContext';

const MetricCard = ({
  title,
  description,
  Icon,
  index,
  color,
  secondaryColor,
}: {
  title: string;
  description: string;
  Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  index: number;
  color: string;
  secondaryColor: string;
}) => {
  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.5,
        delay: Math.min(index * 0.08, 0.32),
        ease: 'easeOut',
      }}
      viewport={{ once: true, margin: '-40px' }}
      className="relative flex flex-row sm:flex-col items-start sm:items-center text-left sm:text-center gap-4 sm:gap-6 p-6 sm:p-8 lg:p-10 bg-white/90 dark:bg-zinc-900/85 backdrop-blur-xl rounded-[1.75rem] sm:rounded-[2.5rem] lg:rounded-[3rem] shadow-lg shadow-zinc-200/40 dark:shadow-none border border-zinc-200/75 dark:border-zinc-800/90 group hover:-translate-y-2 hover:shadow-2xl transition-all duration-400 z-10 overflow-hidden"
    >
      {/* Subtle Top Gradient Accent Line */}
      <div
        className="absolute inset-x-0 top-0 h-1 opacity-70 group-hover:opacity-100 transition-opacity duration-300"
        style={{
          background: `linear-gradient(90deg, ${color}, ${secondaryColor})`,
        }}
      />

      {/* Index Watermark (Desktop Corner) */}
      <span className="hidden sm:block absolute top-6 right-7 text-xs font-black tabular-nums tracking-widest text-zinc-300 dark:text-zinc-700 select-none">
        0{index + 1}
      </span>

      {/* Icon Medallion with Ambient Halo */}
      <div className="relative shrink-0 pt-0.5 sm:pt-0">
        <div
          className="absolute inset-0 scale-125 blur-2xl opacity-25 rounded-full transition-all duration-500 group-hover:opacity-45 group-hover:scale-150 pointer-events-none"
          style={{ backgroundColor: color }}
        />

        <motion.div
          animate={{ y: [0, -3, 0] }}
          transition={{
            duration: 4,
            repeat: Infinity,
            ease: 'easeInOut',
            delay: index * 0.4,
          }}
          className="relative w-14 h-14 sm:w-18 sm:h-18 lg:w-20 lg:h-20 rounded-2xl sm:rounded-3xl flex items-center justify-center border border-white/80 dark:border-zinc-700/70 shadow-sm transition-transform duration-500 group-hover:scale-105 group-hover:rotate-6"
          style={{ backgroundColor: `${color}16` }}
        >
          <Icon className="w-7 h-7 sm:w-8 sm:h-8 lg:w-9 lg:h-9" style={{ color }} />
        </motion.div>
      </div>

      {/* Text Content */}
      <div className="flex-1 min-w-0 space-y-1.5 sm:space-y-2.5">
        <EditableElement
          targetId={`home.metrics.items.${index}.title`}
          componentKey="MetricsSection"
          elementKey="title"
          label={`Metric ${index + 1} Title`}
          defaultValue={title}
        >
          {(val) => (
            <h3 className="text-lg sm:text-xl lg:text-2xl font-black text-zinc-900 dark:text-white tracking-tight leading-snug">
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
            <p className="text-xs sm:text-sm lg:text-base text-zinc-500 dark:text-zinc-400 font-medium leading-relaxed max-w-[260px] sm:mx-auto">
              {val ?? description}
            </p>
          )}
        </EditableElement>
      </div>

      {/* Interactive Bottom Accent Pill (Desktop/Tablet) */}
      <div
        className="hidden sm:block w-10 h-1 rounded-full opacity-35 transition-all duration-500 group-hover:w-20 group-hover:opacity-100 mt-auto"
        style={{ backgroundColor: color }}
      />
    </motion.article>
  );
};

export default function MetricsSection({ coreValues }: { coreValues: ICoreValue[] }) {
  const { storeFormData } = useStoreContext();
  const primary = storeFormData?.themeSettings?.primaryColor || '#FF8FA3';
  const secondary = storeFormData?.themeSettings?.secondaryColor || '#70D6FF';

  const defaultValues = [
    {
      id: '1',
      title: 'Safe & Secure',
      description: 'Bank-level encrypted checkout for your peace of mind.',
      icon: 'ShieldCheckIcon',
      color: secondary,
    },
    {
      id: '2',
      title: 'Expert Support',
      description: 'Compassionate help from our team, available 24/7.',
      icon: 'HeartIcon',
      color: primary,
    },
    {
      id: '3',
      title: 'Express Delivery',
      description: 'Swift, tracked arrival because babies don’t wait!',
      icon: 'RocketLaunchIcon',
      color: '#10B981',
    },
  ];

  const valuesToUse = coreValues?.length > 0 ? coreValues : defaultValues;
  const gridColsClass =
    valuesToUse.length === 4
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      : 'grid-cols-1 md:grid-cols-3';

  return (
    <section
      aria-label="Our Brand Promises"
      className="relative pt-16 pb-32 sm:pt-24 sm:pb-44 lg:pt-28 lg:pb-52 bg-zinc-50/80 dark:bg-zinc-950 overflow-hidden transition-colors duration-500"
    >
      {/* Ambient Dual-Tone Nursery Glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-24 left-[12%] w-[300px] sm:w-[460px] lg:w-[580px] h-[300px] sm:h-[460px] lg:h-[580px] blur-[120px] sm:blur-[150px] opacity-25 dark:opacity-15 rounded-full"
          style={{ backgroundColor: primary }}
        />
        <div
          className="absolute top-1/3 right-[10%] w-[280px] sm:w-[440px] lg:w-[560px] h-[280px] sm:h-[440px] lg:h-[560px] blur-[120px] sm:blur-[150px] opacity-25 dark:opacity-15 rounded-full"
          style={{ backgroundColor: secondary }}
        />
      </div>

      <div className="max-w-[1680px] mx-auto px-4 sm:px-8 lg:px-12 relative z-10">
        {/* Editorial Header */}
        <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-14 lg:mb-16 space-y-3 sm:space-y-4">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-zinc-200/70 dark:border-zinc-800 shadow-2xs"
          >
            <HeroIconsOutline.SparklesIcon className="w-4 h-4" style={{ color: primary }} />
            <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.24em] text-zinc-600 dark:text-zinc-300">
              The Little Details Matter
            </span>
          </motion.div>

          <h2 className="text-[clamp(2.15rem,4.5vw,4.25rem)] font-black text-zinc-900 dark:text-white tracking-tight leading-[0.98]">
            Designed for{' '}
            <span
              className="bg-clip-text text-transparent italic pr-1"
              style={{
                backgroundImage: `linear-gradient(135deg, ${primary}, ${secondary})`,
              }}
            >
              Peace of Mind
            </span>
          </h2>

          <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 font-medium leading-relaxed">
            Every order is backed by our parent-first commitment to safety, speed, and genuine care.
          </p>
        </div>

        {/* Responsive Metrics Grid */}
        <div className={`grid ${gridColsClass} gap-4 sm:gap-6 lg:gap-8`}>
          {valuesToUse.map((value: any, index: number) => {
            const iconKey = value.icon || 'SparklesIcon';
            const Icon =
              (HeroIconsOutline as any)[iconKey] || HeroIconsOutline.SparklesIcon;

            return (
              <MetricCard
                key={value.id || index}
                index={index}
                title={value.title}
                description={value.description}
                Icon={Icon}
                color={value.color || (index % 2 === 0 ? secondary : primary)}
                secondaryColor={index % 2 === 0 ? primary : secondary}
              />
            );
          })}
        </div>
      </div>

      {/* --- PROPORTIONAL ORGANIC WAVE DIVIDER --- */}
      <div className="absolute bottom-0 left-0 w-full overflow-hidden leading-[0] transform rotate-180 pointer-events-none">
        <svg
          className="relative block w-[calc(100%+1.3px)] h-[72px] sm:h-[110px] lg:h-[145px]"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 1200 120"
          preserveAspectRatio="none"
        >
          {/* Animated Ambient Wave Layer */}
          <motion.path
            animate={{
              d: [
                'M0,0V46.29c47.79,22.2,103.59,32.17,158,28,70.36-5.37,136.33-33.31,206.8-37.5,73.84-4.36,147.54,16.88,218.2,35.26,69.27,18,138.3,24.88,209.4,13.08,36.15-6,69.85-17.84,104.45-29.34C989.49,25,1113,2,1200,34.58V0Z',
                'M0,0V46.29c47.79,22.2,120,10,180,20,70.36,15,136.33,10,206.8,5,73.84-10,147.54,5,218.2,20,69.27,15,138.3,10,209.4,0,36.15-15,69.85-10,104.45-5,70,10,180,20,280,30V0Z',
                'M0,0V46.29c47.79,22.2,103.59,32.17,158,28,70.36-5.37,136.33-33.31,206.8-37.5,73.84-4.36,147.54,16.88,218.2,35.26,69.27,18,138.3,24.88,209.4,13.08,36.15-6,69.85-17.84,104.45-29.34C989.49,25,1113,2,1200,34.58V0Z',
              ],
            }}
            transition={{ duration: 15, repeat: Infinity, ease: 'linear' }}
            fill={primary}
            fillOpacity="0.08"
          />
          {/* Main Solid Transition Wave */}
          <path
            d="M0,0V15.81C13,36.92,27.64,56.86,47.69,72.05,99.41,111.27,165,111,224.58,91.58c31.15-10.15,60.09-26.07,89.67-39.8,40.92-19,84.73-46,130.83-49.67,36.26-2.85,70.9,9.42,98.6,31.56,31.77,25.39,62.32,62,103.63,73,40.44,10.79,81.35-6.69,119.13-24.28s75.16-39,116.92-43.05c59.73-5.85,113.28,22.88,168.9,38.84,30.2,8.66,59,6.17,87.09-7.51,22.43-10.89,44.67-30.44,50.6-54.41V0Z"
            className="fill-white dark:fill-zinc-950 transition-colors duration-500"
          />
        </svg>
      </div>
    </section>
  );
}