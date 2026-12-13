'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement } from '@/components/website-builder/EditableElement';
import {
  WrenchScrewdriverIcon,
  BoltIcon,
  ShieldCheckIcon,
  ArrowUpRightIcon,
  CubeTransparentIcon,
} from '@heroicons/react/24/solid';

interface PromoBannerItem {
  code: string;
  title: string;
  subtitle: string;
  price?: string;
  buttonText?: string;
  discount: string;
  image: string;
  baseColor?: string;
  isSpecial?: boolean;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  tag: string;
  href: string;
}

const promoBanners: PromoBannerItem[] = [
  {
    code: '01 // TOOLS',
    title: 'POWER TOOLS',
    subtitle: 'High-torque brushless engineering',
    price: 'KES 8,500',
    discount: 'TRADE-IN DEAL',
    image: 'https://images.unsplash.com/photo-1504148455328-c376907d081c',
    baseColor: '#F59E0B',
    icon: WrenchScrewdriverIcon,
    tag: 'Pro Series',
    href: '/hardwareecommerce/products?category=power-tools',
  },
  {
    code: '02 // PPE',
    title: 'SITE SAFETY',
    subtitle: 'Zero-compromise certified protection',
    buttonText: 'Bulk Order',
    discount: 'OSHA COMPLIANT',
    image: 'https://images.unsplash.com/photo-1516937941344-00b4e0337589',
    isSpecial: true,
    icon: ShieldCheckIcon,
    tag: 'Safety First',
    href: '/hardwareecommerce/products?category=safety',
  },
  {
    code: '03 // GRID',
    title: 'ELECTRICAL',
    subtitle: 'High-voltage distribution & panels',
    price: 'From KES 1,200',
    discount: 'NEW INVENTORY',
    image: 'https://images.unsplash.com/photo-1558434195-096860368d40',
    baseColor: '#0EA5E9',
    icon: BoltIcon,
    tag: 'Energy Tech',
    href: '/hardwareecommerce/products?category=electrical',
  },
];

