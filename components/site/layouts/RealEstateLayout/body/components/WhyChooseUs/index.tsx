"use client";

import React, { useEffect, useState, useRef } from 'react';
import { motion, useAnimation, Variants } from 'framer-motion';
import Image from 'next/image';
import {
  SparklesIcon,
  ShieldCheckIcon,
  HandThumbUpIcon,
  BuildingOfficeIcon,
  UsersIcon,
  TrophyIcon,
  GlobeAltIcon,
  ChartBarSquareIcon, // New icon for metrics
  CurrencyDollarIcon, // New icon for metrics
} from '@heroicons/react/24/solid';
import { Award, ICoreValue, Metric } from '@/types/typings';
import { EditableElement, useEditableContent } from "@/contexts/EditableContentContext";
import type { SectionText } from "../../../sectionText";

// Mocking the image loader
const customLoader = ({ src, width, quality }: any) => {
  return `${src}?w=${width}&q=${quality || 75}`;
};

// Animation variants for staggered reveal of items
const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.2,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 40, scale: 0.95 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: "spring",
      stiffness: 100,
      damping: 10,
    },
  },
};

// Function to get Heroicon component
const getIconComponent = (iconName: string) => {
  switch (iconName) {
    case 'SparklesIcon': return SparklesIcon;
    case 'ShieldCheckIcon': return ShieldCheckIcon;
    case 'HandThumbUpIcon': return HandThumbUpIcon;
    case 'BuildingOfficeIcon': return BuildingOfficeIcon;
    case 'UsersIcon': return UsersIcon;
    case 'TrophyIcon': return TrophyIcon;
    case 'GlobeAltIcon': return GlobeAltIcon;
    case 'ChartBarSquareIcon': return ChartBarSquareIcon;
    case 'CurrencyDollarIcon': return CurrencyDollarIcon;
    default: return ShieldCheckIcon;
  }
};

// --- Internal Component: Feature Card ---
function FeatureCardV2({ item, index }: { item: ICoreValue; index: number }) {
  const Icon = getIconComponent(item.icon || 'ShieldCheckIcon');
  const cardId = item.id || String(index);
  
  // Custom theme colors for rotating cards (Emerald, Amber, Indigo)
  const colors = [
    { primary: 'emerald', secondary: 'green', ring: 'ring-emerald-500' },
    { primary: 'amber', secondary: 'yellow', ring: 'ring-amber-500' },
    { primary: 'indigo', secondary: 'purple', ring: 'ring-indigo-500' },
    { primary: 'rose', secondary: 'pink', ring: 'ring-rose-500' },
  ];
  const theme = colors[index % colors.length];

  return (
    <motion.div
      variants={itemVariants}
      whileHover={{ scale: 1.02, boxShadow: "0 15px 30px rgba(0,0,0,0.15)" }}
      className={`relative rounded-xl p-0.5 shadow-2xl transition-all duration-300 transform-gpu
                  bg-gradient-to-br from-${theme.primary}-500 to-${theme.secondary}-500
                  dark:bg-gradient-to-br dark:from-gray-800 dark:to-gray-900 
                  hover:scale-105 hover:z-10`}
    >
      <div
        className="bg-white dark:bg-gray-800 rounded-[10px] p-8 h-full flex flex-col items-center text-center 
                   focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-offset-4 focus-visible:${theme.ring} focus-visible:ring-offset-white dark:focus-visible:ring-offset-gray-900"
      >
        <div className={`p-4 rounded-full bg-${theme.primary}-100 text-${theme.primary}-600 dark:bg-${theme.primary}-800/30 dark:text-${theme.primary}-400 mb-6`}>
          <Icon className="w-8 h-8" />
        </div>
        <EditableElement
          targetId={`realestate.home.why_choose_us.items.${cardId}.title`}
          componentKey="WhyChooseUs"
          elementKey="title"
          label={`${item.title} Title`}
          defaultValue={item.title}
          type="text"
        >
          {(val) => (
            <h3 className="text-2xl font-bold text-gray-900 dark:text-gray-50 mb-3 leading-snug">
              {val || item.title}
            </h3>
          )}
        </EditableElement>
        <EditableElement
          targetId={`realestate.home.why_choose_us.items.${cardId}.description`}
          componentKey="WhyChooseUs"
          elementKey="description"
          label={`${item.title} Description`}
          defaultValue={item.description}
          type="textarea"
        >
          {(val) => (
            <p className="text-gray-700 dark:text-gray-300 text-base flex-grow">
              {val || item.description}
            </p>
          )}
        </EditableElement>
      </div>
    </motion.div>
  );
}

