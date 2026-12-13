'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { EditableElement } from '@/components/site/EditableElement';
import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';
import { useStoreContext } from '@/contexts/StoreContext';
import {
  BoltIcon,
  TruckIcon,
  CpuChipIcon,
  ShieldCheckIcon,
  ArrowUpRightIcon,
  ShoppingCartIcon,
  SparklesIcon,
} from '@heroicons/react/24/solid';

interface PromoGridItem {
  id: number;
  code: string;
  title: string;
  label?: string;
  price?: string;
  discount?: string;
  highlight?: string;
  subtitle?: string;
  buttonText?: string;
  accentHex?: string;
  icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  image: string;
  href: string;
  isCenter?: boolean;
}

const promoItems: PromoGridItem[] = [
  {
    id: 1,
    code: '01 // DEPT',
    title: 'POWER TOOLS',
    label: 'Brushless & Cordless',
    accentHex: '#F59E0B',
    icon: BoltIcon,
    image: 'https://images.unsplash.com/photo-1504148455328-c376907d081c',
    href: '/hardwareecommerce/products?category=power-tools',
  },
  {
    id: 2,
    code: '02 // FLEET',
    title: 'HEAVY MACHINERY',
    price: 'KSH 45,000',
    discount: 'REBATE AVAILABLE',
    accentHex: '#F97316',
    icon: TruckIcon,
    image: 'https://images.unsplash.com/photo-1581094288338-2314dddb7ecc',
    href: '/hardwareecommerce/products?category=machinery',
  },
  {
    id: 3,
    code: 'EXPO // 2026',
    title: 'The Annual Builder Expo',
    highlight: 'SITE WIDE\nSALE',
    subtitle: 'Equip Your Next Project With Certified Heavy-Duty Gear',
    buttonText: 'Secure Equipment',
    image: 'https://images.unsplash.com/photo-1503387762-592dea58ef23',
    href: '/hardwareecommerce/products',
    isCenter: true,
  },
  {
    id: 4,
    code: '03 // GRID',
    title: 'ELECTRICAL',
    label: 'Panels, Wiring & Breakers',
    accentHex: '#0EA5E9',
    icon: CpuChipIcon,
    image: 'https://images.unsplash.com/photo-1558434195-096860368d40',
    href: '/hardwareecommerce/products?category=electrical',
  },
  {
    id: 5,
    code: '04 // PPE',
    title: 'SITE SAFETY',
    label: 'ISO-Certified Protection',
    accentHex: '#10B981',
    icon: ShieldCheckIcon,
    image: 'https://images.unsplash.com/photo-1516937941344-00b4e0337589',
    href: '/hardwareecommerce/products?category=safety',
  },
];

