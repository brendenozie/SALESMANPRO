"use client";

import React from 'react';
import { EditableElement } from '@/components/site/EditableElement';
import { motion } from 'framer-motion';
import { useInView } from 'react-intersection-observer';
import { useRouter } from 'next/navigation';
import { ArrowRightIcon } from '@heroicons/react/24/outline';

const defaultAccent = '#EAB308';

const mockVerifications = [
    {
        id: 'ver-1',
        authorName: 'Marcus Vance',
        quote:
            'Aurum structured a working-capital partnership that bridged our peak export season without saddling our balance sheet with rigid debt service. They operated as genuine partners in the outcome.',
        avatarUrl:
            'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=150&auto=format&fit=crop',
        role: 'Managing Director, East Africa Agro-Exports',
        order: 1,
    },
    {
        id: 'ver-2',
        authorName: 'Hanae Tanaka',
        quote:
            'Their ability to source and structure letters of credit alongside direct transaction capital unlocked a regional supply contract that conventional lenders could not accommodate within our timeline.',
        avatarUrl:
            'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?q=80&w=150&auto=format&fit=crop',
        role: 'Chief Operations Officer, Meridian Trade Partners',
        order: 2,
    },
    {
        id: 'ver-3',
        authorName: 'David Kamau',
        quote:
            'From initial due diligence in Nairobi to final settlement, every milestone was transparent, disciplined, and aligned with our long-term commercial growth.',
        avatarUrl:
            'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?q=80&w=150&auto=format&fit=crop',
        role: 'Founder & CEO, Savanna Logistics Group',
        order: 3,
    },
];

const containerVariants = {
    hidden: { opacity: 0 },
    show: {
        opacity: 1,
        transition: {
            staggerChildren: 0.09,
        },
    },
};

const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    show: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.65, ease: [0.16, 1, 0.3, 1] },
    },
};

function BottomZigzagBorder({ color }: { color: string }) {
    return (
        <div aria-hidden="true" className="w-full h-[7px] overflow-hidden opacity-75 select-none">
            <svg className="w-full h-full block" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
                <defs>
                    <pattern id="testimonials-zigzag-bottom" width="14" height="7" patternUnits="userSpaceOnUse">
                        <polyline points="0,7 7,1 14,7" fill="none" stroke={color} strokeWidth="1.25" />
                    </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#testimonials-zigzag-bottom)" />
            </svg>
        </div>
    );
}

const VerificationCard = ({
    ver,
    goldAccent,
    index,
    total,
    dividerClass,
}: {
    ver: (typeof mockVerifications)[0];
    goldAccent: string;
    index: number;
    total: number;
    dividerClass: string;
}) => {
    const initials =
        ver.authorName
            ?.split(' ')
            .map((n) => n[0])
            .join('')
            .slice(0, 2) || 'OB';

    return (
        <motion.div
            variants={itemVariants}
            className={`group relative bg-[#090705] p-7 sm:p-9 lg:p-10 flex flex-col justify-between transition-colors duration-300 hover:bg-amber-500/[0.025] ${dividerClass}`}
        >
            {/* Subtle Top Hover Line */}
            <span
                className="absolute top-0 left-0 w-0 group-hover:w-full h-[1.5px] transition-all duration-500"
                style={{ backgroundColor: goldAccent }}
            />

            <div>
                {/* Top Row: Large Editorial Serif Quote Glyph + Index */}
                <div className="flex items-center justify-between mb-5">
                    <span
                        style={{ color: goldAccent }}
                        className="font-serif text-5xl leading-none select-none opacity-85"
                    >
                        &ldquo;
                    </span>
                    <span className="font-mono text-[10px] tracking-[0.2em] text-zinc-500 select-none">
                        <span style={{ color: goldAccent }}>0{index + 1}</span>
                        <span className="mx-1 text-zinc-700">/</span>
                        <span>0{total}</span>
                    </span>
                </div>

                {/* Quote Narrative */}
                <div className="mb-8 relative z-10">
                    <EditableElement
                        targetId={`home.testimonials.items.${index}.quote`}
                        componentKey="TestimonialsNewsSection"
                        elementKey="quote"
                        label={`Testimonial #${index + 1} Quote`}
                        type="textarea"
                        defaultValue={ver.quote}
                        inline
                    >
                        {(val) => (
                            <p className="text-zinc-300 text-sm sm:text-[15px] font-normal leading-[1.78]">
                                {val}
                            </p>
                        )}
                    </EditableElement>
                </div>
            </div>

            {/* Counterparty Attribution Footer */}
            <div className="flex items-center gap-3.5 mt-auto pt-5 border-t border-amber-500/15">
                <div className="relative w-11 h-11 rounded-[6px] overflow-hidden shrink-0 border border-amber-500/25 bg-[#120D08]">
                    <img
                        src={ver.avatarUrl}
                        alt={ver.authorName || 'Partner Counterparty'}
                        className="object-cover w-full h-full grayscale opacity-80 group-hover:grayscale-0 group-hover:opacity-100 transition-all duration-500"
                        onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = `https://placehold.co/80x80/120D08/EAB308?text=${initials}`;
                        }}
                    />
                </div>

                <div className="min-w-0">
                    <EditableElement
                        targetId={`home.testimonials.items.${index}.authorName`}
                        componentKey="TestimonialsNewsSection"
                        elementKey="authorName"
                        label={`Testimonial #${index + 1} Author Name`}
                        type="text"
                        defaultValue={ver.authorName}
                        inline
                    >
                        {(val) => (
                            <h4 className="font-serif text-base font-normal text-[#F5F5F0] tracking-tight truncate">
                                {val}
                            </h4>
                        )}
                    </EditableElement>

                    <EditableElement
                        targetId={`home.testimonials.items.${index}.role`}
                        componentKey="TestimonialsNewsSection"
                        elementKey="role"
                        label={`Testimonial #${index + 1} Role`}
                        type="text"
                        defaultValue={ver.role}
                        inline
                    >
                        {(val) => (
                            <p className="font-mono text-[10px] uppercase tracking-[0.14em] mt-0.5 truncate text-zinc-400 group-hover:text-amber-400/90 transition-colors duration-300">
                                {val}
                            </p>
                        )}
                    </EditableElement>
                </div>
            </div>
        </motion.div>
    );
};

