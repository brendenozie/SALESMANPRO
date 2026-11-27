'use client';

import React from 'react';
import { EditableElement } from '@/contexts/EditableContentContext';
import { motion } from 'framer-motion';
import {
  TruckIcon,
  ShieldCheckIcon,
  SparklesIcon,
  ChatBubbleLeftRightIcon,
  HeartIcon,
  GiftIcon,
  CheckBadgeIcon,
} from '@heroicons/react/24/outline';

interface Props {
  primaryColor?: string;
  secondaryColor?: string;
}

export default function StoreFeatures({
  primaryColor = '#FFB344',
  secondaryColor = '#9575CD',
}: Props) {
  const features = [
    {
      icon: TruckIcon,
      title: 'Lightning Delivery',
      description:
        'Same-day city-wide dispatch so your furry friend never has to wait for dinner or favorite treats.',
      grid: 'sm:col-span-2 lg:col-span-2',
      gradient:
        'from-amber-50/90 via-white to-orange-50/50 dark:from-amber-950/30 dark:via-stone-900 dark:to-stone-900',
      border: 'border-amber-200/70 dark:border-amber-800/40',
      iconTint: primaryColor,
      tag: 'Same-Day Dispatch',
      metric: 'Free on orders over KSh 3,500',
    },
    {
      icon: HeartIcon,
      title: 'Vet & Pet Approved',
      description:
        'Every ingredient, chew, and bed is screened for safety and tested by picky furry critics.',
      grid: 'sm:col-span-1 lg:col-span-2',
      gradient:
        'from-rose-50/90 via-white to-pink-50/50 dark:from-rose-950/30 dark:via-stone-900 dark:to-stone-900',
      border: 'border-rose-200/70 dark:border-rose-800/40',
      iconTint: '#F43F5E',
      tag: '100% Non-Toxic',
      metric: 'Curated by pet nutritionists',
    },
    {
      icon: ShieldCheckIcon,
      title: 'Secure Paw-ments',
      description:
        'Seamless mobile money, card checkout, and hassle-free 14-day size or taste exchanges.',
      grid: 'sm:col-span-1 lg:col-span-2',
      gradient:
        'from-emerald-50/90 via-white to-teal-50/50 dark:from-emerald-950/30 dark:via-stone-900 dark:to-stone-900',
      border: 'border-emerald-200/70 dark:border-emerald-800/40',
      iconTint: '#10B981',
      tag: 'Easy Exchanges',
      metric: 'Encrypted M-Pesa & Card checkout',
    },
    {
      icon: ChatBubbleLeftRightIcon,
      title: '24/7 Pet Care Concierge',
      description:
        'Not sure which harness size or kibble formula fits best? Chat directly with real pet specialists anytime.',
      grid: 'sm:col-span-1 lg:col-span-3',
      gradient:
        'from-violet-50/90 via-white to-purple-50/50 dark:from-violet-950/30 dark:via-stone-900 dark:to-stone-900',
      border: 'border-violet-200/70 dark:border-violet-800/40',
      iconTint: secondaryColor,
      tag: 'Real Humans',
      metric: 'Avg. WhatsApp reply under 3 mins',
    },
    {
      icon: GiftIcon,
      title: 'Paw-Points & Birthday Treats',
      description:
        'Earn loyalty rewards on every bag of food or toy, plus a complimentary surprise on your pet’s birthday.',
      grid: 'sm:col-span-1 lg:col-span-3',
      gradient:
        'from-sky-50/90 via-white to-cyan-50/50 dark:from-sky-950/30 dark:via-stone-900 dark:to-stone-900',
      border: 'border-sky-200/70 dark:border-sky-800/40',
      iconTint: '#0EA5E9',
      tag: 'VIP Club',
      metric: '5% back in treat credits',
    },
  ];

  return (
    <section
      aria-label="Why Pet Parents Choose Us"
      className="relative bg-white dark:bg-stone-950 py-16 sm:py-24 lg:py-28 transition-colors duration-500 overflow-hidden"
    >
      {/* Subtle Ambient Corner Glows */}
      <div
        className="absolute -top-24 -left-24 w-[380px] h-[380px] rounded-full blur-[130px] opacity-15 pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />
      <div
        className="absolute -bottom-24 -right-24 w-[420px] h-[420px] rounded-full blur-[140px] opacity-15 pointer-events-none"
        style={{ backgroundColor: secondaryColor }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 relative z-10">
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12 sm:mb-16">
          <div className="max-w-2xl">
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-stone-50 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 shadow-2xs mb-4"
            >
              <SparklesIcon className="w-4 h-4 shrink-0" style={{ color: primaryColor }} />
              <EditableElement
                targetId="home.features.badge"
                componentKey="StoreFeaturesSection"
                elementKey="badge"
                label="Features Section Badge"
                inline
              >
                <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.22em] text-stone-500 dark:text-stone-400">
                  Our Promise to Pet Parents
                </span>
              </EditableElement>
            </motion.div>

            <EditableElement
              targetId="home.features.heading"
              componentKey="StoreFeaturesSection"
              elementKey="heading"
              label="Features Section Heading"
            >
              <motion.h2
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="text-3xl sm:text-5xl lg:text-6xl font-black text-stone-900 dark:text-white leading-[1.06] tracking-tight"
              >
                Giving your pet the{' '}
                <span
                  className="block sm:inline font-serif italic font-bold"
                  style={{ color: primaryColor }}
                >
                  best life possible.
                </span>
              </motion.h2>
            </EditableElement>
          </div>

          <EditableElement
            targetId="home.features.subtext"
            componentKey="StoreFeaturesSection"
            elementKey="subtext"
            label="Features Section Subtext"
            type="textarea"
          >
            <motion.p
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              className="text-stone-600 dark:text-stone-400 text-sm sm:text-base font-medium leading-relaxed max-w-md lg:text-right"
            >
              We don&apos;t just stock shelves—we curate joyful, safe, and durable essentials that deepen the bond with your best friend.
            </motion.p>
          </EditableElement>
        </div>

        {/* Balanced 6-Column Bento Grid (3 cards on top row, 2 wider cards on bottom row) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 sm:gap-5 lg:gap-6">
          {features.map((feature, index) => {
            const Icon = feature.icon;

            return (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.45, delay: index * 0.07 }}
                whileHover={{ y: -4 }}
                className={`group relative p-6 sm:p-8 rounded-[2rem] sm:rounded-[2.25rem] overflow-hidden bg-gradient-to-br ${feature.gradient} border ${feature.border} transition-all duration-300 hover:shadow-[0_20px_45px_-12px_rgba(0,0,0,0.08)] dark:hover:shadow-[0_20px_45px_-12px_rgba(0,0,0,0.45)] flex flex-col justify-between min-h-[230px] sm:min-h-[250px] ${feature.grid}`}
              >
                {/* Oversized Thematic Watermark Icon */}
                <div
                  aria-hidden="true"
                  className="absolute -bottom-6 -right-6 opacity-[0.045] dark:opacity-[0.06] group-hover:scale-110 group-hover:-rotate-6 transition-transform duration-700 pointer-events-none"
                >
                  <Icon className="w-40 h-40 sm:w-44 sm:h-44" />
                </div>

                {/* Top Row: Icon Badge + Tag */}
                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-3 mb-5">
                    <div
                      className="w-12 h-12 sm:w-13 sm:h-13 rounded-2xl flex items-center justify-center bg-white dark:bg-stone-800 shadow-sm border border-stone-100 dark:border-stone-700/70 transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-3"
                      style={{ color: feature.iconTint }}
                    >
                      <Icon className="w-6 h-6" />
                    </div>

                    {feature.tag && (
                      <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] bg-white/90 dark:bg-stone-800/90 backdrop-blur-xs px-3 py-1.5 rounded-full text-stone-700 dark:text-stone-200 border border-stone-200/60 dark:border-stone-700 shadow-2xs">
                        {feature.tag}
                      </span>
                    )}
                  </div>

                  {/* Card Title */}
                  <EditableElement
                    targetId={`home.features.items.${index}.title`}
                    componentKey="StoreFeaturesSection"
                    elementKey="title"
                    label={`Feature ${index + 1} Title`}
                    defaultValue={feature.title}
                  >
                    {(val) => (
                      <h3 className="font-serif italic font-bold text-2xl sm:text-[1.65rem] text-stone-900 dark:text-white tracking-tight mb-2">
                        {val ?? feature.title}
                      </h3>
                    )}
                  </EditableElement>

                  {/* Card Description */}
                  <EditableElement
                    targetId={`home.features.items.${index}.description`}
                    componentKey="StoreFeaturesSection"
                    elementKey="description"
                    label={`Feature ${index + 1} Description`}
                    type="textarea"
                    defaultValue={feature.description}
                  >
                    {(val) => (
                      <p className="text-stone-600 dark:text-stone-300 text-sm font-medium leading-relaxed max-w-md">
                        {val ?? feature.description}
                      </p>
                    )}
                  </EditableElement>
                </div>

                {/* Bottom Trust Proof Footer */}
                <div className="relative z-10 mt-6 pt-4 border-t border-stone-200/60 dark:border-stone-800/80 flex items-center gap-2 text-xs font-bold text-stone-500 dark:text-stone-400">
                  <CheckBadgeIcon
                    className="w-4 h-4 shrink-0"
                    style={{ color: feature.iconTint }}
                  />
                  <span>{feature.metric}</span>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}