export default function HardwarePromoGrid() {
  const resolveDestination = useThemeDestination();
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F59E0B';

  return (
    <section
      aria-label="Hardware Department Showcase Grid"
      className="w-full py-12 sm:py-18 lg:py-24 bg-white dark:bg-[#09090b] border-t border-zinc-100 dark:border-zinc-900 transition-colors duration-300"
    >
      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8">
        {/*
          Responsive Bento Matrix:
          - Mobile (<640px): Single column stack, Center Spotlight featured first
          - Tablet (640px–1023px): 2-column balanced grid with full-width Center Spotlight on top
          - Desktop (1024px+): 4-column x 2-row symmetric architectural bento (Side Cards + 2x2 Center Hero)
        */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 lg:grid-rows-2 gap-4 sm:gap-5 lg:gap-6">
          {promoItems.map((item, idx) =>
            item.isCenter ? (
              <CenterHeroTile
                key={item.id}
                item={item}
                idx={idx}
                primaryColor={primaryColor}
                href={resolveDestination(null, item.href)}
              />
            ) : (
              <DepartmentTile
                key={item.id}
                item={item}
                idx={idx}
                primaryColor={primaryColor}
                href={resolveDestination(null, item.href)}
              />
            )
          )}
        </div>
      </div>
    </section>
  );
}

function CenterHeroTile({
  item,
  idx,
  primaryColor,
  href,
}: {
  item: PromoGridItem;
  idx: number;
  primaryColor: string;
  href: string;
}) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{ delay: idx * 0.06, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      viewport={{ once: true, amount: 'some' }}
      className="group relative order-first lg:order-none sm:col-span-2 lg:col-span-2 lg:row-span-2 rounded-2xl sm:rounded-3xl lg:rounded-[2.25rem] overflow-hidden bg-zinc-950 border border-zinc-800/90 shadow-xl dark:shadow-2xl min-h-[380px] sm:min-h-[440px] lg:min-h-[560px] flex flex-col justify-between p-6 sm:p-10 lg:p-12 text-center"
    >
      {/* Top Brand Accent Bar */}
      <div
        className="absolute top-0 inset-x-0 h-1 z-30"
        style={{ backgroundColor: primaryColor }}
      />

      {/* Background Photography */}
      <Image
        decoding="async"
        src={item.image}
        alt={item.title}
        fill
        sizes="(max-width: 1024px) 100vw, 50vw"
        className="object-cover object-center opacity-45 grayscale-[0.2] group-hover:grayscale-0 group-hover:scale-105 transition-all duration-700 ease-out"
      />

      {/* Radial & Linear Readability Scrims */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/65 to-black/45 pointer-events-none" />
      <div
        className="absolute inset-0 opacity-20 pointer-events-none"
        style={{
          backgroundImage: `radial-gradient(circle at center, ${primaryColor}55 0%, transparent 70%)`,
        }}
      />

      {/* Precision Blueprint Grid Overlay */}
      <div
        className="absolute inset-0 opacity-[0.07] pointer-events-none text-white"
        style={{
          backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
          backgroundSize: '36px 36px',
        }}
      />

      {/* Top Telemetry Header */}
      <div className="relative z-20 flex items-center justify-between w-full font-mono text-[10px] sm:text-xs text-zinc-400 select-none">
        <span>+ {item.code}</span>
        <span className="inline-flex items-center gap-1.5 text-white/80">
          <span
            className="w-1.5 h-1.5 rounded-full animate-pulse"
            style={{ backgroundColor: primaryColor }}
          />
          LIVE EVENT
        </span>
      </div>

      {/* Center Feature Copy */}
      <div className="relative z-20 my-auto py-6 sm:py-8 flex flex-col items-center max-w-lg mx-auto">
        <div
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.24em] mb-4 sm:mb-5"
          style={{
            borderColor: `${primaryColor}66`,
            color: primaryColor,
          }}
        >
          <SparklesIcon className="w-3.5 h-3.5 flex-shrink-0" />
          <EditableElement
            targetId="home.promogrid.center.title"
            label="Promo Grid Center Title"
            defaultValue={item.title}
            inline
          >
            <span>{item.title}</span>
          </EditableElement>
        </div>

        <h3 className="text-[clamp(2.25rem,5vw,4.5rem)] font-black tracking-tight leading-[0.94] text-white uppercase mb-3 sm:mb-4">
          {(item.highlight || '').split('\n').map((line, i) => (
            <span key={i} className="block">
              {line}
            </span>
          ))}
        </h3>

        <p className="text-zinc-300 font-medium text-xs sm:text-sm md:text-base leading-relaxed max-w-md mb-6 sm:mb-8">
          <EditableElement
            targetId="home.promogrid.center.subtitle"
            label="Promo Grid Center Subtitle"
            defaultValue={item.subtitle}
            inline
          >
            <span>{item.subtitle}</span>
          </EditableElement>
        </p>

        <Link href={href} className="w-full sm:w-auto">
          <motion.span
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3.5 sm:px-8 sm:py-4 rounded-xl sm:rounded-2xl font-extrabold text-xs uppercase tracking-[0.16em] text-white shadow-xl hover:shadow-2xl transition-all cursor-pointer"
            style={{ backgroundColor: primaryColor }}
          >
            <ShoppingCartIcon className="w-4 h-4 flex-shrink-0" />
            <EditableElement
              targetId="home.promogrid.center.buttonText"
              label="Promo Grid Center Button"
              defaultValue={item.buttonText || 'Secure Equipment'}
              inline
            >
              <span>{item.buttonText || 'Secure Equipment'}</span>
            </EditableElement>
            <ArrowUpRightIcon className="w-4 h-4 flex-shrink-0" />
          </motion.span>
        </Link>
      </div>

      {/* Bottom Precision Corner Footer */}
      <div className="relative z-20 flex items-center justify-between w-full font-mono text-[10px] text-zinc-500 select-none">
        <span>ISO-9001 CERTIFIED</span>
        <span>BULK DISPATCH READY</span>
      </div>
    </motion.article>
  );
}

