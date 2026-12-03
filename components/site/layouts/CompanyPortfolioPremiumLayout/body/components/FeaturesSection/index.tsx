'use client';

import React from 'react';
import { motion, Variants } from 'framer-motion';
import { useEditableContent, EditableElement } from '@/contexts/EditableContentContext';

export interface FeatureItem {
  id?: string | number;
  value?: string;
  title: string;
  description: string;
  icon?: any;
}

interface FeaturesSectionProps {
  features?: FeatureItem[];
  themeSettings?: any;
}

const DEFAULT_FEATURES: FeatureItem[] = [
  {
    id: 1,
    value: '20+',
    title: 'YEARS FOUNDER BANKING & FINANCE',
    description: 'YEARS FOUNDER BANKING & FINANCE',
  },
  {
    id: 2,
    value: 'Kenya & Rest of\nAfrica',
    title: 'INVESTMENT GEOGRAPHY',
    description: 'INVESTMENT GEOGRAPHY',
  },
  {
    id: 3,
    value: '4',
    title: 'CORE INVESTMENT SERVICE LINES',
    description: 'CORE INVESTMENT SERVICE LINES',
  },
  {
    id: 4,
    value: '0%',
    title: 'INTEREST CHARGED — WE INVEST, NOT LEND',
    description: 'INTEREST CHARGED — WE INVEST, NOT LEND',
  },
];

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] },
  },
};

function ZigzagBorder({ color, flip = false }: { color: string; flip?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`w-full h-[7px] overflow-hidden opacity-75 select-none ${
        flip ? 'rotate-180' : ''
      }`}
    >
      <svg
        className="w-full h-full block"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id={`zigzag-${flip ? 'bottom' : 'top'}`}
            width="14"
            height="7"
            patternUnits="userSpaceOnUse"
          >
            <polyline
              points="0,7 7,1 14,7"
              fill="none"
              stroke={color}
              strokeWidth="1.25"
            />
          </pattern>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill={`url(#zigzag-${flip ? 'bottom' : 'top'})`}
        />
      </svg>
    </div>
  );
}

export default function FeaturesSection({ features, themeSettings }: FeaturesSectionProps) {
  const { isEditorMode, isPreviewMode } = useEditableContent();
  const goldAccent = themeSettings?.primaryColor || '#EAB308';
  const displayFeatures = features && features.length > 0 ? features : DEFAULT_FEATURES;

  return (
    <section
      id="highlights"
      className="relative w-full bg-[#070503] text-white select-none overflow-hidden"
    >
      {/* TOP DECORATIVE FILIGREE BORDER */}
      <ZigzagBorder color={goldAccent} />

      {/* MAIN METRICS / HIGHLIGHTS STRIP */}
      <div className="w-full border-b border-amber-500/15">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: '-60px' }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-amber-500/15"
          >
            {displayFeatures.map((feature, idx) => {
              const metricDisplay = feature.value || feature.title;
              const captionDisplay = feature.value
                ? feature.title
                : feature.description || feature.title;

              return (
                <motion.div
                  key={feature.id ?? idx}
                  variants={itemVariants}
                  className="group relative flex flex-col items-center justify-center text-center py-9 sm:py-11 lg:py-12 px-5 sm:px-6 lg:px-8 transition-colors duration-300 hover:bg-amber-500/[0.025]"
                >
                  {/* Subtle Gold Top Accent Bar on Hover */}
                  <span
                    className="w-0 group-hover:w-10 h-[1.5px] transition-all duration-300 mb-3 rounded-full"
                    style={{ backgroundColor: goldAccent }}
                  />

                  {/* Primary Metric / Value in Gold Serif */}
                  <EditableElement
                    targetId={`home.features.items.${idx}.value`}
                    componentKey="FeaturesSection"
                    elementKey="value"
                    label={`Highlight #${idx + 1} Value / Stat`}
                    defaultValue={metricDisplay}
                    inline
                  >
                    {(val) => (
                      <div
                        style={{ color: goldAccent }}
                        className="font-serif text-2xl sm:text-3xl lg:text-[32px] font-medium leading-[1.15] tracking-tight whitespace-pre-line transition-transform duration-300 group-hover:scale-[1.03]"
                      >
                        {val}
                      </div>
                    )}
                  </EditableElement>

                  {/* Uppercase Monospace Subtitle / Caption */}
                  <EditableElement
                    targetId={`home.features.items.${idx}.title`}
                    componentKey="FeaturesSection"
                    elementKey="title"
                    label={`Highlight #${idx + 1} Caption`}
                    type="textarea"
                    defaultValue={captionDisplay}
                    inline
                  >
                    {(val) => (
                      <p className="mt-2.5 font-mono text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.18em] leading-[1.6] text-zinc-400 group-hover:text-zinc-300 transition-colors max-w-[230px]">
                        {val}
                      </p>
                    )}
                  </EditableElement>

                  {/* Optional Detailed Note in Editor Mode */}
                  {isEditorMode && !isPreviewMode && feature.description && feature.value && (
                    <EditableElement
                      targetId={`home.features.items.${idx}.description`}
                      componentKey="FeaturesSection"
                      elementKey="description"
                      label={`Highlight #${idx + 1} Notes`}
                      type="textarea"
                      defaultValue={feature.description}
                      inline
                    >
                      {(desc) => (
                        <span className="mt-2 text-[10px] text-zinc-500 font-mono">
                          {desc}
                        </span>
                      )}
                    </EditableElement>
                  )}
                </motion.div>
              );
            })}
          </motion.div>
        </div>
      </div>

      {/* BOTTOM DECORATIVE FILIGREE BORDER */}
      <ZigzagBorder color={goldAccent} flip />
    </section>
  );
}