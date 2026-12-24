"use client";

import React from 'react';
import { motion } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import {
  HeartIcon,
  ClipboardDocumentListIcon,
  BanknotesIcon,
  ShieldCheckIcon,
  UserGroupIcon
} from '@heroicons/react/24/solid';
import { HeroSlide } from '@/types/typings';
import { EditableElement, useEditableContent } from '@/contexts/EditableContentContext';
import { useClinicUrl } from '@/components/site/healthcare/clinic';

// --- Polished Animation Configs ---
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { delayChildren: 0.1, staggerChildren: 0.08 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", damping: 25, stiffness: 70 }
  },
};

const floatAnimation = {
  animate: {
    y: [0, -10, 0],
    transition: {
      duration: 6,
      ease: "easeInOut",
      repeat: Infinity,
    }
  }
};

const backgroundVariants = {
  initial: { scale: 1.02 },
  animate: {
    scale: 1.08,
    transition: { duration: 24, ease: "linear", repeat: Infinity, repeatType: "reverse" as const }
  }
};

const loader = ({ src, width, quality }: { src: string; width: number; quality?: number; }) => `${src}?w=${width}&q=${quality || 85}`;

interface HealthcareHeroProps {
  heroSlides?: HeroSlide[];
  slug?: string;
  themeSettings?: {
    primaryColor?: string;
    secondaryColor?: string;
  } | null;
  hasDoctors?: boolean;
}

