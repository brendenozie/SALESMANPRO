'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement } from '@/contexts/EditableContentContext';
import {
  WrenchScrewdriverIcon,
  BoltIcon,
  ArrowUpRightIcon,
  ShieldCheckIcon
} from '@heroicons/react/24/solid';

const promoBanners = [
  {
    code: 'SYS-01',
    title: 'MOTOR PERFORMANCE',
    subtitle: 'Engineered speed & thermal efficiency',
    price: 'KES 14,000',
    discount: 'TUNER PACKAGE',
    image:
      'https://images.unsplash.com/photo-1599908617830-466d62886a87?q=80&w=800&auto=format&fit=crop',
    icon: WrenchScrewdriverIcon,
    tag: 'Tuner Series'
  },
  {
    code: 'SYS-02',
    title: 'CHASSIS CONTROL',
    subtitle: 'Stop. Turn. Corner. Perfected.',
    buttonText: 'Order Kit',
    discount: 'OEM CERTIFIED',
    image:
      'https://images.unsplash.com/photo-1594918731327-a068f86f787e?q=80&w=800&auto=format&fit=crop',
    isSpecial: true,
    icon: ShieldCheckIcon,
    tag: 'SafeDrive Dynamics'
  },
  {
    code: 'SYS-03',
    title: 'DRIVEVOLT TECH',
    subtitle: 'Next-Gen Power & Diagnostics',
    price: 'From KES 2,500',
    discount: 'NEW INNOVATION',
    image:
      'https://images.unsplash.com/photo-1631165416041-9447b864f7df?q=80&w=800&auto=format&fit=crop',
    accentOverride: '#3B82F6',
    icon: BoltIcon,
    tag: 'Energy Diagnostics'
  }
];