export default function TestimonialsSection({ pagedata }: { pagedata?: any }) {
    const router = useRouter();
    const [ref, inView] = useInView({ triggerOnce: true, threshold: 0.1 });

    const goldAccent = pagedata?.themeSettings?.primaryColor || defaultAccent;
    const organizationSlug = pagedata?.slug || 'aurum';

    const allVerifications =
        pagedata?.testimonials && Array.isArray(pagedata.testimonials) && pagedata.testimonials.length > 0
            ? pagedata.testimonials
            : mockVerifications;

    const verificationsToRender = [...allVerifications]
        .sort((a, b) => (a.order || 0) - (b.order || 0))
        .slice(0, 3);

    const count = verificationsToRender.length;

    const getGridColsClass = () => {
        if (count === 1) return 'grid-cols-1 max-w-2xl mx-auto';
        if (count === 2) return 'grid-cols-1 md:grid-cols-2 max-w-5xl mx-auto';
        return 'grid-cols-1 lg:grid-cols-3';
    };

    const getDividerClass = (idx: number) => {
        if (count === 1) return '';
        if (count === 2) {
            return idx === 0
                ? 'border-b md:border-b-0 md:border-r border-amber-500/15'
                : '';
        }
        return idx < count - 1
            ? 'border-b lg:border-b-0 lg:border-r border-amber-500/15'
            : '';
    };

    const handlePartnerClick = () => {
        const contactEl = document.getElementById('contact') || document.getElementById('trade-desk');
        if (contactEl) {
            contactEl.scrollIntoView({ behavior: 'smooth' });
            return;
        }
        router.push(`/companyprofile/contact?store=${organizationSlug}`);
    };

    return (
        <section
            id="testimonials"
            className="relative w-full bg-[#060504] text-white font-sans overflow-hidden"
        >
            {/* Subtle Ambient Gold Radial Glow */}
            <div className="absolute inset-0 z-0 pointer-events-none">
                <div
                    className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[85vw] max-w-[920px] h-[480px] rounded-full opacity-[0.07] blur-[140px]"
                    style={{
                        background: `radial-gradient(circle, ${goldAccent} 0%, transparent 70%)`,
                    }}
                />
            </div>

            <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-24 lg:py-28 relative z-10">
                {/* CENTERED EDITORIAL HEADER */}
                <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                    className="text-center max-w-2xl mx-auto mb-14 sm:mb-16"
                >
                    {/* Flanked Gold Eyebrow */}
                    <div className="flex items-center justify-center gap-3 mb-4">
                        <span className="w-5 h-[1.5px]" style={{ backgroundColor: goldAccent }} />
                        <EditableElement
                            targetId="company-portfolio.home.testimonials.badge"
                            componentKey="TestimonialsNewsSection"
                            elementKey="badge"
                            label="Testimonials Badge"
                            type="text"
                            defaultValue="PARTNER ENDORSEMENTS"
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
                        <span className="w-5 h-[1.5px]" style={{ backgroundColor: goldAccent }} />
                    </div>

                    {/* Editorial Serif Title */}
                    <h2 className="font-serif font-normal text-[#F5F5F0] text-[clamp(2rem,4vw+0.65rem,3.35rem)] leading-[1.1] tracking-[-0.02em]">
                        <EditableElement
                            targetId="company-portfolio.home.testimonials.title"
                            componentKey="TestimonialsNewsSection"
                            elementKey="title"
                            label="Testimonials Title"
                            type="text"
                            defaultValue="Trusted by Founders & Trade Operators"
                            inline
                        >
                            {(val) => <>{val}</>}
                        </EditableElement>
                    </h2>

                    {/* Description */}
                    <EditableElement
                        targetId="company-portfolio.home.testimonials.description"
                        componentKey="TestimonialsNewsSection"
                        elementKey="description"
                        label="Testimonials Description"
                        type="textarea"
                        defaultValue="We measure our performance by the growth and resilience of the businesses and transactions we back across East and Southern Africa."
                        inline
                    >
                        {(val) => (
                            <p className="mt-4 text-sm sm:text-[15px] text-zinc-400 font-normal leading-[1.78]">
                                {val}
                            </p>
                        )}
                    </EditableElement>
                </motion.div>

                {/* UNIFIED ARCHITECTURAL BORDERED FRAME */}
                <div
                    ref={ref}
                    className="rounded-[6px] border border-amber-500/20 bg-[#090705] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
                >
                    {/* TESTIMONIALS GRID */}
                    <motion.div
                        variants={containerVariants}
                        initial="hidden"
                        animate={inView ? 'show' : 'hidden'}
                        className={`grid ${getGridColsClass()}`}
                    >
                        {verificationsToRender.map((ver: any, index: number) => (
                            <VerificationCard
                                key={ver.id || index}
                                ver={ver}
                                goldAccent={goldAccent}
                                index={index}
                                total={count}
                                dividerClass={getDividerClass(index)}
                            />
                        ))}
                    </motion.div>

                    {/* INTEGRATED BOTTOM CALL-TO-ACTION BANNER */}
                    <div className="border-t border-amber-500/20 bg-gradient-to-r from-[#130C06] via-[#170E07] to-[#110B06] px-7 sm:px-10 lg:px-12 py-8 sm:py-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                        <div className="max-w-2xl space-y-2">
                            <div className="flex items-center gap-2.5">
                                <span className="w-4 h-[1.5px] shrink-0" style={{ backgroundColor: goldAccent }} />
                                <EditableElement
                                    targetId="company-portfolio.home.testimonials.bannerEyebrow"
                                    componentKey="TestimonialsNewsSection"
                                    elementKey="bannerEyebrow"
                                    label="Banner Eyebrow"
                                    type="text"
                                    defaultValue="INITIATE A CONVERSATION"
                                    inline
                                >
                                    {(val) => (
                                        <span
                                            className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em]"
                                            style={{ color: goldAccent }}
                                        >
                                            {val}
                                        </span>
                                    )}
                                </EditableElement>
                            </div>

                            <EditableElement
                                targetId="company-portfolio.home.testimonials.bannerTitle"
                                componentKey="TestimonialsNewsSection"
                                elementKey="bannerTitle"
                                label="Banner Title"
                                type="text"
                                defaultValue="Have a transaction or growth opportunity to structure?"
                                inline
                            >
                                {(val) => (
                                    <h3 className="font-serif text-xl sm:text-2xl font-normal text-[#F5F5F0] leading-snug">
                                        {val}
                                    </h3>
                                )}
                            </EditableElement>

                            <EditableElement
                                targetId="company-portfolio.home.testimonials.bannerSubtitle"
                                componentKey="TestimonialsNewsSection"
                                elementKey="bannerSubtitle"
                                label="Banner Subtitle"
                                type="textarea"
                                defaultValue="Speak directly with our investment desk in Nairobi to explore a tailored, non-debt capital partnership."
                                inline
                            >
                                {(val) => (
                                    <p className="text-xs sm:text-[13.5px] text-zinc-400 font-normal leading-[1.72]">
                                        {val}
                                    </p>
                                )}
                            </EditableElement>
                        </div>

                        <div className="shrink-0">
                            <button
                                onClick={handlePartnerClick}
                                style={{ backgroundColor: goldAccent }}
                                className="group inline-flex items-center justify-center gap-2.5 w-full sm:w-auto px-7 py-3.5 rounded-[4px] text-[#0A0A0A] font-mono font-bold text-[11px] sm:text-xs uppercase tracking-[0.18em] hover:brightness-110 active:scale-[0.98] transition-all duration-200 shadow-[0_8px_25px_rgba(234,179,8,0.18)]"
                            >
                                <EditableElement
                                    targetId="company-portfolio.home.testimonials.bannerCtaText"
                                    componentKey="TestimonialsNewsSection"
                                    elementKey="bannerCtaText"
                                    label="Banner CTA Text"
                                    type="text"
                                    defaultValue="Partner With Us"
                                    inline
                                >
                                    {(val) => <span>{val}</span>}
                                </EditableElement>
                                <ArrowRightIcon className="w-3.5 h-3.5 stroke-[2.5] transition-transform duration-200 group-hover:translate-x-1" />
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* BOTTOM GOLD ZIGZAG FILIGREE BORDER */}
            <BottomZigzagBorder color={goldAccent} />
        </section>
    );
}