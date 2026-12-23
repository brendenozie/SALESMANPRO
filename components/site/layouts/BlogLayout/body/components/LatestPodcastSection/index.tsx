"use client";

import React from "react";
import { motion } from "framer-motion";
import { EditableElement, useEditableContent } from "@/contexts/EditableContentContext";
import { PlayIcon, MicrophoneIcon } from '@heroicons/react/24/solid';
import { SparklesIcon } from '@heroicons/react/24/outline';
import { resolvePodcastMedia } from "@/lib/media/content-media-resolver";
import { useBlogHref } from "@/components/blog/useBlogHref";
import { sectionText } from "../sectionText";

// ---------------------------------------------------------
// 2. SUB-COMPONENTS (Visualizers)
// ---------------------------------------------------------
interface AudioWaveProps {
  isPlaying: boolean;
}

const AudioWave = ({ isPlaying }: AudioWaveProps) => {
  return (
    <div className="flex items-end gap-[2px] h-3 w-4">
      {[1, 2, 3, 4].map((bar) => (
        <motion.div
          key={bar}
          className="w-[2px] bg-slate-400 group-hover:bg-white transition-colors"
          animate={isPlaying ? {
            height: ["20%", "100%", "40%", "80%", "20%"],
          } : { height: "20%" }}
          transition={{
            duration: 0.6,
            repeat: Infinity,
            repeatType: "reverse",
            delay: bar * 0.08,
          }}
        />
      ))}
    </div>
  );
};

interface LatestPodcastSectionProps {
  Podcast?: any[];
  title?: string;
}

const LatestPodcastSection = ({ Podcast: podcasts, title }: LatestPodcastSectionProps) => {
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  const podcastItems = React.useMemo(() => (podcasts || []).slice(0, 3), [podcasts]);
  const href = useBlogHref();
  const { isEditorMode } = useEditableContent();
  const heading = sectionText(title === "Latest Podcasts & Media" ? "" : title, "Latest episodes");

  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    e.currentTarget.onerror = null;
    e.currentTarget.src = 'https://placehold.co/400x400/1e293b/ffffff?text=Audio';
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.05 } },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: "easeOut" } },
  };

  // The builder keeps the heading visible so it can still be edited.
  if (podcastItems.length === 0 && !isEditorMode) return null;

  return (
    <section className="w-full bg-white dark:bg-slate-950 py-24 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-900 font-sans relative">
      <div className="max-w-7xl mx-auto">

        {/* ===== SECTION HEADER BLOCK ===== */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 pb-6 border-b border-slate-200 dark:border-slate-900">
          <div className="max-w-xl">
            <div className="flex items-center gap-2 mb-2">
              <MicrophoneIcon className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <EditableElement
                targetId="home.podcasts.badge"
                componentKey="LatestPodcastSection"
                elementKey="badge"
                label="Podcast Badge"
                defaultValue="Podcast"
                inline
              >
                <span className="text-[10px] font-mono tracking-widest text-slate-500 dark:text-slate-400 uppercase">
                  Podcast
                </span>
              </EditableElement>
            </div>
            <EditableElement
              targetId="home.podcasts.title"
              componentKey="LatestPodcastSection"
              elementKey="title"
              label="Podcast Section Title"
              defaultValue={heading}
            >
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {heading}
              </h2>
            </EditableElement>
          </div>
          <div className="mt-4 md:mt-0">
            <EditableElement
              targetId="home.podcasts.ctaText"
              componentKey="LatestPodcastSection"
              elementKey="ctaText"
              label="Podcast Section CTA"
              defaultValue="All episodes"
              inline
            >
              <a
                href={href("/blog/podcasts")}
                className="inline-flex items-center text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                All episodes
                <svg className="w-3.5 h-3.5 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </a>
            </EditableElement>
          </div>
        </div>

        {/* ===== HIGH-DENSITY ROW INDEX MATRIX ===== */}
        <motion.div
          className="flex flex-col border border-slate-200 dark:border-slate-900 bg-slate-50 dark:bg-slate-900 gap-px rounded-lg overflow-hidden"
          variants={containerVariants}
          initial={false}
          animate="visible"
        >
          {podcastItems.map((pc, idx) => {
            const media = resolvePodcastMedia(pc);
            const isPremium = Boolean(pc.isPremium && (pc.price || 0) > 0);

            return (
              <motion.div
                key={pc.id || idx}
                variants={itemVariants}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="bg-white dark:bg-slate-950 transition-colors duration-150 group cursor-pointer relative border-l-2 border-transparent hover:border-orange-500 -ml-[2px]"
              >
                <a href={href(`/blog/podcasts/${pc.slug || pc.id}`)} className="flex flex-col md:flex-row items-start md:items-center justify-between p-6 gap-6">

                  {/* Left Content Column Frame */}
                  <div className="flex flex-1 items-start gap-4 min-w-0">

                    {/* Index Sequence Counter */}
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 pt-1 select-none">
                      {(idx + 1).toString().padStart(2, '0')}
                    </span>

                    {/* Fixed Size Square Aspect Thumb Cover */}
                    <div className="w-14 h-14 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden shrink-0 relative">
                      <img
                        src={media.coverUrl}
                        alt={pc.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 opacity-85 group-hover:opacity-100"
                        onError={handleImageError}
                      />
                      {isPremium && (
                        <div className="absolute top-1 right-1 bg-amber-500/90 text-slate-950 p-0.5 rounded shadow">
                          <SparklesIcon className="w-3 h-3" />
                        </div>
                      )}
                    </div>

                    {/* Metadata Header Identity Stack */}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 tracking-wide line-clamp-1 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                            {pc.title}
                          </h3>
                        {isPremium && (
                          <span className="text-[9px] font-mono text-amber-700 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 uppercase font-bold shrink-0">
                            {pc.currency || "KES"} {pc.price}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-1 max-w-2xl">
                          {pc.description}
                        </p>
                    </div>
                  </div>

                  {/* Right Analytics and Play Column Frame */}
                  <div className="flex items-center justify-between md:justify-end w-full md:w-auto shrink-0 gap-8 pl-6 md:pl-0 border-t md:border-t-0 border-slate-200 dark:border-slate-900 pt-4 md:pt-0">

                    {/* Running Playback Duration Monospace Meter */}
                    <div className="flex items-center gap-3">
                      <AudioWave isPlaying={hoveredIdx === idx} />
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tracking-wider">
                        {media.durationFormatted}
                      </span>
                    </div>

                    {/* Compact Interactive Play Square Trigger */}
                    <div className="w-8 h-8 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                      <PlayIcon className="w-3.5 h-3.5" />
                    </div>

                  </div>

                </a>
              </motion.div>
            );
          })}
        </motion.div>

      </div>
    </section>
  );
};

export default LatestPodcastSection;