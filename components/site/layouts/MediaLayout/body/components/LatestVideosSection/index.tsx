'use client';
import { EditableElement } from "@/components/site/EditableElement";
import { useEditableContent } from "@/contexts/EditableContentContext";

import React from 'react';
import { motion } from 'framer-motion';
import { PlayCircleIcon, FilmIcon, ClockIcon, EyeIcon, ArrowRightIcon } from '@heroicons/react/24/solid';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { resolveProductMedia } from '@/lib/product-media-resolver';

interface VideoItem {
  id: string;
  title: string;
  imageUrl: string;
  ctaLink?: string;
  duration?: string;
  views?: string;
  category?: string;
}

interface LatestVideosSectionProps {
  videos?: VideoItem[];
  title?: string;
}

export default function LatestVideosSection({ videos, title }: LatestVideosSectionProps) {
  const router = useRouter();
  const { buildUrl } = useEditableContent();

  const displayVideos = Array.isArray(videos) ? videos.filter((v) => Boolean(v && v.title)) : [];

  const headingVariants = {
    hidden: { opacity: 0, y: -30 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.8, ease: "easeOut" } },
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 50, scale: 0.95 },
    visible: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 150, damping: 15 } },
    hover: {
      scale: 1.03,
      boxShadow: "0 10px 20px rgba(0,0,0,0.2)",
      transition: { duration: 0.3 },
    },
  };

  return (
    <section id="videos" className="relative py-24 bg-gray-50 dark:bg-gray-950 overflow-hidden">
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none"></div>

      <div className="max-w-7xl mx-auto px-6 lg:px-8 relative z-10">
        <motion.div
          className="flex flex-col md:flex-row md:items-end justify-between mb-16 gap-8"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.5 }}
          variants={headingVariants}
        >
          <div className="max-w-3xl">
            <span className="inline-block py-1 px-3 rounded-full bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-xs font-bold tracking-widest uppercase mb-3">
              <EditableElement targetId="home.latestvideos.badgeText" label="Videos Badge" defaultValue="Video Content Hub" inline>
                Video Content Hub
              </EditableElement>
            </span>
            <h2 className="text-4xl sm:text-5xl font-bold text-gray-900 dark:text-white tracking-tight leading-tight">
              <EditableElement targetId="home.latestvideos.title" label="Videos Title" defaultValue={title || "Recent Videos, Releases & Reels"} inline>
                {title || "Recent Videos, Releases & Reels"}
              </EditableElement>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => router.push(buildUrl("/feed"))}
              className="flex-shrink-0 inline-flex items-center gap-2 font-semibold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors group py-2 px-4 rounded-full shadow-sm"
            >
              <PlayCircleIcon className="w-4 h-4" />
              <span>Short-Form Reels</span>
            </button>
            <button
              onClick={() => router.push(buildUrl("/media/products"))}
              className="flex-shrink-0 inline-flex items-center gap-2 font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors group py-2 px-4 rounded-full border border-indigo-200 dark:border-indigo-900"
            >
              <EditableElement targetId="home.latestvideos.viewAllText" label="View All Media Button" defaultValue="View All Media" inline>
                View All Media
              </EditableElement>
              <ArrowRightIcon className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        </motion.div>

        {displayVideos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-800 bg-white/80 dark:bg-gray-900/60 p-12 text-center">
            <FilmIcon className="h-12 w-12 mx-auto text-indigo-500 mb-4" />
            <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
              No Videos Published Yet
            </h3>
            <p className="text-gray-600 dark:text-gray-400 max-w-md mx-auto mb-6">
              New studio releases, video features, and short-form reels will appear here as soon as they are published.
            </p>
            <button
              onClick={() => router.push(buildUrl("/feed"))}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium transition-colors"
            >
              Explore Short-Form Feed
              <ArrowRightIcon className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
            {displayVideos.map((vid, index) => {
              const media = resolveProductMedia(vid);
              const displayImage = media.thumbnailUrl || media.originalUrl || vid.imageUrl;
              const targetHref = vid.ctaLink
                ? buildUrl(vid.ctaLink)
                : buildUrl(`/media/products/${vid.id}`);
              return (
                <motion.div
                  key={vid.id}
                  className="relative rounded-xl overflow-hidden shadow-lg cursor-pointer group bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 hover:border-indigo-500 transition-all duration-300"
                  variants={cardVariants}
                  initial="hidden"
                  whileInView="visible"
                  whileHover="hover"
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ delay: index * 0.1 }}
                  onClick={() => router.push(targetHref)}
                  aria-label={`Watch video: ${vid.title}`}
                >
                  <div className="relative w-full pb-[56.25%] overflow-hidden">
                    <Image
                      decoding="async"
                      src={displayImage}
                      placeholder={media.blurDataUrl ? "blur" : "empty"}
                      blurDataURL={media.blurDataUrl || undefined}
                      alt={vid.title || "Latest Video"}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      className="object-cover object-center brightness-[.85] group-hover:brightness-[.65] group-hover:scale-105 transition-all duration-500 ease-in-out"
                      priority={index < 4}
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/10 group-hover:bg-black/30 transition-colors duration-300">
                      <motion.div
                        className="bg-white/90 p-3 rounded-full text-indigo-600 shadow-xl group-hover:bg-indigo-600 group-hover:text-white transition-all duration-300 ring-4 ring-indigo-500/30"
                        initial={{ scale: 0.9 }}
                        variants={{
                          hover: { scale: 1.1, transition: { type: "spring", stiffness: 400, damping: 20 } },
                        }}
                      >
                        <PlayCircleIcon className="h-10 w-10" />
                      </motion.div>
                    </div>

                    <div className="absolute top-3 right-3 flex flex-col items-end space-y-1">
                      {vid.category && (
                        <span className="inline-flex items-center text-xs font-bold uppercase tracking-wider bg-indigo-600 text-white px-3 py-1 rounded-full shadow-md">
                          <FilmIcon className="h-3 w-3 mr-1" /> {vid.category}
                        </span>
                      )}
                      {vid.duration && (
                        <span className="inline-flex items-center text-xs font-medium bg-black/60 text-white px-2 py-1 rounded-full backdrop-blur-sm">
                          <ClockIcon className="h-3 w-3 mr-1" /> {vid.duration}
                        </span>
                      )}
                    </div>

                    {vid.views && (
                      <div className="absolute bottom-3 left-3 flex items-center text-xs font-medium bg-black/60 text-white px-2 py-1 rounded-full backdrop-blur-sm">
                        <EyeIcon className="h-3 w-3 mr-1" /> {vid.views} Views
                      </div>
                    )}
                  </div>

                  <div className="p-4 md:p-5">
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white leading-snug group-hover:text-indigo-600 transition-colors">
                      {vid.title}
                    </h3>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        <div className="mt-16 text-center">
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.4 }}
            onClick={() => router.push(buildUrl("/feed"))}
            className="inline-flex items-center justify-center px-8 py-3 border border-transparent text-base font-medium rounded-full text-white bg-indigo-600 hover:bg-indigo-700 shadow-lg shadow-indigo-200 dark:shadow-none transition-all duration-300 cursor-pointer"
          >
            Explore Short-Form Reels & Media
            <ArrowRightIcon className="w-5 h-5 ml-2" />
          </motion.button>
        </div>
      </div>
    </section>
  );
}
