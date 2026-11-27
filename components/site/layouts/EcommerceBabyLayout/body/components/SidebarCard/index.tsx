'use client';

import React from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/24/outline';

interface SidebarCardProps {
  title: string;
  subtitle: string;
  badge?: string;
  href?: string;
  img: string;
  lightBg: string;
  accentColor?: string;
}

export default function SidebarCard({
  title,
  subtitle,
  badge,
  href = '/babyecommerce/products',
  img,
  lightBg,
  accentColor = '#18181B',
}: SidebarCardProps) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const mouseXSpring = useSpring(x, { stiffness: 150, damping: 20 });
  const mouseYSpring = useSpring(y, { stiffness: 150, damping: 20 });

  const rotateX = useTransform(mouseYSpring, [-0.5, 0.5], ['4deg', '-4deg']);
  const rotateY = useTransform(mouseXSpring, [-0.5, 0.5], ['-4deg', '4deg']);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - rect.left) / rect.width - 0.5);
    y.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <Link
      href={href}
      className="flex-none xl:flex-1 w-[80vw] sm:w-[48%] xl:w-full min-w-[240px] xl:min-w-0 snap-center block focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 rounded-[2rem] xl:rounded-[2.5rem]"
    >
      <motion.div
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
          ['--card-bg' as any]: lightBg,
        }}
        whileHover={{ y: -4 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="
          group relative isolate overflow-hidden
          h-[210px] sm:h-[235px] xl:h-full
          rounded-[2rem] xl:rounded-[2.5rem]
          p-6 sm:p-7
          bg-[var(--card-bg)] dark:bg-zinc-900
          border border-zinc-200/60 dark:border-zinc-800
          shadow-[0_12px_30px_rgba(0,0,0,0.03)]
          flex flex-col justify-between
        "
      >
        {/* AMBIENT GLOW */}
        <div
          className="absolute -top-10 -right-10 w-36 h-36 rounded-full blur-3xl opacity-25 pointer-events-none"
          style={{ backgroundColor: accentColor }}
        />

        {/* TEXT HEADER */}
        <div
          className="relative z-20 max-w-[62%] space-y-1.5"
          style={{ transform: 'translateZ(30px)' }}
        >
          {badge && (
            <span
              className="inline-block text-[9px] font-extrabold uppercase tracking-[0.16em] px-2.5 py-0.5 rounded-full bg-white/85 dark:bg-zinc-800 shadow-2xs"
              style={{ color: accentColor }}
            >
              {badge}
            </span>
          )}

          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400 pt-1">
            {subtitle}
          </p>

          <h3 className="text-2xl xl:text-[1.75rem] font-serif italic text-zinc-900 dark:text-white leading-tight">
            {title}
          </h3>
        </div>

        {/* ACTION CTA */}
        <div
          className="relative z-20 flex items-center gap-2.5"
          style={{ transform: 'translateZ(30px)' }}
        >
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-zinc-900 dark:bg-white flex items-center justify-center text-white dark:text-zinc-900 shadow-md group-hover:scale-110 transition-transform">
            <ArrowRightIcon className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </div>
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-zinc-700 dark:text-zinc-300 opacity-80 group-hover:opacity-100 transition-opacity">
            Shop Now
          </span>
        </div>

        {/* CIRCULAR / PILL CROPPED PRODUCT PREVIEW */}
        <motion.div
          style={{ transform: 'translateZ(50px)' }}
          className="
            absolute right-3 bottom-3 sm:right-4 sm:bottom-4
            w-28 h-28 sm:w-36 sm:h-36 xl:w-36 xl:h-36 2xl:w-44 2xl:h-44
            rounded-[1.75rem] overflow-hidden
            border-4 border-white dark:border-zinc-800
            shadow-[0_15px_30px_rgba(0,0,0,0.12)]
            pointer-events-none
          "
        >
          <Image
            src={img}
            alt={`${title} ${subtitle}`}
            fill
            sizes="(max-width: 639px) 112px, 176px"
            className="object-cover transition-transform duration-700 group-hover:scale-110"
          />
        </motion.div>
      </motion.div>
    </Link>
  );
}