function DepartmentTile({
  item,
  idx,
  primaryColor,
  href,
}: {
  item: PromoGridItem;
  idx: number;
  primaryColor: string;
  href: string;
}) {
  const [hovered, setHovered] = useState(false);
  const Icon = item.icon;
  const tileAccent = item.accentHex || primaryColor;

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{ delay: idx * 0.06, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      viewport={{ once: true, amount: 'some' }}
      className="lg:col-span-1 lg:row-span-1"
    >
      <Link
        href={href}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          borderColor: hovered ? `${primaryColor}66` : undefined,
        }}
        className="group relative h-full min-h-[250px] sm:min-h-[270px] rounded-2xl sm:rounded-3xl bg-gradient-to-b from-zinc-50 via-white to-zinc-100/90 dark:from-zinc-900 dark:via-[#121215] dark:to-zinc-950 border border-zinc-200/90 dark:border-zinc-800/90 overflow-hidden p-5 sm:p-6 lg:p-7 flex flex-col justify-between shadow-xs hover:shadow-xl dark:hover:shadow-[0_24px_48px_-12px_rgba(0,0,0,0.65)] transition-all duration-300 hover:-translate-y-1"
      >
        {/* Top Accent Edge Bar on Hover */}
        <div
          className="absolute top-0 inset-x-0 h-1 origin-left scale-x-0 group-hover:scale-x-100 transition-transform duration-300 z-30"
          style={{ backgroundColor: primaryColor }}
        />

        {/* Background Photography with Clean Readability Fade */}
        <div className="absolute inset-0 pointer-events-none">
          <Image
            decoding="async"
            src={item.image}
            alt={item.title}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            className="object-cover object-center opacity-20 dark:opacity-15 grayscale group-hover:grayscale-0 group-hover:scale-105 transition-all duration-700"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-white via-white/85 to-white/40 dark:from-zinc-950 dark:via-zinc-950/85 dark:to-zinc-950/45" />
        </div>

        {/* Top Row: Icon Badge + Telemetry / Rebate Pill */}
        <div className="relative z-20 flex items-start justify-between gap-2">
          <div
            className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 flex items-center justify-center shadow-2xs transition-all duration-300 group-hover:scale-105 group-hover:border-transparent"
            style={{
              backgroundColor: hovered ? primaryColor : undefined,
            }}
          >
            {Icon && (
              <Icon
                className="w-5 h-5 sm:w-6 sm:h-6 transition-colors duration-300"
                style={{
                  color: hovered ? '#ffffff' : tileAccent,
                }}
              />
            )}
          </div>

          {item.discount ? (
            <span className="px-2.5 py-1 rounded-md bg-red-600 text-white font-mono text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider shadow-xs">
              {item.discount}
            </span>
          ) : (
            <span className="font-mono text-[10px] font-bold tracking-widest uppercase text-zinc-400 dark:text-zinc-500">
              {item.code}
            </span>
          )}
        </div>

        {/* Bottom Info & Action */}
        <div className="relative z-20 mt-6">
          {item.label && (
            <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400 mb-1">
              {item.label}
            </span>
          )}

          <h4 className="text-lg sm:text-xl lg:text-2xl font-black text-zinc-900 dark:text-white leading-tight uppercase tracking-tight">
            <EditableElement
              targetId={`home.promogrid.item.${item.id}.title`}
              label="Promo Item Title"
              defaultValue={item.title}
              inline
            >
              <span>{item.title}</span>
            </EditableElement>
          </h4>

          {item.price && (
            <p
              className="mt-1 font-mono text-base sm:text-lg font-extrabold tracking-tight"
              style={{ color: primaryColor }}
            >
              {item.price}
            </p>
          )}

          <div className="mt-3 pt-3 border-t border-zinc-200/70 dark:border-zinc-800/80 flex items-center justify-between">
            <span
              className="font-mono text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400 transition-colors"
              style={{ color: hovered ? primaryColor : undefined }}
            >
              Catalog Access
            </span>
            <span
              className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center transition-all duration-200"
              style={{
                backgroundColor: hovered ? primaryColor : undefined,
                borderColor: hovered ? primaryColor : undefined,
              }}
            >
              <ArrowUpRightIcon className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-300 group-hover:text-white transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}