export default function HardwarePromoBannerSection() {
  const resolveDestination = useThemeDestination();
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F59E0B';

  return (
    <section
      aria-label="Hardware Department Highlights"
      className="w-full py-12 sm:py-18 lg:py-24 bg-white dark:bg-[#09090b] border-t border-zinc-100 dark:border-zinc-900 transition-colors duration-300 overflow-hidden"
    >
      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8">
        {/*
          Responsive 3-Column Feature Strip:
          - Mobile (<768px): Single column stack, featured "Site Safety" card elevated first
          - Tablet (768px–1023px): 2-column grid with featured card spanning full width on top
          - Desktop (1024px+): Balanced 3-column symmetric showcase
        */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6 items-stretch">
          {promoBanners.map((banner, index) => (
            <PromoBannerCard
              key={banner.code}
              banner={banner}
              index={index}
              primaryColor={primaryColor}
              href={resolveDestination(null, banner.href)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function PromoBannerCard({
  banner,
  index,
  primaryColor,
  href,
}: {
  banner: PromoBannerItem;
  index: number;
  primaryColor: string;
  href: string;
}) {
  const [hovered, setHovered] = useState(false);
  const Icon = banner.icon;
  const cardAccent = banner.isSpecial
    ? primaryColor
    : banner.baseColor || primaryColor;

  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      viewport={{ once: true, amount: 'some' }}
      className={
        banner.isSpecial
          ? 'order-first lg:order-none md:col-span-2 lg:col-span-1'
          : ''
      }
    >
      <Link
        href={href}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          borderColor: hovered
            ? `${cardAccent}80`
            : banner.isSpecial
            ? `${primaryColor}55`
            : undefined,
        }}
        className={`group relative h-full min-h-[300px] sm:min-h-[340px] lg:min-h-[370px] rounded-2xl sm:rounded-3xl overflow-hidden border p-5 sm:p-7 lg:p-8 flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 shadow-xs hover:shadow-2xl ${
          banner.isSpecial
            ? 'bg-gradient-to-br from-zinc-900 via-[#121215] to-black text-white'
            : 'bg-gradient-to-br from-zinc-50 via-white to-zinc-100/90 dark:from-zinc-900 dark:via-[#121215] dark:to-zinc-950 border-zinc-200/90 dark:border-zinc-800/90 text-zinc-900 dark:text-white'
        }`}
      >
        {/* Top Accent Edge Bar */}
        <div
          className={`absolute top-0 inset-x-0 h-1 z-30 transition-transform duration-300 origin-left ${
            banner.isSpecial ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
          }`}
          style={{ backgroundColor: cardAccent }}
        />

        {/* Precision Blueprint Grid Underlay */}
        <div
          className={`absolute inset-0 pointer-events-none ${
            banner.isSpecial
              ? 'opacity-[0.06] text-white'
              : 'opacity-[0.035] dark:opacity-[0.06] text-zinc-900 dark:text-white'
          }`}
          style={{
            backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
            backgroundSize: '28px 28px',
          }}
        />

        {/* Ambient Corner Glow */}
        <div
          className="absolute -bottom-16 -right-16 w-56 h-56 rounded-full blur-[90px] opacity-15 group-hover:opacity-30 transition-opacity duration-500 pointer-events-none"
          style={{ backgroundColor: cardAccent }}
        />

        {/* ===================================================================
            TOP ROW: CATEGORY TAG & OFFER BADGE
        ==================================================================== */}
        <div className="relative z-20 flex items-center justify-between gap-2">
          <div
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border ${
              banner.isSpecial
                ? 'bg-white/10 backdrop-blur-md border-white/15'
                : 'bg-white dark:bg-zinc-900 border-zinc-200/90 dark:border-zinc-800 shadow-2xs'
            }`}
          >
            <Icon
              className="w-3.5 h-3.5 flex-shrink-0"
              style={{ color: cardAccent }}
            />
            <EditableElement
              targetId={`home.promo-banners.items.${index}.tag`}
              componentKey="PromoBannerGrid"
              elementKey="tag"
              label="Banner Tag"
              type="text"
              defaultValue={banner.tag}
            >
              <span
                className={`font-mono text-[10px] font-bold uppercase tracking-[0.2em] ${
                  banner.isSpecial
                    ? 'text-white'
                    : 'text-zinc-700 dark:text-zinc-300'
                }`}
              >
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
              className="px-2.5 py-1 rounded-md font-mono text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider shadow-2xs"
              style={
                banner.isSpecial
                  ? { backgroundColor: primaryColor, color: '#ffffff' }
                  : {
                      backgroundColor: `${cardAccent}1A`,
                      color: cardAccent,
                    }
              }
            >
              {banner.discount}
            </span>
          </EditableElement>
        </div>

        {/* ===================================================================
            MIDDLE COPY BLOCK (Constrained width so product visual never overlaps)
        ==================================================================== */}
        <div className="relative z-20 my-6 max-w-[62%] sm:max-w-[60%]">
          <span
            className={`block font-mono text-[10px] font-bold tracking-widest uppercase mb-1.5 ${
              banner.isSpecial
                ? 'text-zinc-400'
                : 'text-zinc-400 dark:text-zinc-500'
            }`}
          >
            {banner.code}
          </span>

          <EditableElement
            targetId={`home.promo-banners.items.${index}.title`}
            componentKey="PromoBannerGrid"
            elementKey="title"
            label="Banner Title"
            type="text"
            defaultValue={banner.title}
          >
            <h3 className="text-[clamp(1.5rem,2.6vw,2.35rem)] font-black leading-[0.98] tracking-tight uppercase mb-2.5">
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
              className={`text-xs sm:text-sm font-medium leading-snug border-l-2 pl-2.5 ${
                banner.isSpecial
                  ? 'text-zinc-300'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
              style={{ borderColor: cardAccent }}
            >
              {banner.subtitle}
            </p>
          </EditableElement>
        </div>

        {/* ===================================================================
            BOTTOM ACTION & PRICING ROW
        ==================================================================== */}
        <div className="relative z-20 flex items-end justify-between gap-3 pt-2">
          {banner.isSpecial ? (
            <span
              className="inline-flex items-center gap-2.5 px-5 py-3 rounded-xl text-xs font-extrabold uppercase tracking-[0.14em] text-white shadow-lg transition-transform duration-200 group-hover:scale-[1.02]"
              style={{ backgroundColor: primaryColor }}
            >
              <CubeTransparentIcon className="w-4 h-4 flex-shrink-0" />
              <span>{banner.buttonText || 'Bulk Order'}</span>
              <ArrowUpRightIcon className="w-4 h-4 flex-shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          ) : (
            <div className="space-y-1.5">
              {banner.price && (
                <p className="font-mono text-lg sm:text-xl lg:text-2xl font-black tracking-tight">
                  {banner.price}
                </p>
              )}
              <div className="inline-flex items-center gap-1.5 font-mono text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-white transition-colors">
                <span>Procurement Path</span>
                <ArrowUpRightIcon
                  className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  style={{ color: cardAccent }}
                />
              </div>
            </div>
          )}
        </div>

        {/* ===================================================================
            CONTAINED PRODUCT VISUAL BAY (No overflow clipping or text collision)
        ==================================================================== */}
        <div className="absolute right-3 bottom-3 sm:right-4 sm:bottom-4 w-[42%] sm:w-[44%] h-[56%] sm:h-[62%] z-10 pointer-events-none flex items-end justify-end">
          {/* Subtle Technical Pedestal Ring */}
          <div
            className="absolute right-2 bottom-2 w-28 h-28 sm:w-36 sm:h-36 rounded-full border border-dashed opacity-25 group-hover:scale-110 transition-transform duration-500"
            style={{ borderColor: cardAccent }}
          />

          <div className="relative w-full h-full transition-transform duration-500 ease-out group-hover:scale-105 group-hover:-translate-y-1">
            <Image
              decoding="async"
              src={banner.image}
              alt={banner.title}
              fill
              sizes="(max-width: 768px) 45vw, (max-width: 1024px) 25vw, 18vw"
              className="object-contain object-right-bottom rounded-xl grayscale-[0.25] group-hover:grayscale-0 transition-all duration-500 drop-shadow-[0_14px_24px_rgba(0,0,0,0.22)]"
            />
          </div>
        </div>
      </Link>
    </motion.article>
  );
}