// --- Main Component ---
export default function WhyChooseUs({ CoreValues, metrics, awards, sectionContent }: { CoreValues: ICoreValue[]; metrics: Metric[] | null; awards: Award[] | null ; sectionContent?: SectionText }) {
  const featuresToRender: ICoreValue[] = Array.isArray(CoreValues) ? CoreValues : [];
  const metricsToRender: Metric[] = Array.isArray(metrics) ? metrics : [];
  const awardsToRender: Award[] = Array.isArray(awards) ? awards : [];
  const { isEditorMode } = useEditableContent();
  if (!isEditorMode && !featuresToRender.length && !metricsToRender.length && !awardsToRender.length) return null;
  
  return (
    <section className="bg-gray-50 dark:bg-gray-900 py-20 sm:py-28 relative overflow-hidden">
      {/* Background radial glow */}
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top,_var(--tw-color-gray-200)_0%,_transparent_70%)] opacity-30 dark:opacity-20 dark:bg-[radial-gradient(ellipse_at_top,_var(--tw-color-emerald-950)_0%,_transparent_70%)]"/>
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10">

        {/* Section Heading */}
        <EditableElement
          targetId="realestate.home.why_choose_us.title"
          componentKey="WhyChooseUs"
          elementKey="title"
          label="Section Title"
          defaultValue={sectionContent?.title || "Your Trusted Partner in Real Estate"}
          type="text"
        >
          {(inline) => { const val = inline || sectionContent?.title; return (
            <motion.h2
              className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-gray-900 dark:text-gray-50 mb-4"
              initial={{ opacity: 0, y: -30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.5 }}
              transition={{ duration: 0.7, ease: "easeOut" }}
            >
              {val ? (
                val
              ) : (
                <>
                  Your Trusted Partner in <span className="text-emerald-600 dark:text-teal-400">Real Estate</span>
                </>
              )}
            </motion.h2>
          ); }}
        </EditableElement>

        <EditableElement
          targetId="realestate.home.why_choose_us.description"
          componentKey="WhyChooseUs"
          elementKey="description"
          label="Narrative Description"
          defaultValue={sectionContent?.subtitle || "Discover the core values and exceptional results that make us the preferred choice for property owners and investors."}
          type="textarea"
        >
          {(inline) => { const val = inline || sectionContent?.subtitle; return (
            <motion.p
              className="text-lg sm:text-xl text-gray-600 dark:text-gray-400 max-w-3xl mx-auto mb-16"
              initial={{ opacity: 0, y: -10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.5 }}
              transition={{ delay: 0.2, duration: 0.7 }}
            >
              {val || "Discover the core values and exceptional results that make us the preferred choice for property owners and investors."}
            </motion.p>
          ); }}
        </EditableElement>
        
        {/* Core Value Proposition Cards */}
        <motion.div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 mb-20 auto-rows-fr"
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
        >
          {featuresToRender.slice(0, 4).map((item, idx) => ( // Limiting to 4 for better visual grid
            <FeatureCardV2 key={item.id || idx} item={item} index={idx} />
          ))}
        </motion.div>
        
        {metricsToRender.length > 0 && (<>
        <hr className="my-16 border-gray-200 dark:border-gray-800" />

        {/* Metrics/Stats Section (Count-Up Effect) */}
        <div className="mb-20">
          <EditableElement
            targetId="realestate.home.why_choose_us.metrics_title"
            componentKey="WhyChooseUs"
            elementKey="metrics_title"
            label="Metrics Title"
            defaultValue="Our Achievements in Numbers"
            type="text"
          >
            {(val) => (
              <motion.h3
                className="text-3xl sm:text-4xl font-extrabold text-gray-900 dark:text-gray-50 mb-12"
                initial={{ opacity: 0, y: -20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.5 }}
                transition={{ delay: 0.1, duration: 0.6 }}
              >
                {val || "Our Achievements in Numbers"}
              </motion.h3>
            )}
          </EditableElement>
          <motion.div
            className="grid grid-cols-2 lg:grid-cols-4 gap-8"
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
          >
            {metricsToRender.slice(0, 4).map((m, idx) => (
              <MetricCounterCard key={m.id || idx} metric={m} index={idx} />
            ))}
          </motion.div>
        </div>
        </>)}

        {/* Awards Section (Reduced size, higher impact) */}
        {awardsToRender.length > 0 && (
          <div className="mt-16">
            <EditableElement
              targetId="realestate.home.why_choose_us.awards_title"
              componentKey="WhyChooseUs"
              elementKey="awards_title"
              label="Awards Title"
              defaultValue="Recognized for Excellence"
              type="text"
            >
              {(val) => (
                <motion.h3
                  className="text-3xl sm:text-4xl font-extrabold text-gray-900 dark:text-gray-50 mb-10"
                  initial={{ opacity: 0, y: -20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.5 }}
                  transition={{ delay: 0.2, duration: 0.6 }}
                >
                  {val || "Recognized for Excellence"}
                </motion.h3>
              )}
            </EditableElement>
            <motion.div
              className="flex flex-wrap justify-center items-center gap-10 sm:gap-16"
              variants={containerVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
            >
              {awardsToRender.map((a, idx) => (
                <motion.div
                  key={a.id || idx}
                  variants={itemVariants}
                  whileHover={{ y: -6, scale: 1.08 }}
                  className="flex flex-col items-center w-28 sm:w-32 cursor-default transition-transform duration-300"
                >
                  <div className="relative w-20 h-20 filter grayscale hover:grayscale-0 transition-all duration-500 ease-in-out">
                    <Image decoding="async"
                      src={a.iconUrl || `https://placehold.co/100x100/E0F2F7/0288D1?text=${a.name.slice(0,2)}`}
                      alt={`${a.name} award logo`}
                      layout="fill"
                      objectFit="contain"
                    />
                  </div>
                  <EditableElement
                    targetId={`realestate.home.why_choose_us.awards.${a.id || idx}.name`}
                    componentKey="WhyChooseUs"
                    elementKey="name"
                    label={`${a.name} Award Name`}
                    defaultValue={a.name}
                    type="text"
                  >
                    {(val) => (
                      <p className="mt-4 text-sm font-semibold text-gray-700 dark:text-gray-300 text-center leading-snug">
                        {val || a.name}
                      </p>
                    )}
                  </EditableElement>
                </motion.div>
              ))}
            </motion.div>
          </div>
        )}
      </div>
    </section>
  );
}