export default function AutomotivePromoBannerSection() {
  const resolveDestination = useThemeDestination();
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F59E0B';

  return (
    <section
      style={{ '--primary-color': primaryColor } as React.CSSProperties}
      className="relative py-14 sm:py-20 lg:py-24 bg-zinc-50/70 dark:bg-[#09090b] border-t border-zinc-200/80 dark:border-zinc-900 transition-colors duration-300 overflow-hidden"
    >
      {/* Subtle Architectural Dot Grid */}
      <div
        className="absolute inset-0 opacity-[0.035] dark:opacity-[0.06] pointer-events-none z-0"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
          backgroundSize: '32px 32px'
        }}
      />

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 lg:gap-6 items-stretch">
          {promoBanners.map((banner, index) => {
            const cardAccent = banner.accentOverride || primaryColor;
            const Icon = banner.icon;
            const destinationHref = resolveDestination(null, '/automotiveecommerce/products');

            return (
              <motion.article
                key={banner.code}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.08, duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                viewport={{ once: true, amount: 0.15 }}
                className={`group relative rounded-2xl sm:rounded-3xl overflow-hidden border transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl flex flex-col justify-between min-h-[340px] sm:min-h-[370px] ${banner.isSpecial
                    ? 'bg-zinc-950 border-zinc-800 text-white shadow-xl shadow-zinc-950/20 dark:shadow-black/70'
                    : 'bg-white dark:bg-zinc-900/90 border-zinc-200/90 dark:border-zinc-800/90 text-zinc-950 dark:text-white shadow-lg shadow-zinc-200/60 dark:shadow-black/50'
                  }`}
              >
                {/* Top Dynamic Accent Bar */}
                <div
                  className="absolute top-0 inset-x-0 h-1 scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-500 z-30"
                  style={{ backgroundColor: cardAccent }}
                />

                {/* Ambient Corner Glow */}
                <div
                  className="absolute -top-20 -right-20 w-56 h-56 rounded-full blur-[90px] opacity-15 group-hover:opacity-25 transition-opacity duration-500 pointer-events-none z-0"
                  style={{ backgroundColor: cardAccent }}
                />

                {/* Visual Chamber (Right-Aligned Blended Backdrop) */}
                <div className="relative h-40 sm:h-44 w-full overflow-hidden bg-zinc-200 dark:bg-zinc-950">
                  <Image
                    decoding="async"
                    src={banner.image}
                    alt={banner.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover scale-100 group-hover:scale-105 transition-transform duration-700 ease-out brightness-90 group-hover:brightness-100"
                  />

                  {/* Smooth Gradient Transition into Card Body */}
                  <div
                    className={`absolute inset-0 bg-gradient-to-t ${banner.isSpecial
                        ? 'from-zinc-950 via-zinc-950/35 to-black/25'
                        : 'from-white via-white/25 to-black/20 dark:from-zinc-900 dark:via-zinc-900/30 dark:to-black/25'
                      }`}
                  />

                  {/* Top Telemetry Badge & Discount Pill */}
                  <div className="relative z-10 flex items-center justify-between gap-2 p-4 sm:p-5">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-white">
                      <Icon className="w-3.5 h-3.5 flex-shrink-0" style={{ color: cardAccent }} />
                      <EditableElement
                        targetId={`home.promo-banners.items.${index}.tag`}
                        componentKey="PromoBannerGrid"
                        elementKey="tag"
                        label="Banner Tag"
                        type="text"
                        defaultValue={banner.tag}
                      >
                        <span className="font-mono text-[10px] font-extrabold uppercase tracking-[0.18em]">
                          {banner.tag}
                        </span>
                      </EditableElement>
                    </div>

                    <EditableElement
                      targetId={`home.promo-banners.items.${index}.discount`}
                      componentKey="PromoBannerGrid"
                      elementKey="discount"
                      label="Banner Badge"
                      type="text"
                      defaultValue={banner.discount}
                    >
                      <span
                        style={
                          banner.isSpecial
                            ? { backgroundColor: cardAccent, color: '#09090b' }
                            : undefined
                        }
                        className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-md shadow-sm ${banner.isSpecial
                            ? ''
                            : 'bg-white/95 dark:bg-zinc-950/90 text-zinc-950 dark:text-white border border-zinc-200/80 dark:border-zinc-800'
                          }`}
                      >
                        {banner.discount}
                      </span>
                    </EditableElement>
                  </div>
                </div>

                {/* Card Body Content */}
                <div className="relative z-10 flex-1 p-5 sm:p-6 pt-2 flex flex-col justify-between">
                  <div className="mb-5">
                    <EditableElement
                      targetId={`home.promo-banners.items.${index}.title`}
                      componentKey="PromoBannerGrid"
                      elementKey="title"
                      label="Banner Title"
                      type="text"
                      defaultValue={banner.title}
                    >
                      <h3 className="text-2xl sm:text-3xl font-black leading-[1.02] tracking-tight uppercase mb-2.5">
                        {banner.title}
                      </h3>
                    </EditableElement>

                    <EditableElement
                      targetId={`home.promo-banners.items.${index}.subtitle`}
                      componentKey="PromoBannerGrid"
                      elementKey="subtitle"
                      label="Banner Subtitle"
                      type="text"
                      defaultValue={banner.subtitle}
                    >
                      <p
                        className={`text-xs sm:text-sm font-medium leading-relaxed border-l-2 pl-3 ${banner.isSpecial
                            ? 'text-zinc-300'
                            : 'text-zinc-600 dark:text-zinc-300'
                          }`}
                        style={{ borderColor: cardAccent }}
                      >
                        {banner.subtitle}
                      </p>
                    </EditableElement>
                  </div>

                  {/* Bottom Price / CTA Footer */}
                  <div
                    className={`pt-3.5 border-t flex items-center justify-between gap-3 ${banner.isSpecial
                        ? 'border-zinc-800/90'
                        : 'border-zinc-200/80 dark:border-zinc-800/80'
                      }`}
                  >
                    {banner.isSpecial ? (
                      <>
                        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                          {banner.code} // PRO SPEC
                        </span>

                        <Link href={destinationHref}>
                          <motion.span
                            whileHover={{ scale: 1.03 }}
                            whileTap={{ scale: 0.97 }}
                            style={{ backgroundColor: cardAccent }}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-zinc-950 text-xs font-black uppercase tracking-[0.15em] shadow-md hover:brightness-105 transition-all cursor-pointer"
                          >
                            <span>{banner.buttonText}</span>
                            <ArrowUpRightIcon className="w-3.5 h-3.5" />
                          </motion.span>
                        </Link>
                      </>
                    ) : (
                      <>
                        {banner.price ? (
                          <div className="leading-none">
                            <span className="block text-[9px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-1">
                              Package Rate
                            </span>
                            <p className="text-lg sm:text-xl font-black tracking-tight text-zinc-950 dark:text-white">
                              {banner.price}
                            </p>
                          </div>
                        ) : (
                          <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                            {banner.code}
                          </span>
                        )}

                        <Link
                          href={destinationHref}
                          className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-zinc-800 dark:text-zinc-200 group-hover:opacity-90 transition-opacity"
                        >
                          <span>Explore</span>
                          <ArrowUpRightIcon
                            className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                            style={{ color: cardAccent }}
                          />
                        </Link>
                      </>
                    )}
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}