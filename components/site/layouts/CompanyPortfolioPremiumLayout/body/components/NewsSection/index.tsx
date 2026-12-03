"use client";

import React from 'react';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { EditableElement } from '@/components/site/EditableElement';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRightIcon, EyeIcon, CalendarDaysIcon } from '@heroicons/react/24/outline';
import { useInView } from 'react-intersection-observer';
import { IBlog } from '@/types/typings';

const formatIntelDate = (isoString: string | null | undefined) => {
  if (!isoString) return 'Nov 2026';
  try {
    const date = new Date(isoString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'Briefing Active';
  }
};

const fallbackIntelBriefs: IBlog[] = [
  {
    id: 'ob-intel-1',
    title: 'Structuring Non-Debt Growth Capital for East African Mid-Market Enterprises',
    excerpt:
      'How profit-share and outcome-aligned capital partnerships eliminate rigid debt-service pressure while accelerating regional commercial expansion.',
    coverImage:
      'https://images.unsplash.com/photo-1578575437130-527eed3abbec?q=80&w=2670&auto=format&fit=crop',
    companyId: '',
    slug: 'structuring-non-debt-growth-capital',
    content: '',
    isFeature: true,
    categories: [],
    tags: [],
    authorName: 'Investment Committee',
    status: 'PUBLISHED',
    publishedAt: '2026-11-18T08:00:00.000Z',
    views: 1420,
    likes: 89,
    description: null,
    contentUrl: null,
    thumbnailUrl: null,
    contentType: 'ARTICLE',
    category: 'Investment Strategy',
    duration: null,
    location: null,
    published: true,
    type: null,
    publishDate: '2026-11-18',
    authorId: null,
    photoAlbumId: null,
    videoAlbumId: null,
    createdAt: null,
    updatedAt: null,
  },
  {
    id: 'ob-intel-2',
    title: 'Agribusiness & Export-Season Trade Finance: Bridging Farmgate to Offtaker',
    excerpt:
      'A closer look at transaction-level capital deployment across East and Southern African agricultural corridors and verified commodity export cycles.',
    coverImage:
      'https://images.unsplash.com/photo-1513828583688-c52646db42da?q=80&w=2670&auto=format&fit=crop',
    companyId: '',
    slug: 'agribusiness-export-trade-finance',
    content: '',
    isFeature: false,
    categories: [],
    tags: [],
    authorName: 'Trade Desk',
    status: 'PUBLISHED',
    publishedAt: '2026-10-29T10:15:00.000Z',
    views: 980,
    likes: 54,
    description: null,
    contentUrl: null,
    thumbnailUrl: null,
    contentType: 'ARTICLE',
    category: 'Trade Finance',
    duration: null,
    location: null,
    published: true,
    type: null,
    publishDate: '2026-10-29',
    authorId: null,
    photoAlbumId: null,
    videoAlbumId: null,
    createdAt: null,
    updatedAt: null,
  },
  {
    id: 'ob-intel-3',
    title: 'Deploying Letters of Credit & Performance Guarantees in Cross-Border Deals',
    excerpt:
      'Unlocking institutional contracts without tying up balance-sheet liquidity through tailored financial instrument sourcing and structured facilities.',
    coverImage:
      'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?q=80&w=2670&auto=format&fit=crop',
    companyId: '',
    slug: 'letters-of-credit-structured-facilities',
    content: '',
    isFeature: false,
    categories: [],
    tags: [],
    authorName: 'Structured Capital Desk',
    status: 'PUBLISHED',
    publishedAt: '2026-10-12T14:30:00.000Z',
    views: 2110,
    likes: 132,
    description: null,
    contentUrl: null,
    thumbnailUrl: null,
    contentType: 'ARTICLE',
    category: 'Structured Capital',
    duration: null,
    location: null,
    published: true,
    type: null,
    publishDate: '2026-10-12',
    authorId: null,
    photoAlbumId: null,
    videoAlbumId: null,
    createdAt: null,
    updatedAt: null,
  },
];

const containerVariants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.09 } },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { duration: 0.65, ease: [0.16, 1, 0.3, 1] } },
};

function BottomZigzagBorder({ color }: { color: string }) {
  return (
    <div aria-hidden="true" className="w-full h-[7px] overflow-hidden opacity-75 select-none">
      <svg className="w-full h-full block" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="news-zigzag-bottom" width="14" height="7" patternUnits="userSpaceOnUse">
            <polyline points="0,7 7,1 14,7" fill="none" stroke={color} strokeWidth="1.25" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#news-zigzag-bottom)" />
      </svg>
    </div>
  );
}

