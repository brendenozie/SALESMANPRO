"use client";

import React from "react";
import { motion } from "framer-motion";
import { useBlogHref } from "@/components/blog/useBlogHref";
import { EditableElement, useEditableContent } from "@/contexts/EditableContentContext";
import { sectionText } from "../sectionText";

interface StaffWriterProps {
  Writer: any[];
  blogs?: any[];
  title?: string;
  description?: string;
}

const StaffWritersSection = ({ Writer: writers, blogs = [], title, description }: StaffWriterProps) => {
  const href = useBlogHref();
  const { isEditorMode } = useEditableContent();
  const heading = sectionText(title === "Editorial Team & Authors" ? "" : title, "Our writers");
  const intro = sectionText(description, "The people behind the articles.");

  const writersToDisplay = React.useMemo(
    () =>
      (writers || [])
        .map((writer) => ({
          name: writer.user?.name || writer.name || "",
          role: writer.bio || "Writer",
          img: writer.profilePicture || writer.user?.image || "",
          articles: blogs.filter((b) => writer.userId && (b.authorId || b.author?.id) === writer.userId).length,
        }))
        .filter((writer) => writer.name),
    [writers, blogs]
  );

  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    e.currentTarget.onerror = null;
    e.currentTarget.src = 'https://placehold.co/200x200/1e293b/ffffff?text=User';
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.05 },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.4, ease: "easeOut" }
    },
  };

  // The builder keeps the heading visible so it can still be edited.
  if (writersToDisplay.length === 0 && !isEditorMode) return null;

  return (
    <section className="w-full bg-white dark:bg-slate-950 py-24 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-900 font-sans relative">
      <div className="max-w-7xl mx-auto">
        
        {/* ===== SECTION HEADER BLOCK ===== */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 pb-6 border-b border-slate-200 dark:border-slate-900">
          <div className="max-w-xl">
            <EditableElement
              targetId="home.staff.title"
              componentKey="StaffWritersSection"
              elementKey="title"
              label="Staff Section Title"
              defaultValue={heading}
            >
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">
                {heading}
              </h2>
            </EditableElement>
            <EditableElement
              targetId="home.staff.description"
              componentKey="StaffWritersSection"
              elementKey="description"
              label="Staff Section Description"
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
              targetId="home.staff.ctaText"
              componentKey="StaffWritersSection"
              elementKey="ctaText"
              label="Staff Section CTA"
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

        {/* ===== WRITERS GRID LAYOUT MATRIX ===== */}
        <motion.div 
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-900 rounded-lg overflow-hidden"
          variants={containerVariants}
          initial={false}
          animate="visible"
        >
          {writersToDisplay.map((writer, idx) => {
            return (
              <motion.div
                key={idx}
                variants={itemVariants}
                className="bg-white dark:bg-slate-950 p-6 flex flex-col justify-between min-h-[260px] relative transition-colors duration-200 group cursor-pointer border-b-2 border-transparent hover:border-orange-500 -mb-[2px]"
                onClick={() => {
                  window.location.href = href(`/blog/listings?author=${encodeURIComponent(writer.name)}`);
                }}
              >
                {/* Upper Identity Card Deck */}
                <div className="w-full flex items-start justify-between">
                  {/* Square Aspect Portrait Frame */}
                  <div className="w-20 h-20 bg-slate-50 dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800 overflow-hidden relative">
                    {writer.img && <img
                      src={writer.img}
                      alt={writer.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-102"
                      onError={handleImageError}
                    />}
                  </div>

                  <p className="text-right text-xs text-slate-500 dark:text-slate-400">
                    <span className="block text-lg font-bold text-slate-800 dark:text-slate-200">{writer.articles}</span>
                    {writer.articles === 1 ? "article" : "articles"}
                  </p>
                </div>

                {/* Lower Identity Text Blocks */}
                <div className="mt-8 w-full flex items-end justify-between">
                  <div className="max-w-[70%]">
                    <h3 className="font-semibold text-slate-800 dark:text-slate-200 text-sm tracking-wide group-hover:text-slate-900 dark:group-hover:text-white transition-colors truncate">
                        {writer.name}
                      </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">
                        {writer.role}
                      </p>
                  </div>

                </div>

              </motion.div>
            );
          })}
        </motion.div>

      </div>
    </section>
  );
};

export default StaffWritersSection;