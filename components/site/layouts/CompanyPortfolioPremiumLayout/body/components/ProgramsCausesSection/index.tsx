"use client";

import React from 'react';
import { EditableElement, useEditableContent } from '@/components/site/EditableElement';
import { motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import {
  ArrowRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusCircleIcon,
} from '@heroicons/react/24/outline';

export interface IProjectListing {
  id: string;
  name: string;
  description: string;
  mediaUrls?: string[];
  order?: number;
}

interface CorporateProjectsProps {
  pagedata?: {
    companyName?: string;
    sectionSubtitle?: string | null | undefined;
    sectionTitle?: string | null | undefined;
    projects?: IProjectListing[];
    slug?: string;
    themeSettings?: { primaryColor?: string };
  };
}

const mockMetalsProjects: IProjectListing[] = [
  {
    id: 'project-1',
    name: 'East African Sourcing Corridor',
    description:
      'Establishing primary aggregation hubs and verified supply lines routing responsibly sourced commodities from regional producers to strategic trade corridors.',
    mediaUrls: [
      'https://images.unsplash.com/photo-1610375461246-83df859d849d?auto=format&fit=crop&w=900&q=80',
    ],
    order: 1,
  },
  {
    id: 'project-2',
    name: 'Regional Trade & Offtake Structuring',
    description:
      'Transaction-backed capital deployment supporting commercial procurement, agricultural aggregation, and cross-border supply fulfillment.',
    mediaUrls: [
      'https://images.unsplash.com/photo-1535557142533-b5e1cc6e2a5d?auto=format&fit=crop&w=900&q=80',
    ],
    order: 2,
  },
  {
    id: 'project-3',
    name: 'Structured Credit & Instrument Facilities',
    description:
      'Sourcing and structuring guarantees, letters of credit, and credit-enhancement facilities to unlock high-value commercial mandates.',
    mediaUrls: [
      'https://images.unsplash.com/photo-1589758438368-0ad531db3366?auto=format&fit=crop&w=900&q=80',
    ],
    order: 3,
  },
  {
    id: 'project-4',
    name: 'Venture & Growth Equity Partnerships',
    description:
      'Patient partnership capital and strategic guidance for high-potential enterprises scaling across East and Southern Africa without debt strain.',
    mediaUrls: [
      'https://images.unsplash.com/photo-1563986768609-322da13575f3?auto=format&fit=crop&w=900&q=80',
    ],
    order: 4,
  },
];

function BottomZigzagBorder({ color }: { color: string }) {
  return (
    <div aria-hidden="true" className="w-full h-[7px] overflow-hidden opacity-75 select-none">
      <svg className="w-full h-full block" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="projects-zigzag-bottom" width="14" height="7" patternUnits="userSpaceOnUse">
            <polyline points="0,7 7,1 14,7" fill="none" stroke={color} strokeWidth="1.25" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#projects-zigzag-bottom)" />
      </svg>
    </div>
  );
}

interface ProjectCardProps {
  project: IProjectListing;
  total: number;
  organizationSlug: string;
  goldAccent: string;
  index: number;
}

const ProjectCard = ({
  project,
  total,
  organizationSlug,
  goldAccent,
  index,
}: ProjectCardProps) => {
  const router = useRouter();
  const { buildUrl } = useEditableContent();
  const projSlug = project.slug || project.id;
  const isRealProject = /^[0-9a-fA-F]{24}$/.test(project.id);
  const imageUrl =
    project.mediaUrls && Array.isArray(project.mediaUrls) && project.mediaUrls[0]
      ? project.mediaUrls[0]
      : typeof project.mediaUrls === 'string' && project.mediaUrls
      ? project.mediaUrls
      : 'https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&w=900&q=80';

  const handleNavigate = () => {
    if (isRealProject) {
      router.push(buildUrl(`/portfolio/projects/${project.id}`));
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.6, delay: index * 0.08, ease: [0.16, 1, 0.3, 1] }}
      onClick={handleNavigate}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleNavigate();
        }
      }}
      className="group relative flex-shrink-0 w-[86vw] sm:w-[340px] lg:w-[360px] snap-start rounded-[6px] border border-amber-500/20 bg-[#090705] overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.75)] hover:border-amber-400/55 transition-all duration-300 cursor-pointer flex flex-col justify-between"
    >
      {/* Top Hover Accent Bar */}
      <span
        className="absolute top-0 left-0 w-0 group-hover:w-full h-[1.5px] transition-all duration-500 z-20"
        style={{ backgroundColor: goldAccent }}
      />

      <div>
        {/* Banner Image Window */}
        <div className="relative h-48 w-full overflow-hidden bg-black border-b border-amber-500/15">
          <EditableElement
            targetId={`company-portfolio.home.programs.card${index}.imageUrl`}
            componentKey="ProgramsCausesSection"
            elementKey="imageUrl"
            label={`Project #${index + 1} Image`}
            type="image"
            defaultValue={imageUrl}
          >
            {(resolvedImg) => (
              <img
                src={resolvedImg || imageUrl}
                alt={project.name}
                className="object-cover w-full h-full opacity-70 group-hover:opacity-90 group-hover:scale-105 transition-all duration-700 ease-out"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src =
                    'https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&w=900&q=80';
                }}
              />
            )}
          </EditableElement>

          <div className="absolute inset-0 bg-gradient-to-t from-[#090705] via-transparent to-black/25 pointer-events-none" />

          {/* Index Badge */}
          <div className="absolute top-3.5 right-3.5 px-2.5 py-0.5 rounded-[3px] bg-[#090705]/90 border border-amber-500/20 font-mono text-[10px] tracking-[0.2em] text-zinc-400">
            <span style={{ color: goldAccent }}>0{index + 1}</span>
            <span className="mx-1 text-zinc-700">/</span>
            <span>{String(total).padStart(2, '0')}</span>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 sm:p-7 space-y-3">
          <EditableElement
            targetId={`company-portfolio.home.programs.card${index}.name`}
            componentKey="ProgramsCausesSection"
            elementKey="name"
            label={`Project #${index + 1} Name`}
            type="text"
            defaultValue={project.name}
            inline
          >
            {(val) => (
              <h3 className="font-serif text-xl font-normal text-[#F5F5F0] group-hover:text-white tracking-[-0.01em] leading-snug transition-colors">
                {val}
              </h3>
            )}
          </EditableElement>

          <EditableElement
            targetId={`company-portfolio.home.programs.card${index}.description`}
            componentKey="ProgramsCausesSection"
            elementKey="description"
            label={`Project #${index + 1} Description`}
            type="textarea"
            defaultValue={project.description}
            inline
          >
            {(val) => (
              <p className="text-zinc-400 text-xs sm:text-[13px] font-normal leading-[1.75] line-clamp-4 group-hover:text-zinc-300 transition-colors">
                {val}
              </p>
            )}
          </EditableElement>
        </div>
      </div>

      {/* Footer Action Row */}
      <div className="px-6 sm:px-7 pb-6 pt-2">
        <div className="pt-4 border-t border-amber-500/15 flex items-center justify-between font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-300 group-hover:text-white transition-colors">
          <EditableElement
            targetId="company-portfolio.home.programs.cardCtaText"
            componentKey="ProgramsCausesSection"
            elementKey="cardCtaText"
            label="Project Card CTA Text"
            type="text"
            defaultValue="View Mandate"
            inline
          >
            {(val) => <span>{val}</span>}
          </EditableElement>
          <ArrowRightIcon
            className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1"
            style={{ color: goldAccent }}
          />
        </div>
      </div>
    </motion.div>
  );
};