export default function NewsSection({ pagedata }: { pagedata?: any }) {
  const { buildUrl } = useEditableContent();
  const [ref, inView] = useInView({ triggerOnce: true, threshold: 0.1 });

  const goldAccent = pagedata?.themeSettings?.primaryColor || '#EAB308';
  const organizationSlug = pagedata?.slug || 'orchid-bridge';

  const intelToRender =
    pagedata?.blogs && Array.isArray(pagedata.blogs) && pagedata.blogs.length > 0
      ? pagedata.blogs
      : fallbackIntelBriefs;

  const visibleBriefs = intelToRender.slice(0, 3);

  const getBlogListHref = () => {
    if (typeof buildUrl === 'function') {
      return buildUrl('/companyprofile/blog');
    }
    return `/companyprofile/blog?store=${organizationSlug}`;
  };

  const getArticleHref = (slug: string) => {
    if (typeof buildUrl === 'function') {
      return buildUrl(`/companyprofile/blog/${slug}`);
    }
    return `/companyprofile/blog/${slug}?store=${organizationSlug}`;
  };

  return (
    <section
      id="news"
      className="relative w-full bg-[#060504] text-white font-sans overflow-hidden"
    >
      {/* Subtle Ambient Gold Radial Glow */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div
          className="absolute bottom-0 right-1/4 w-[650px] h-[400px] rounded-full opacity-[0.06] blur-[140px]"
          style={{
            background: `radial-gradient(circle, ${goldAccent} 0%, transparent 70%)`,
          }}
        />
      </div>

      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-24 lg:py-28 relative z-10">
        {/* EDITORIAL SECTION HEADER */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 mb-14 sm:mb-16">
          <div className="max-w-2xl space-y-4">
            {/* Gold Rule + Monospace Eyebrow */}
            <div className="flex items-center gap-3">
              <span
                className="w-5 h-[1.5px] shrink-0"
                style={{ backgroundColor: goldAccent }}
              />
              <EditableElement
                targetId="company-portfolio.home.news.badge"
                componentKey="NewsSection"
                elementKey="badge"
                label="News Eyebrow"
                type="text"
                defaultValue="INSIGHTS & BRIEFINGS"
                inline
              >
                {(val) => (
                  <span
                    className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.24em]"
                    style={{ color: goldAccent }}
                  >
                    {val}
                  </span>
                )}
              </EditableElement>
            </div>

            {/* Editorial Serif Headline */}
            <h2 className="font-serif font-normal text-[#F5F5F0] text-[clamp(2rem,4vw+0.65rem,3.35rem)] leading-[1.1] tracking-[-0.02em]">
              <EditableElement
                targetId="company-portfolio.home.news.title"
                componentKey="NewsSection"
                elementKey="title"
                label="News Serif Title"
                type="text"
                defaultValue="Market Perspectives & Deal Notes"
                inline
              >
                {(val) => <>{val}</>}
              </EditableElement>
            </h2>

            {/* Subtitle Narrative */}
            <EditableElement
              targetId="company-portfolio.home.news.description"
              componentKey="NewsSection"
              elementKey="description"
              label="News Description"
              type="textarea"
              defaultValue="Field dispatches, capital structuring frameworks, and sector intelligence from our investment teams across East and Southern Africa."
              inline
            >
              {(val) => (
                <p className="text-zinc-400 text-sm sm:text-[15px] font-normal leading-[1.78] max-w-xl">
                  {val}
                </p>
              )}
            </EditableElement>
          </div>

          {/* Right Header Bordered CTA Button */}
          <div className="shrink-0">
            <Link
              href={getBlogListHref()}
              className="group inline-flex items-center gap-3 px-6 py-3.5 rounded-[4px] border border-amber-500/25 bg-[#0C0906] hover:bg-amber-500/10 hover:border-amber-400/60 text-white font-mono text-[11px] font-semibold uppercase tracking-[0.2em] transition-all duration-200"
            >
              <span>View All Insights</span>
              <ArrowRightIcon
                className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1"
                style={{ color: goldAccent }}
              />
            </Link>
          </div>
        </div>

        {/* UNIFIED ARCHITECTURAL 3-COLUMN ARTICLE GRID */}
        <motion.div
          ref={ref}
          variants={containerVariants}
          initial="hidden"
          animate={inView ? 'show' : 'hidden'}
          className="rounded-[6px] border border-amber-500/20 bg-[#090705] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.75)] grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-amber-500/15"
        >
          {visibleBriefs.map((brief: IBlog, idx: number) => (
            <motion.article
              key={brief.id || idx}
              variants={itemVariants}
              className="group relative flex flex-col justify-between transition-colors duration-300 hover:bg-amber-500/[0.02]"
            >
              <div>
                {/* Cover Image Window */}
                <Link
                  href={getArticleHref(brief.slug)}
                  className="block relative h-52 sm:h-56 w-full overflow-hidden bg-black border-b border-amber-500/15"
                >
                  <Image
                    decoding="async"
                    src={
                      brief.coverImage ||
                      'https://images.unsplash.com/photo-1513828583688-c52646db42da?q=80&w=1200'
                    }
                    alt={brief.title || 'Insight Briefing Cover'}
                    fill
                    sizes="(max-width: 1024px) 100vw, 33vw"
                    className="object-cover opacity-65 group-hover:opacity-80 group-hover:scale-[1.03] transition-all duration-700 ease-out"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#090705] via-transparent to-black/30" />

                  {/* Top Row Overlay: Category Pill & Index */}
                  <div className="absolute top-4 inset-x-4 flex items-center justify-between gap-2">
                    <span
                      className="px-3 py-1 rounded-full bg-[#090705]/90 backdrop-blur-md border border-amber-500/25 font-mono text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.18em]"
                      style={{ color: goldAccent }}
                    >
                      {brief.category || 'Market Briefing'}
                    </span>

                    <span className="font-mono text-[10px] tracking-widest text-zinc-400 bg-[#090705]/80 px-2 py-0.5 rounded border border-zinc-800/80">
                      0{idx + 1}
                    </span>
                  </div>
                </Link>

                {/* Editorial Body Content */}
                <div className="p-6 sm:p-8 space-y-4">
                  {/* Metadata Bar */}
                  <div className="flex items-center flex-wrap gap-3 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.14em] text-zinc-500">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDaysIcon
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: goldAccent }}
                      />
                      {formatIntelDate(brief.publishDate || brief.publishedAt)}
                    </span>
                    <span className="w-1 h-1 rounded-full bg-zinc-700" />
                    <span className="inline-flex items-center gap-1.5">
                      <EyeIcon className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                      {brief.views || 240} Reads
                    </span>
                  </div>

                  {/* Serif Article Title */}
                  <EditableElement
                    targetId={`company-portfolio.home.news.card${brief.id}.title`}
                    componentKey="NewsSection"
                    elementKey="cardTitle"
                    label="Article Title"
                    type="text"
                    defaultValue={brief.title}
                    inline
                  >
                    {(val) => (
                      <h3 className="font-serif text-xl sm:text-[22px] font-normal text-[#F5F5F0] leading-[1.28] tracking-[-0.01em] line-clamp-2 group-hover:text-amber-300 transition-colors duration-200">
                        <Link href={getArticleHref(brief.slug)}>{val}</Link>
                      </h3>
                    )}
                  </EditableElement>

                  {/* Excerpt */}
                  <EditableElement
                    targetId={`company-portfolio.home.news.card${brief.id}.excerpt`}
                    componentKey="NewsSection"
                    elementKey="cardExcerpt"
                    label="Article Excerpt"
                    type="textarea"
                    defaultValue={
                      brief.excerpt ||
                      'Detailed briefing and market commentary compiled by our investment team.'
                    }
                    inline
                  >
                    {(val) => (
                      <p className="text-zinc-400 text-xs sm:text-[13.5px] font-normal leading-[1.75] line-clamp-3">
                        {val}
                      </p>
                    )}
                  </EditableElement>
                </div>
              </div>

              {/* Card Footer Link */}
              <div className="px-6 sm:px-8 pb-6 sm:pb-8 pt-2">
                <div className="pt-4 border-t border-amber-500/15 flex items-center justify-between">
                  <Link
                    href={getArticleHref(brief.slug)}
                    className="group/link inline-flex items-center gap-2 font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-300 hover:text-white transition-colors"
                  >
                    <span>Read Briefing</span>
                    <ArrowRightIcon
                      className="w-3.5 h-3.5 transition-transform duration-200 group-hover/link:translate-x-1"
                      style={{ color: goldAccent }}
                    />
                  </Link>

                  {brief.authorName && (
                    <span className="font-mono text-[9px] uppercase tracking-widest text-zinc-600 truncate max-w-[140px]">
                      {brief.authorName}
                    </span>
                  )}
                </div>
              </div>
            </motion.article>
          ))}
        </motion.div>
      </div>

      {/* BOTTOM GOLD ZIGZAG FILIGREE BORDER */}
      <BottomZigzagBorder color={goldAccent} />
    </section>
  );
}