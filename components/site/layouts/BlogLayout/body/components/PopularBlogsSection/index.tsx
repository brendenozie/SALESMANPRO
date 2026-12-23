"use client";
import { EditableElement, useEditableContent } from "@/contexts/EditableContentContext";

import React from "react";
import { motion } from "framer-motion";
import { IBlog } from "@/types/typings";
import { useBlogHref } from "@/components/blog/useBlogHref";
import { sectionText } from "../sectionText";

interface PopularBlogsSectionProps {
  blogs: IBlog[];
  themeSettings: Record<string, any> | null;
  title?: string;
  description?: string;
}

const PopularBlogsSection = ({ blogs, title, description }: PopularBlogsSectionProps) => {
  const href = useBlogHref();
  const { isEditorMode } = useEditableContent();
  const heading = sectionText(title === "Popular Articles" ? "" : title, "Most read");
  const intro = sectionText(description, "The articles our readers open most.");

  // Ranked by recorded views, then likes. Hidden until readers have opened something.
  const newsItems = React.useMemo(
    () =>
      [...((blogs || []) as any[])]
        .filter((post) => (post.views || 0) > 0)
        .sort((a, b) => b.views - a.views || (b.likes || 0) - (a.likes || 0))
        .slice(0, 4)
        .map((post) => ({
          id: post.id,
          title: post.title,
          slug: post.slug,
          img: post.coverImage || "",
          authorName: post.authorName || post.author?.name || "Editorial team",
          category: post.categories?.[0] || "",
        })),
    [blogs]
  );

  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    e.currentTarget.onerror = null;
    e.currentTarget.src = "https://placehold.co/600x400/1e293b/ffffff?text=Image+Unavailable";
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.05 },
    },
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: "easeOut" } },
  };

  // The builder keeps the heading visible so it can still be edited.
  if (newsItems.length === 0 && !isEditorMode) return null;

  return (
    <section className="w-full bg-white dark:bg-slate-950 py-24 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-900 font-sans relative">
      <div className="max-w-7xl mx-auto">
        
        {/* ===== SECTION HEADER BLOCK ===== */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 pb-6 border-b border-slate-200 dark:border-slate-900">
          <div className="max-w-xl">
            <EditableElement
              targetId="home.popular-blogs.title"
              componentKey="PopularBlogsSection"
              elementKey="title"
              label="Section Title"
              defaultValue={heading}
            >
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">
                {heading}
              </h2>
            </EditableElement>
            <EditableElement
              targetId="home.popular-blogs.description"
              componentKey="PopularBlogsSection"
              elementKey="description"
              label="Section Description"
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
              targetId="home.popular-blogs.ctaText"
              componentKey="PopularBlogsSection"
              elementKey="ctaText"
              label="CTA Button Text"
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

        {/* ===== INDUSTRIAL CARD GRID MATRIX ===== */}
        <motion.div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-900 rounded-lg overflow-hidden"
          variants={containerVariants}
          initial={false}
          animate="visible"
        >
          {newsItems.map((blog, idx) => {
            return (
              <motion.article
                key={blog.id || idx}
                variants={cardVariants}
                className="bg-white dark:bg-slate-950 flex flex-col h-full relative transition-colors duration-200 group cursor-pointer border-b-2 border-transparent hover:border-orange-500 -mb-[2px]"
              >
                <a href={href(`/blog/listings/${blog.slug || blog.id}`)} className="flex flex-col h-full p-6">
                  
                  {/* Aspect Box Image Frame */}
                  <div className="relative w-full aspect-[4/3] overflow-hidden rounded border border-slate-200 dark:border-slate-800 mb-5">
                    {blog.img && <img
                      src={blog.img}
                      alt={blog.title}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-102"
                      onError={handleImageError}
                    />}
                  </div>

                  {/* Document Body Wrapper */}
                  <div className="flex flex-col flex-grow justify-between">
                    <div>
                      {/* Monospace Metadata Row */}
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-[10px] font-mono tracking-wider text-slate-500 dark:text-slate-400 uppercase">
                            {blog.category}
                          </span>
                      </div>

                      {/* Content Structural Header */}
                      <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 tracking-wide leading-snug line-clamp-2 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                          {blog.title}
                        </h3>
                    </div>

                    {/* Footer Identity Block */}
                    <div className="flex items-center justify-between pt-4 mt-6 border-t border-slate-200 dark:border-slate-900">
                      <div className="flex items-center gap-2">
                        <div className="w-5 h-5 rounded-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-[9px] text-slate-600 dark:text-slate-400 font-mono">
                          {blog.authorName.charAt(0).toUpperCase()}
                        </div>
                        <span className="text-xs text-slate-600 dark:text-slate-400 font-medium truncate max-w-[110px]">
                          {blog.authorName}
                        </span>
                      </div>

                      {/* Directional Navigation Indicator */}
                      <div className="w-6 h-6 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
                        <svg 
                          className="w-3 h-3 transform transition-transform duration-200 group-hover:translate-x-0.5" 
                          fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}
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

export default PopularBlogsSection;