export default function HealthcareHero({ heroSlides, themeSettings, hasDoctors }: HealthcareHeroProps) {
  const { isEditorMode, isPreviewMode } = useEditableContent();
  const buildUrl = useClinicUrl();
  const [activeSlideIndex, setActiveSlideIndex] = React.useState(0);

  const defaultSlide = {
    id: "default-slide",
    headline: "Care for you, and your family",
    subline: "Choose a service, pick a time that suits you and book online.",
    imageUrl: "https://images.unsplash.com/photo-1576091160550-fd419dba48e0?q=80&w=2070&auto=format&fit=crop",
    productImageUrl: "https://images.unsplash.com/photo-1576091160550-fd419dba48e0?q=80&w=2070&auto=format&fit=crop",
    ctaText: "Book an appointment",
    ctaLink: `/healthcare/booking`,
    badgeText: "",
  };

  const slides = heroSlides && heroSlides.length > 0 ? heroSlides : [defaultSlide];
  const primarySlide = slides[activeSlideIndex] || slides[0] || defaultSlide;

  const { headline, subline, imageUrl, productImageUrl, ctaText, ctaLink, badgeText } = primarySlide;
  const primaryColor = themeSettings?.primaryColor || "#0d9488";

  return (
    <section className="relative min-h-screen w-full overflow-hidden bg-slate-50 dark:bg-slate-950 flex items-center selection:bg-teal-500/20 selection:text-teal-900">
      {isEditorMode && !isPreviewMode && slides.length > 1 && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-2 rounded-full shadow-lg border border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-300">Edit Slide:</span>
          {slides.map((_, idx) => (
            <button
              key={idx}
              onClick={() => setActiveSlideIndex(idx)}
              className={`px-2.5 py-1 rounded-full font-bold transition-all ${activeSlideIndex === idx
                ? 'bg-teal-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                }`}
            >
              #{idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* --- BACKGROUND LAYER --- */}
      <div className="absolute inset-0 z-0">
        <motion.div
          className="relative w-full h-full"
          variants={backgroundVariants}
          initial="initial"
          animate="animate"
        >
          <EditableElement
            targetId="healthcare.home.healthcareHero.HealthcareHero.main.imageUrl"
            componentKey="HealthcareHero"
            elementKey="imageUrl"
            label="Hero Background Image"
            type="image"
            defaultValue={productImageUrl || imageUrl || "https://images.unsplash.com/photo-1576091160550-fd419dba48e0?q=80&w=2070&auto=format&fit=crop"}
            className="w-full h-full"
          >
            {(val) => (
              <Image decoding="async"
                src={val || productImageUrl || imageUrl || "https://images.unsplash.com/photo-1576091160550-fd419dba48e0?q=80&w=2070&auto=format&fit=crop"}
                alt={headline || "Healthcare Facility"}
                fill
                className="object-cover object-center mix-blend-multiply opacity-[0.25] lg:opacity-100"
                priority
              />
            )}
          </EditableElement>
        </motion.div>

        {/* Premium Soft White Overlays for maximum Light Mode readability */}
        <div className="absolute inset-0 bg-gradient-to-r from-white via-white/70 to-transparent dark:from-slate-950 dark:via-slate-950/80 z-10 hidden lg:block" />
        <div className="absolute inset-0 bg-gradient-to-t from-white via-white/60 to-white/40 dark:from-slate-950 dark:via-slate-950/70 dark:to-slate-950/50 z-10 lg:hidden" />

        {/* Dynamic Light Ambient Glow Blobs */}
        <div
          className="absolute top-1/4 right-1/4 w-[600px] h-[600px] rounded-full blur-[160px] opacity-20 pointer-events-none mix-blend-multiply animate-pulse"
          style={{ backgroundColor: primaryColor, animationDuration: '10s' }}
        />
        <div className="absolute bottom-12 left-1/3 w-[400px] h-[400px] rounded-full blur-[120px] opacity-10 pointer-events-none bg-blue-400" />
      </div>

      {/* --- CONTENT CONTAINER --- */}
      <div className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-32 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">

        {/* LEFT COLUMN: INFORMATION & ACTIONS */}
        <motion.div
          className="lg:col-span-7 space-y-8"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          {/* Light Mode Pill Badge */}
          {badgeText && (
            <motion.div variants={itemVariants} className="inline-block">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold tracking-wide uppercase text-teal-800 bg-teal-50 border border-teal-200/60 shadow-sm">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ backgroundColor: primaryColor }} />
                  <span className="relative inline-flex rounded-full h-2 w-2" style={{ backgroundColor: primaryColor }} />
                </span>
                <EditableElement
                  targetId="healthcare.home.healthcareHero.HealthcareHero.main.badgeText"
                  componentKey="HealthcareHero"
                  elementKey="badgeText"
                  label="Badge Text"
                  defaultValue={badgeText}
                  inline
                >
                  {(val) => <span>{val}</span>}
                </EditableElement>
              </span>
            </motion.div>
          )}

          {/* Clean Editorial Typography */}
          <EditableElement
            targetId="healthcare.home.healthcareHero.HealthcareHero.main.headline"
            componentKey="HealthcareHero"
            elementKey="headline"
            label="Headline"
            defaultValue={headline}
          >
            {(val) => {
              const text = (typeof val === 'string' ? val : headline) || "Compassionate Care, Tailored to You";
              return (
                <motion.h1
                  variants={itemVariants}
                  className="text-4xl sm:text-5xl md:text-6xl font-black text-slate-900 dark:text-white tracking-tight leading-[1.12]"
                >
                  {(text || '').split(',').map((chunk, index) => (
                    <span key={index} className={index === 1 ? "block mt-1 text-slate-800 dark:text-slate-100" : ""}>
                      {chunk}{index === 0 && text.includes(',') && ','}
                    </span>
                  ))}
                </motion.h1>
              );
            }}
          </EditableElement>

          {/* Crisp, Highly Readable Subtext */}
          <EditableElement
            targetId="healthcare.home.healthcareHero.HealthcareHero.main.subline"
            componentKey="HealthcareHero"
            elementKey="subline"
            label="Subline"
            defaultValue={subline}
          >
            {(val) => (
              <motion.p
                variants={itemVariants}
                className="text-base sm:text-lg text-slate-700 dark:text-slate-200 max-w-xl leading-relaxed font-normal"
              >
                {val}
              </motion.p>
            )}
          </EditableElement>

          {/* Actions */}
          <motion.div variants={itemVariants} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-2">
            {ctaLink && (
              <Link
                href={buildUrl(primarySlide.ctaText && /book|appoint|consult|schedule/i.test(primarySlide.ctaText) && ctaLink === '/products' ? '/healthcare/booking' : ctaLink)}
                className="group relative flex items-center justify-center px-8 py-4 rounded-2xl text-white font-bold shadow-lg transition-all duration-300 transform hover:-translate-y-0.5 active:translate-y-0 hover:shadow-xl"
                style={{ backgroundColor: primaryColor }}
              >
                <ClipboardDocumentListIcon className="w-5 h-5 mr-3 group-hover:scale-105 transition-transform" />
                <EditableElement
                  targetId="healthcare.home.healthcareHero.HealthcareHero.main.ctaText"
                  componentKey="HealthcareHero"
                  elementKey="ctaText"
                  label="Button Text"
                  defaultValue={ctaText || "Schedule Consultation"}
                  inline
                >
                  {(val) => <span>{val}</span>}
                </EditableElement>
              </Link>
            )}

            <Link
              href={buildUrl(hasDoctors ? '/healthcare/doctors' : '/healthcare/services')}
              className="group flex items-center justify-center px-8 py-4 rounded-2xl bg-white dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white text-slate-700 font-semibold border border-slate-200 shadow-sm transition-all duration-300 hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300"
            >
              <EditableElement
                targetId="healthcare.home.healthcareHero.exploreText"
                componentKey="HealthcareHero"
                elementKey="exploreText"
                label="Explore Button Text"
                defaultValue={hasDoctors ? "Meet our doctors" : "See our services"}
                inline
              >
                {(val) => <span>{val || "See our services"}</span>}
              </EditableElement>
            </Link>
          </motion.div>

          {/* Grid Feature Cards */}
          <motion.div
            variants={itemVariants}
            className="pt-4 grid grid-cols-3 gap-3 md:gap-4 max-w-lg"
          >
            {[
              { icon: ClipboardDocumentListIcon, title: "Book online", desc: "Any time of day" },
              { icon: BanknotesIcon, title: "Clear prices", desc: "Shown before you book" },
              { icon: HeartIcon, title: "Time with you", desc: "Your own appointment" }
            ].map((item, idx) => (
              <div
                key={idx}
                className="flex flex-col p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-sm transition-all duration-300 hover:border-slate-200"
              >
                <div className="p-2 w-fit rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 mb-3 text-slate-700">
                  <item.icon className="w-5 h-5 text-teal-600" />
                </div>
                <EditableElement
                  targetId={`healthcare.home.healthcareHero.feature${idx}.title`}
                  componentKey="HealthcareHero"
                  elementKey={`feature${idx}_title`}
                  label={`Feature ${idx + 1} Title`}
                  defaultValue={item.title}
                >
                  {(val) => <p className="text-slate-900 dark:text-white font-bold text-xs md:text-sm tracking-tight leading-tight mb-0.5">{val || item.title}</p>}
                </EditableElement>
                <EditableElement
                  targetId={`healthcare.home.healthcareHero.feature${idx}.desc`}
                  componentKey="HealthcareHero"
                  elementKey={`feature${idx}_desc`}
                  label={`Feature ${idx + 1} Description`}
                  defaultValue={item.desc}
                >
                  {(val) => <p className="text-slate-600 dark:text-slate-300 text-xs leading-snug">{val || item.desc}</p>}
                </EditableElement>
              </div>
            ))}
          </motion.div>
        </motion.div>



      </div>
    </section>
  );
}