'use client';

import React, { useRef, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  StarIcon,
  HeartIcon,
  ChatBubbleLeftRightIcon,
  CheckBadgeIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from '@heroicons/react/24/outline';

import { EditableElement } from '@/contexts/EditableContentContext';
import { Testimonial } from '@/types/typings';
import { useStoreContext } from '@/contexts/StoreContext';

const sampleTestimonials: Testimonial[] = [
  {
    authorName: 'Sarah Jenkins',
    quote:
      "The organic swaddles are a game changer! So soft on my newborn's skin. The quality exceeded my expectations and the colors are just beautiful.",
    avatarUrl: 'https://i.pravatar.cc/150?u=sarah',
  },
  {
    authorName: 'Mark Thompson',
    quote:
      'Finally a baby shop that cares about sustainability as much as style. The delivery was incredibly fast and the packaging was plastic-free!',
    avatarUrl: 'https://i.pravatar.cc/150?u=mark',
  },
  {
    authorName: 'Elena Rodriguez',
    quote:
      "Fantastic experience! The customer support team helped me pick the perfect gift set for my sister. It's now her favorite nursery item.",
    avatarUrl: 'https://i.pravatar.cc/150?u=elena',
  },
];

interface TestimonialsSectionProps {
  testimonials?: Testimonial[] | null;
}

export default function TestimonialsSection({
  testimonials,
}: TestimonialsSectionProps) {
  const { storeFormData } = useStoreContext();
  const primary = storeFormData?.themeSettings?.primaryColor || '#FF8FA3';
  const secondary = storeFormData?.themeSettings?.secondaryColor || '#70D6FF';

  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeSlide, setActiveSlide] = useState(0);

  const items =
    testimonials && testimonials.length > 0 ? testimonials : sampleTestimonials;

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || items.length <= 1) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) return;
    const ratio = el.scrollLeft / maxScroll;
    const idx = Math.round(ratio * (items.length - 1));
    setActiveSlide(Math.min(items.length - 1, Math.max(0, idx)));
  }, [items.length]);

  const scrollToSlide = (index: number) => {
    const el = scrollRef.current;
    if (!el || items.length <= 1) return;
    const clamped = Math.min(items.length - 1, Math.max(0, index));
    const maxScroll = el.scrollWidth - el.clientWidth;
    const targetLeft = (clamped / (items.length - 1)) * maxScroll;
    el.scrollTo({ left: targetLeft, behavior: 'smooth' });
    setActiveSlide(clamped);
  };

  return (
    <section
      aria-label="Customer Testimonials"
      className="relative py-16 sm:py-20 lg:py-28 bg-white dark:bg-zinc-950 transition-colors duration-500 overflow-hidden"
    >
      {/* Ambient Dual-Tone Nursery Glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-24 left-[15%] w-[320px] sm:w-[480px] lg:w-[620px] h-[320px] sm:h-[480px] lg:h-[620px] blur-[120px] sm:blur-[150px] opacity-25 dark:opacity-15 rounded-full"
          style={{ backgroundColor: `${secondary}45` }}
        />
        <div
          className="absolute -bottom-24 right-[12%] w-[300px] sm:w-[460px] lg:w-[600px] h-[300px] sm:h-[460px] lg:h-[600px] blur-[120px] sm:blur-[150px] opacity-25 dark:opacity-15 rounded-full"
          style={{ backgroundColor: `${primary}40` }}
        />
      </div>

      <div className="max-w-[1680px] mx-auto px-4 sm:px-8 lg:px-12 relative z-10">
        {/* Editorial Header */}
        <div className="text-center mb-10 sm:mb-14 lg:mb-16 max-w-3xl mx-auto space-y-3 sm:space-y-4">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-zinc-50/95 dark:bg-zinc-900/95 backdrop-blur-md border border-zinc-200/70 dark:border-zinc-800 shadow-2xs"
          >
            <HeartIcon className="w-4 h-4" style={{ color: primary }} />
            <EditableElement
              targetId="home.testimonials.badge"
              label="Badge Text"
              defaultValue="Trusted by Parents"
            >
              <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.24em] text-zinc-600 dark:text-zinc-300">
                Trusted by Parents
              </span>
            </EditableElement>
          </motion.div>

          <EditableElement
            targetId="home.testimonials.title"
            label="Section Title"
            defaultValue="Real Stories from The Nursery"
          >
            <h2 className="text-[clamp(2.15rem,4.5vw,4.25rem)] font-black text-zinc-900 dark:text-white leading-[0.98] tracking-tight">
              Real Stories from{' '}
              <span
                className="bg-clip-text text-transparent italic pr-1"
                style={{
                  backgroundImage: `linear-gradient(135deg, ${primary}, ${secondary})`,
                }}
              >
                The Nursery
              </span>
            </h2>
          </EditableElement>

          <EditableElement
            targetId="home.testimonials.description"
            label="Section Description"
            type="textarea"
            defaultValue="There’s nothing more precious than your baby’s comfort. Hear why thousands of families choose us for their first moments."
          >
            <p className="text-sm sm:text-base lg:text-lg text-zinc-500 dark:text-zinc-400 font-medium leading-relaxed max-w-2xl mx-auto">
              There’s nothing more precious than your baby’s comfort. Hear why thousands of families choose us for their first moments.
            </p>
          </EditableElement>
        </div>

        {/* Responsive Testimonials Layout: Snap Carousel on Mobile (< md), Staggered 3-Col Grid on Desktop (md+) */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex md:grid md:grid-cols-3 overflow-x-auto md:overflow-visible scrollbar-hide snap-x snap-mandatory gap-5 sm:gap-6 lg:gap-8 pb-4 md:pb-0 -mx-4 px-4 sm:-mx-8 sm:px-8 md:mx-0 md:px-0 items-stretch"
        >
          {items.map((t, index) => {
            const accentColor = index % 2 === 0 ? primary : secondary;
            const initials = (t.authorName || 'P')
              .split(' ')
              .map((n) => n[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();

            return (
              <motion.article
                key={index}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.5,
                  delay: Math.min(index * 0.08, 0.25),
                  ease: 'easeOut',
                }}
                viewport={{ once: true, margin: '-40px' }}
                className={`snap-start flex-shrink-0 w-[85vw] max-w-[360px] md:w-auto md:max-w-none flex flex-col justify-between group relative ${
                  index === 1 && items.length >= 3 ? 'lg:translate-y-6' : ''
                }`}
              >
                {/* Speech Bubble Card */}
                <div className="relative flex-1 flex flex-col justify-between bg-zinc-50/90 dark:bg-zinc-900/80 backdrop-blur-md p-6 sm:p-8 lg:p-9 rounded-[1.75rem] sm:rounded-[2.25rem] lg:rounded-[2.75rem] border border-zinc-200/75 dark:border-zinc-800/90 shadow-xs transition-all duration-400 group-hover:bg-white dark:group-hover:bg-zinc-900 group-hover:shadow-2xl group-hover:-translate-y-1.5 group-hover:border-zinc-300/80 dark:group-hover:border-zinc-700">
                  {/* Subtle Top Gradient Accent Line */}
                  <div
                    className="absolute inset-x-8 top-0 h-0.5 rounded-full opacity-50 group-hover:opacity-100 transition-opacity"
                    style={{
                      background: `linear-gradient(90deg, ${primary}, ${secondary})`,
                    }}
                  />

                  {/* Speech Bubble Tail */}
                  <div className="hidden sm:block absolute -bottom-2.5 left-10 w-5 h-5 bg-zinc-50 dark:bg-zinc-900 border-r border-b border-zinc-200/75 dark:border-zinc-800/90 rotate-45 transition-colors duration-400 group-hover:bg-white dark:group-hover:bg-zinc-900" />

                  <div>
                    {/* Rating Row + Watermark Icon */}
                    <div className="flex items-center justify-between gap-2 mb-5">
                      <div
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/40"
                        aria-label="5 out of 5 stars"
                      >
                        {[...Array(5)].map((_, i) => (
                          <StarIcon
                            key={i}
                            className="w-3.5 h-3.5 text-amber-400 fill-amber-400"
                          />
                        ))}
                      </div>

                      <ChatBubbleLeftRightIcon
                        className="w-7 h-7 opacity-15 group-hover:opacity-35 transition-opacity"
                        style={{ color: accentColor }}
                      />
                    </div>

                    {/* Quote */}
                    <EditableElement
                      targetId={`home.testimonials.items.${index}.quote`}
                      label={`Testimonial ${index + 1} Quote`}
                      type="textarea"
                      defaultValue={t.quote}
                    >
                      <blockquote className="text-base sm:text-lg lg:text-xl text-zinc-800 dark:text-zinc-100 font-bold leading-relaxed tracking-tight">
                        “{t.quote}”
                      </blockquote>
                    </EditableElement>
                  </div>

                  {/* Subtle Verified Purchase Pill inside card bottom */}
                  <div className="mt-6 pt-4 border-t border-zinc-200/60 dark:border-zinc-800/80 flex items-center gap-1.5 text-[11px] font-bold text-zinc-400 dark:text-zinc-500">
                    <CheckBadgeIcon className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
                    <span>Verified Nursery Order</span>
                  </div>
                </div>

                {/* Author Attribution Seal */}
                <div className="mt-5 sm:mt-7 flex items-center gap-3.5 px-3 sm:px-5">
                  <div className="relative shrink-0">
                    <div
                      className="absolute inset-0 rounded-2xl scale-110 blur-md opacity-0 group-hover:opacity-35 transition-opacity pointer-events-none"
                      style={{ backgroundColor: accentColor }}
                    />
                    {t.avatarUrl ? (
                      <img
                        src={t.avatarUrl}
                        alt={t.authorName || 'Parent'}
                        className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-cover border-2 border-white dark:border-zinc-800 shadow-md transition-transform duration-300 group-hover:scale-105 group-hover:rotate-3"
                      />
                    ) : (
                      <div
                        className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center text-white font-black text-sm border-2 border-white dark:border-zinc-800 shadow-md"
                        style={{
                          background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                        }}
                      >
                        {initials}
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 text-left">
                    <EditableElement
                      targetId={`home.testimonials.items.${index}.author`}
                      label={`Testimonial ${index + 1} Author`}
                      defaultValue={t.authorName}
                    >
                      <h4 className="text-sm sm:text-base font-black text-zinc-900 dark:text-white leading-tight truncate">
                        {t.authorName}
                      </h4>
                    </EditableElement>

                    <div className="flex items-center gap-1.5 mt-1">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: accentColor }}
                      />
                      <EditableElement
                        targetId={`home.testimonials.items.${index}.role`}
                        label={`Testimonial ${index + 1} Role`}
                        defaultValue="Verified Parent"
                      >
                        <p className="text-[10px] sm:text-[11px] font-extrabold text-zinc-400 dark:text-zinc-500 uppercase tracking-widest">
                          Verified Parent
                        </p>
                      </EditableElement>
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>

        {/* Mobile Carousel Controls & Dots (< md) */}
        {items.length > 1 && (
          <div className="mt-6 flex md:hidden items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              {items.map((_, idx) => {
                const isActive = idx === activeSlide;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Go to testimonial ${idx + 1}`}
                    onClick={() => scrollToSlide(idx)}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      isActive ? 'w-7' : 'w-2 bg-zinc-200 dark:bg-zinc-800'
                    }`}
                    style={isActive ? { backgroundColor: primary } : undefined}
                  />
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous testimonial"
                onClick={() => scrollToSlide(activeSlide - 1)}
                disabled={activeSlide === 0}
                className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 disabled:opacity-35 transition-opacity"
              >
                <ChevronLeftIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next testimonial"
                onClick={() => scrollToSlide(activeSlide + 1)}
                disabled={activeSlide === items.length - 1}
                className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 disabled:opacity-35 transition-opacity"
              >
                <ChevronRightIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Dynamic Social Proof Summary Bar */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className="mt-14 sm:mt-20 lg:mt-24 pt-8 sm:pt-12 border-t border-zinc-200/70 dark:border-zinc-800/80 flex flex-col sm:flex-row items-center justify-between gap-6 sm:gap-10"
        >
          <div className="flex items-center justify-center sm:justify-start gap-6 sm:gap-10 w-full sm:w-auto">
            <div className="text-center sm:text-left">
              <div className="flex items-baseline justify-center sm:justify-start gap-1">
                <span className="text-3xl sm:text-4xl lg:text-5xl font-black text-zinc-900 dark:text-white tracking-tight tabular-nums">
                  4.9
                </span>
                <span className="text-base sm:text-lg font-extrabold text-zinc-400">/5</span>
              </div>
              <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.2em] text-zinc-400 dark:text-zinc-500">
                Average Rating
              </span>
            </div>

            <div className="h-10 w-px bg-zinc-200 dark:bg-zinc-800" />

            <div className="text-center sm:text-left">
              <span
                className="block text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight tabular-nums bg-clip-text text-transparent"
                style={{
                  backgroundImage: `linear-gradient(135deg, ${primary}, ${secondary})`,
                }}
              >
                12K+
              </span>
              <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.2em] text-zinc-400 dark:text-zinc-500">
                Families Served
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="flex -space-x-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <img
                  key={i}
                  src={`https://i.pravatar.cc/100?u=${i + 10}`}
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover border-2 sm:border-3 border-white dark:border-zinc-950 shadow-md"
                  alt="Happy Parent"
                />
              ))}
              <div
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border-2 sm:border-3 border-white dark:border-zinc-950 flex items-center justify-center text-[10px] font-black text-white shadow-md"
                style={{ backgroundColor: primary }}
              >
                +12k
              </div>
            </div>
            <p className="hidden lg:block text-xs font-bold text-zinc-500 dark:text-zinc-400 max-w-[160px] leading-snug">
              Join thousands of happy parents nationwide
            </p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}