// --- New Component: Animated Metric Counter ---
// This is critical for the "engaging" requirement
function MetricCounterCard({ metric, index }: { metric: Metric, index: number }) {
  const Icon = getIconComponent(metric.icon || 'ChartBarSquareIcon');
  const [inView, setInView] = useState(false);
  const metricId = metric.id || String(index);

  useEffect(() => {
    setInView(true);
  }, []); 

  return (
    <motion.div
      variants={itemVariants}
      custom={index}
      whileHover={{ scale: 1.03, boxShadow: "0 10px 20px rgba(0,0,0,0.1)" }}
      className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-xl transform transition-all duration-300
                 flex flex-col items-center justify-center min-h-[160px] border-t-4 border-emerald-500 dark:border-emerald-400"
    >
      <div className="mx-auto mb-4 w-12 h-12 text-emerald-600 dark:text-emerald-400">
        <Icon className="w-full h-full" />
      </div>
      
      <EditableElement
        targetId={`realestate.home.why_choose_us.metrics.${metricId}.value`}
        componentKey="WhyChooseUs"
        elementKey="value"
        label={`${metric.label} Value`}
        defaultValue={`${metric.value.toLocaleString()}+`}
        type="text"
      >
        {(val) => (
          <p className="text-4xl font-extrabold text-gray-900 dark:text-gray-50 mb-2">
            {val || (inView ? `${metric.value.toLocaleString()}+` : '0+')}
          </p>
        )}
      </EditableElement>
      <EditableElement
        targetId={`realestate.home.why_choose_us.metrics.${metricId}.label`}
        componentKey="WhyChooseUs"
        elementKey="label"
        label={`${metric.label} Label`}
        defaultValue={metric.label}
        type="text"
      >
        {(val) => (
          <p className="mt-2 text-lg font-medium text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
            {val || metric.label}
          </p>
        )}
      </EditableElement>
    </motion.div>
  );
}
