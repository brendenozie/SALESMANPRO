'use client';

import React from 'react';
import { motion } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import { useThemeDestination } from '@/lib/website-builder/useThemeDestination';
import {
  ArrowRightIcon,
  SparklesIcon,
  HeartIcon,
} from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/website-builder/EditableElement';

interface Banner {
  badge: string;
  title: string;
  highlight: string;
  subtitle: string;
  buttonText: string;
  image: string;
  bgColor: string;
  href: string;
  icon: React.ElementType;
}

interface Props {
  primaryColor?: string;
  secondaryColor?: string;
}

export default function PromoBanners({
  primaryColor = '#F59E0B',
  secondaryColor = '#2563EB',
}: Props) {
  const resolveDestination = useThemeDestination();
  const banners: Banner[] = [
    {
      badge: 'All-in-One Boutique',
      title: 'A Pet Lover’s',
      highlight: 'Paradise',
      subtitle:
        'From gourmet treats and orthopedic beds to durable play gear—everything your best friend adores in one place.',
      buttonText: 'Shop Essentials',
      image:
        'https://images.unsplash.com/photo-1598133894008-61f7fdb8cc3a?auto=format&fit=crop&w=800&q=85',
      bgColor: primaryColor,
      href: '/petsecommerce/products',
      icon: SparklesIcon,
    },
    {
      badge: 'Adoption & Care',
      title: 'Adopt & Give',
      highlight: 'Them a Home',
      subtitle:
        'Welcome a rescued companion with our curated starter bundles—every purchase supports local shelter pets.',
      buttonText: 'Explore Bundles',
      image:
        'https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&w=800&q=85',
      bgColor: secondaryColor,
      href: '/petsecommerce/categories',
      icon: HeartIcon,
    },
  ];

  return (
    <section
      aria-label="Featured Pet Promotions"
      className="relative py-14 sm:py-20 lg:py-24 bg-[#FDFCFB] dark:bg-stone-950 transition-colors duration-500 overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
          {banners.map((banner, index) => {
            const Icon = banner.icon;

            return (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: index * 0.12 }}
                viewport={{ once: true, amount: 0.2 }}
                whileHover={{ y: -4 }}
                className="group relative rounded-[2rem] sm:rounded-[2.5rem] overflow-hidden shadow-[0_20px_50px_-15px_rgba(0,0,0,0.14)] border border-black/5 dark:border-white/10 min-h-[300px] sm:min-h-[330px] flex flex-col sm:flex-row items-center justify-between p-6 sm:p-8 lg:p-9 gap-6"
                style={{ backgroundColor: banner.bgColor }}
              >
                {/* Depth & Contrast Layers (Ensures readability on bright or dark custom colors) */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-br from-stone-950/65 via-stone-950/45 to-stone-950/20 pointer-events-none"
                />
                <div
                  aria-hidden="true"
                  className="absolute -bottom-16 -left-16 w-64 h-64 rounded-full bg-white/15 blur-3xl pointer-events-none"
                />

                {/* Left Text Content */}
                <div className="relative z-10 flex-1 min-w-0 flex flex-col items-start text-left space-y-3.5 sm:space-y-4">
                  {/* Frosted Eyebrow Pill */}
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-white">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[10px] font-extrabold uppercase tracking-[0.18em]">
                      {banner.badge}
                    </span>
                  </div>

                  {/* Editorial Headline */}
                  <EditableElement
                    targetId={`home.promo-banners.items.${index}.title`}
                    componentKey="PromoBanners"
                    elementKey="title"
                    label="Banner Title"
                    type="text"
                    defaultValue={`${banner.title} ${banner.highlight}`}
                  >
                    <h3 className="text-2xl sm:text-3xl xl:text-[2.15rem] font-black text-white leading-[1.1] tracking-tight">
                      {banner.title}{' '}
                      <span className="block font-serif italic font-bold text-white/95">
                        {banner.highlight}
                      </span>
                    </h3>
                  </EditableElement>

                  {/* Supporting Copy */}
                  <EditableElement
                    targetId={`home.promo-banners.items.${index}.subtitle`}
                    componentKey="PromoBanners"
                    elementKey="subtitle"
                    label="Banner Subtitle"
                    type="text"
                    defaultValue={banner.subtitle}
                  >
                    <p className="text-xs sm:text-sm text-white/90 font-medium leading-relaxed max-w-xs sm:max-w-sm">
                      {banner.subtitle}
                    </p>
                  </EditableElement>

                  {/* High-Contrast CTA Pill */}
                  <div className="pt-1">
                    <EditableElement
                      targetId={`home.promo-banners.items.${index}.buttonText`}
                      componentKey="PromoBanners"
                      elementKey="buttonText"
                      label="Button Text"
                      type="text"
                      defaultValue={banner.buttonText}
                    >
                      <Link
                        href={resolveDestination(null, banner.href)}
                        className="inline-flex items-center gap-2.5 px-6 py-3 sm:py-3.5 bg-white text-stone-950 font-extrabold text-xs uppercase tracking-widest rounded-2xl shadow-lg hover:bg-stone-100 active:scale-[0.98] transition-all"
                      >
                        <span>{banner.buttonText}</span>
                        <ArrowRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
                      </Link>
                    </EditableElement>
                  </div>
                </div>

                {/* Right Studio Portrait Card */}
                <div className="relative z-10 w-full sm:w-44 md:w-52 lg:w-44 xl:w-52 h-48 sm:h-60 shrink-0">
                  <EditableElement
                    targetId={`home.promo-banners.items.${index}.image`}
                    componentKey="PromoBanners"
                    elementKey="image"
                    label="Banner Image"
                    type="image"
                    defaultValue={banner.image}
                    className="w-full h-full"
                  >
                    <div className="relative w-full h-full rounded-[1.75rem] overflow-hidden border-4 border-white/85 shadow-2xl bg-stone-900/20 sm:rotate-2 group-hover:rotate-0 transition-transform duration-500">
                      <Image
                        decoding="async"
                        src={banner.image}
                        alt={`${banner.title} ${banner.highlight}`}
                        fill
                        sizes="(max-width: 639px) 100vw, 210px"
                        className="object-cover object-center transition-transform duration-700 group-hover:scale-108"
                      />
                    </div>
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