export default function AurumProjectsSection({ pagedata }: CorporateProjectsProps) {
  const router = useRouter();
  const goldAccent = pagedata?.themeSettings?.primaryColor || '#EAB308';
  const companySubtitle = pagedata?.sectionSubtitle || 'PORTFOLIO & MANDATES';
  const companyTitle = pagedata?.sectionTitle || 'Selected Capital & $Trade$ Initiatives';
  const organizationSlug = pagedata?.slug || 'Aurum';

  const listingsToRender: IProjectListing[] =
    pagedata?.projects && Array.isArray(pagedata.projects) && pagedata.projects.length > 0
      ? [...pagedata.projects].sort((a, b) => (a.order || 0) - (b.order || 0))
      : mockMetalsProjects;

  const scrollRef = React.useRef<HTMLDivElement>(null);

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = 380;
      scrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth',
      });
    }
  };

  const renderFormattedTitle = (rawText: string) => {
    return rawText.split('\n').map((line, i, arr) => {
      if (!line.trim()) return null;
      const segments = line.split('$');
      return (
        <React.Fragment key={i}>
          {segments.map((segment, idx) =>
            idx % 2 === 1 ? (
              <span key={idx} className="italic font-normal" style={{ color: goldAccent }}>
                {segment}
              </span>
            ) : (
              <React.Fragment key={idx}>{segment}</React.Fragment>
            )
          )}
          {i < arr.length - 1 && <br />}
        </React.Fragment>
      );
    });
  };

  const handlePartnerInquiry = () => {
    const contactEl = document.getElementById('contact') || document.getElementById('trade-desk');
    if (contactEl) {
      contactEl.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    router.push(`/companyprofile/contact?store=${organizationSlug}`);
  };

  return (
    <section
      id="projects"
      className="relative w-full bg-[#060504] text-white font-sans overflow-hidden"
    >
      {/* Subtle Ambient Gold Radial Glow & Fine Architectural Grid */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div
          className="absolute top-1/2 left-1/3 -translate-x-1/2 -translate-y-1/2 w-[80vw] max-w-[880px] h-[440px] rounded-full opacity-[0.07] blur-[140px]"
          style={{
            background: `radial-gradient(circle, ${goldAccent} 0%, transparent 70%)`,
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '96px 96px',
          }}
        />
      </div>

      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-24 lg:py-28 relative z-10">
        {/* SECTION HEADER & CAROUSEL CONTROLS */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-12 sm:mb-16">
          <div className="max-w-2xl space-y-3.5">
            <div className="flex items-center gap-3">
              <span className="w-5 h-[1.5px] shrink-0" style={{ backgroundColor: goldAccent }} />
              <EditableElement
                targetId="company-portfolio.home.programs.badge"
                componentKey="ProgramsCausesSection"
                elementKey="badge"
                label="Programs Eyebrow"
                type="text"
                defaultValue={companySubtitle}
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

            <h2 className="font-serif font-normal text-[#F5F5F0] text-[clamp(2rem,4vw+0.65rem,3.35rem)] leading-[1.1] tracking-[-0.02em]">
              <EditableElement
                targetId="company-portfolio.home.programs.title"
                componentKey="ProgramsCausesSection"
                elementKey="title"
                label="Programs Title (wrap words in $...$ for gold italic)"
                type="textarea"
                defaultValue={companyTitle}
                inline
              >
                {(val) => <>{renderFormattedTitle(val || companyTitle)}</>}
              </EditableElement>
            </h2>
          </div>

          {/* Square Architectural Carousel Buttons */}
          <div className="flex items-center gap-2 self-start sm:self-end shrink-0">
            <button
              type="button"
              onClick={() => scroll('left')}
              aria-label="Scroll Projects Left"
              className="w-10 h-10 rounded-[4px] border border-amber-500/20 bg-[#0D0906] hover:bg-amber-500/10 hover:border-amber-400/50 text-zinc-300 hover:text-white flex items-center justify-center transition-all"
            >
              <ChevronLeftIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scroll('right')}
              aria-label="Scroll Projects Right"
              style={{ backgroundColor: goldAccent }}
              className="w-10 h-10 rounded-[4px] text-[#0A0A0A] hover:brightness-110 flex items-center justify-center transition-all shadow-[0_6px_20px_rgba(234,179,8,0.16)]"
            >
              <ChevronRightIcon className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* HORIZONTAL SCROLLING PROJECT TRACK */}
        <div
          ref={scrollRef}
          className="flex flex-row gap-5 sm:gap-6 overflow-x-auto pb-6 snap-x snap-mandatory scrollbar-hide"
          style={{
            msOverflowStyle: 'none',
            scrollbarWidth: 'none',
          }}
        >
          <style jsx global>{`
            .scrollbar-hide::-webkit-scrollbar {
              display: none;
            }
          `}</style>

          {listingsToRender.map((project, i) => (
            <ProjectCard
              key={project.id || i}
              project={project}
              total={listingsToRender.length}
              organizationSlug={organizationSlug}
              goldAccent={goldAccent}
              index={i}
            />
          ))}

          {/* CO-INVESTMENT / PARTNERSHIP END CARD */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{
              duration: 0.6,
              delay: listingsToRender.length * 0.08,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="flex-shrink-0 w-[86vw] sm:w-[340px] lg:w-[360px] snap-start rounded-[6px] border border-amber-500/25 bg-gradient-to-b from-[#130C06] to-[#090705] p-7 sm:p-8 flex flex-col items-start justify-between shadow-[0_20px_50px_rgba(0,0,0,0.75)]"
          >
            <div className="space-y-4">
              <div
                className="w-11 h-11 rounded-[6px] border border-amber-500/25 bg-amber-500/[0.08] flex items-center justify-center"
                style={{ color: goldAccent }}
              >
                <PlusCircleIcon className="w-5 h-5 stroke-[1.6]" />
              </div>

              <EditableElement
                targetId="company-portfolio.home.programs.endCardEyebrow"
                componentKey="ProgramsCausesSection"
                elementKey="endCardEyebrow"
                label="End Card Eyebrow"
                type="text"
                defaultValue="CO-INVESTMENT & DEAL DESK"
                inline
              >
                {(val) => (
                  <span
                    className="block font-mono text-[10px] font-semibold uppercase tracking-[0.22em]"
                    style={{ color: goldAccent }}
                  >
                    {val}
                  </span>
                )}
              </EditableElement>

              <h3 className="font-serif text-2xl font-normal text-[#F5F5F0] leading-snug">
                <EditableElement
                  targetId="company-portfolio.home.programs.endCardTitle"
                  componentKey="ProgramsCausesSection"
                  elementKey="endCardTitle"
                  label="End Card Title"
                  type="text"
                  defaultValue="Have a Mandate or Transaction to Back?"
                  inline
                >
                  {(val) => <>{val}</>}
                </EditableElement>
              </h3>

              <EditableElement
                targetId="company-portfolio.home.programs.endCardDescription"
                componentKey="ProgramsCausesSection"
                elementKey="endCardDescription"
                label="End Card Description"
                type="textarea"
                defaultValue="Connect with our investment team to discuss structured trade transactions, growth partnerships, or institutional co-investment."
                inline
              >
                {(val) => (
                  <p className="text-zinc-400 text-xs sm:text-[13.5px] font-normal leading-[1.75]">
                    {val}
                  </p>
                )}
              </EditableElement>
            </div>

            <button
              type="button"
              onClick={handlePartnerInquiry}
              style={{ backgroundColor: goldAccent }}
              className="mt-8 group inline-flex items-center gap-2.5 px-6 py-3.5 rounded-[4px] text-[#0A0A0A] font-mono font-bold text-[11px] uppercase tracking-[0.18em] hover:brightness-110 active:scale-[0.98] transition-all"
            >
              <EditableElement
                targetId="company-portfolio.home.programs.endCardCtaText"
                componentKey="ProgramsCausesSection"
                elementKey="endCardCtaText"
                label="End Card CTA Text"
                type="text"
                defaultValue="Partner With Us"
                inline
              >
                {(val) => <span>{val}</span>}
              </EditableElement>
              <ArrowRightIcon className="w-3.5 h-3.5 stroke-[2.5] transition-transform duration-200 group-hover:translate-x-1" />
            </button>
          </motion.div>
        </div>
      </div>

      {/* BOTTOM GOLD ZIGZAG FILIGREE BORDER */}
      <BottomZigzagBorder color={goldAccent} />
    </section>
  );
}