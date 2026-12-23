"use client";

import React from "react";
import { formatArticleDate } from "@/components/blog/formatDate";
import { motion } from "framer-motion";
import { IBlog } from "@/types/typings";
import { EditableElement, useEditableContent } from "@/components/site/EditableElement";
import { useBlogHref } from "@/components/blog/useBlogHref";
import { sectionText } from "../sectionText";

/** Shown only inside the website builder, before the first article is published. */
const SAMPLE_ARTICLES: any[] = [1, 2, 3].map((n) => ({
  id: `sample-${n}`,
  title: `Sample article ${n}. Your published articles appear here`,
  categories: ["Sample"],
  authorName: "You",
}));

interface LatestNewsSectionProps {
  title?: string;
  description?: string;
  blogs: IBlog[];
  themeSettings: Record<string, any> | null;
}

const LatestNewsSection = ({ blogs, title, description }: LatestNewsSectionProps) => {
  const href = useBlogHref();
  const { isEditorMode } = useEditableContent();
  const heading = sectionText(title === "Latest News & Releases" ? "" : title, "Latest articles");
  const intro = sectionText(description, "New writing, guides and updates from our team.");
  const newsItems: any[] = React.useMemo(() => {
    const byDate = [...(blogs || [])].sort(
      (a: any, b: any) =>
        new Date(b.publishedAt || b.createdAt).getTime() - new Date(a.publishedAt || a.createdAt).getTime()
    );
    return byDate.length > 0 ? byDate.slice(0, 3) : isEditorMode ? SAMPLE_ARTICLES : [];
  }, [blogs, isEditorMode]);

  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    e.currentTarget.onerror = null;
    e.currentTarget.src = "https://placehold.co/600x400/1e293b/ffffff?text=Image+Unavailable";
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1 },
    },
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 12 },
    show: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.4, ease: "easeOut" } 
    },
  };

  if (newsItems.length === 0) return null;

  return (
    <section className="w-full bg-white dark:bg-slate-950 py-24 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-900 font-sans relative">
      <div className="max-w-7xl mx-auto">
        
        {/* ===== SECTION HEADER BLOCK ===== */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 pb-6 border-b border-slate-200 dark:border-slate-900">
          <div className="max-w-xl">
            <EditableElement
              targetId="home.news.title"
              componentKey="LatestNewsSection"
              elementKey="title"
              label="News Section Title"
              defaultValue={heading}
            >
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">
                {heading}
              </h2>
            </EditableElement>
            <EditableElement
              targetId="home.news.description"
              componentKey="LatestNewsSection"
              elementKey="description"
              label="News Section Description"
              type="textarea"
              defaultValue={intro}
            >
              <p className="text-sm text-slate-600 dark:text-slate-400 font-normal">
                {intro}
              </p>
            </EditableElement>
          </div>
          <div className="mt-4 md:mt-0">
            <EditableElement
              targetId="home.news.ctaText"
              componentKey="LatestNewsSection"
              elementKey="ctaText"
              label="News Section CTA"
              defaultValue="All articles"
              inline
            >
              <a
                href={href("/blog/listings")}
                className="inline-flex items-center text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                All articles
                <svg className="w-3.5 h-3.5 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </a>
            </EditableElement>
          </div>
        </div>

        {/* ===== BALANCED GRID LAYOUT FRAME ===== */}
        <motion.div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-900 rounded-lg overflow-hidden"
          variants={containerVariants}
          initial={false}
          animate="show"
        >
          {newsItems.map((item, idx) => {
            return (
              <motion.article
                key={idx}
                variants={cardVariants}
                className="bg-white dark:bg-slate-950 flex flex-col h-full relative transition-colors duration-200 group cursor-pointer border-b-2 border-transparent hover:border-orange-500 -mb-[2px]"
              >
                <a href={href(item.slug ? `/blog/listings/${item.slug}` : "/blog/listings")} className="flex flex-col h-full p-6">
                  
                  {/* Clean Framed Media Container */}
                  <div className="relative h-52 w-full overflow-hidden bg-slate-50 dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800">
                    {item.coverImage && <img
                      src={item.coverImage}
                      alt={item.title}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-102"
                      onError={handleImageError}
                    />}
                    
                    {/* Minimal Absolute Content Indicators */}
                    {item.categories && item.categories.length > 0 && (
                      <div className="absolute top-3 left-3 z-10">
                        <span className="px-2 py-0.5 text-[10px] font-bold text-slate-900 dark:text-white uppercase tracking-wider bg-white/80 dark:bg-slate-950/80 backdrop-blur border border-slate-200 dark:border-slate-800 rounded-sm">
                            {item.categories[0]}
                          </span>
                      </div>
                    )}
                  </div>

                  {/* Body Metadata Block Elements */}
                  <div className="mt-5 flex flex-col flex-grow justify-between">
                    <div>
                      {/* Meta Date Row */}
                      <div className="flex items-center gap-1.5 text-[10px] font-mono tracking-wider text-slate-500 dark:text-slate-400 uppercase mb-2">
                        <span>{formatArticleDate(item.publishedAt || item.createdAt)}</span>
                      </div>

                      {/* Structural Header Title */}
                      <h3 className="text-base font-semibold text-slate-800 dark:text-slate-200 tracking-wide line-clamp-2 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                          {item.title}
                        </h3>
                    </div>

                    {/* Footer Signature Element */}
                    <div className="flex items-center justify-between pt-4 mt-6 border-t border-slate-200 dark:border-slate-900">
                      <div className="flex items-center gap-2">
                        {(item.author?.image || item.author?.profileImage) && (
                          <img
                            src={item.author.image || item.author.profileImage}
                            alt=""
                            className="w-5 h-5 rounded-full border border-slate-200 dark:border-slate-800"
                          />
                        )}
                        <span className="text-xs text-slate-600 dark:text-slate-400 font-medium truncate max-w-[120px]">
                          {item.authorName || item.author?.name || "Editorial team"}
                        </span>
                      </div>

                      <div className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                        <span>Read</span>
                        <svg 
                          className="w-3.5 h-3.5 transform transition-transform duration-200 group-hover:translate-x-0.5" 
                          fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                        </svg>
                      </div>
                    </div>
                  </div>

                </a>
              </motion.article>
            );
          })}
        </motion.div>

      </div>
    </section>
  );
};

export default LatestNewsSection;