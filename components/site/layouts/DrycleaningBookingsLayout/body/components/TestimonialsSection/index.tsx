"use client";

import React, { useState, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useStoreContext } from "@/contexts/StoreContext";
import { EditableElement } from "@/components/site/EditableElement";
import { StarIcon, SparklesIcon } from "@heroicons/react/24/solid";
import {
    ChevronLeftIcon,
    ChevronRightIcon,
    ChatBubbleLeftRightIcon,
    CheckBadgeIcon,
} from "@heroicons/react/24/outline";

interface TestimonialItem {
    authorName: string;
    role: string;
    serviceTag?: string;
    quote: string;
    rating: number;
    avatarUrl: string;
}

const laundryTestimonials: TestimonialItem[] = [
    {
        authorName: "Sarah L.",
        role: "Fashion Designer",
        serviceTag: "Couture Silk Care",
        quote:
            "My vintage silk collection is my livelihood. This is the only studio I trust to handle delicate bias-cut pieces—the fiber restoration and drape are pure magic.",
        rating: 5,
        avatarUrl:
            "https://images.unsplash.com/photo-1573496359142-b8d87734b319?q=80&w=200&auto=format&fit=crop",
    },
    {
        authorName: "James K.",
        role: "Boutique Hotelier",
        serviceTag: "Egyptian Cotton Press",
        quote:
            "The crispness and breathable freshness of their Egyptian cotton finishing is unmatched. Every shirt and linen arrives looking straight off a Savile Row rack.",
        rating: 5,
        avatarUrl:
            "https://images.unsplash.com/photo-1549040846-95ff88301f2f?q=80&w=200&auto=format&fit=crop",
    },
    {
        authorName: "Amara N.",
        role: "Interior Curator",
        serviceTag: "24H Express Membership",
        quote:
            "From the subtle botanical scent to the contoured cedar hangers and on-time doorstep updates, every delivery feels like unboxing a luxury boutique order.",
        rating: 5,
        avatarUrl:
            "https://images.unsplash.com/photo-1542345513-8a9d18b6e632?q=80&w=200&auto=format&fit=crop",
    },
];

interface TestimonialCardProps {
    testimonial: TestimonialItem;
    isActive: boolean;
    index: number;
    primaryColor: string;
    onSelect?: () => void;
}

const TestimonialCard = ({
    testimonial,
    isActive,
    index,
    primaryColor,
    onSelect,
}: TestimonialCardProps) => (
    <motion.article
        initial={false}
        onClick={!isActive ? onSelect : undefined}
        animate={{
            scale: isActive ? 1 : 0.94,
            opacity: isActive ? 1 : 0.55,
            y: isActive ? 0 : 12,
        }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className={`relative rounded-3xl sm:rounded-[2.25rem] p-7 sm:p-10 lg:p-12 border transition-all duration-300 flex flex-col justify-between h-full min-h-[360px] sm:min-h-[420px] ${isActive
                ? "bg-white dark:bg-[#0e1420] border-slate-200/90 dark:border-slate-800 shadow-xl dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.75)]"
                : "bg-white/70 dark:bg-[#0c111d]/70 border-slate-200/60 dark:border-slate-800/60 cursor-pointer hover:opacity-80"
            }`}
    >
        {/* Subtle Decorative Quote Icon */}
        <div className="absolute top-7 right-7 sm:top-9 sm:right-9 pointer-events-none opacity-[0.06] dark:opacity-[0.08]">
            <ChatBubbleLeftRightIcon
                className="w-16 h-16 sm:w-20 sm:h-20"
                style={{ color: primaryColor }}
            />
        </div>

        {/* Top: Rating + Service Tag + Quote */}
        <div className="relative z-10">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6 sm:mb-8">
                <div className="flex items-center gap-1">
                    {[...Array(5)].map((_, i) => (
                        <StarIcon
                            key={i}
                            className={`w-4 h-4 sm:w-5 sm:h-5 ${i < testimonial.rating
                                    ? "text-amber-400"
                                    : "text-slate-200 dark:text-slate-800"
                                }`}
                        />
                    ))}
                </div>

                {testimonial.serviceTag && (
                    <span
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider"
                        style={{
                            backgroundColor: `${primaryColor}14`,
                            color: primaryColor,
                        }}
                    >
                        <CheckBadgeIcon className="w-3.5 h-3.5 shrink-0" />
                        {testimonial.serviceTag}
                    </span>
                )}
            </div>

            <EditableElement
                targetId={`home.testimonials.items.${index}.quote`}
                label="Testimonial Quote"
                type="textarea"
            >
                <blockquote className="text-slate-800 dark:text-slate-100 text-lg sm:text-2xl lg:text-[1.75rem] font-semibold leading-[1.35] tracking-tight mb-8">
                    “{testimonial.quote}”
                </blockquote>
            </EditableElement>
        </div>

        {/* Bottom: Author Info */}
        <div className="relative z-10 flex items-center gap-4 pt-6 border-t border-slate-100 dark:border-slate-800/80">
            <div className="relative shrink-0">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden border-2 border-slate-100 dark:border-slate-800 shadow-sm bg-slate-200 dark:bg-slate-800">
                    <EditableElement
                        targetId={`home.testimonials.items.${index}.avatar`}
                        label="Author Avatar"
                        type="image"
                    >
                        <img
                            src={testimonial.avatarUrl}
                            alt={testimonial.authorName}
                            className="w-full h-full object-cover"
                        />
                    </EditableElement>
                </div>
                <div
                    className="absolute -bottom-1.5 -right-1.5 p-1.5 rounded-lg shadow-sm border-2 border-white dark:border-[#0e1420]"
                    style={{ backgroundColor: primaryColor }}
                >
                    <SparklesIcon className="w-3 h-3 text-white" />
                </div>
            </div>

            <div className="min-w-0">
                <EditableElement
                    targetId={`home.testimonials.items.${index}.authorName`}
                    label="Author Name"
                >
                    <h4 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight truncate">
                        {testimonial.authorName}
                    </h4>
                </EditableElement>

                <EditableElement
                    targetId={`home.testimonials.items.${index}.role`}
                    label="Author Role"
                >
                    <p
                        className="text-xs font-bold uppercase tracking-widest mt-0.5 truncate"
                        style={{ color: primaryColor }}
                    >
                        {testimonial.role}
                    </p>
                </EditableElement>
            </div>
        </div>
    </motion.article>
);

export default function TestimonialsSection() {
    const { storeFormData } = useStoreContext();
    const primaryColor = storeFormData?.themeSettings?.primaryColor || "#00A880";

    const [index, setIndex] = useState(0);
    const [isPaused, setIsPaused] = useState(false);

    const next = useCallback(
        () => setIndex((i) => (i + 1) % laundryTestimonials.length),
        []
    );
    const prev = useCallback(
        () =>
            setIndex(
                (i) => (i - 1 + laundryTestimonials.length) % laundryTestimonials.length
            ),
        []
    );

    // Gentle autoplay when not hovered
    useEffect(() => {
        if (isPaused) return;
        const timer = setInterval(next, 6500);
        return () => clearInterval(timer);
    }, [isPaused, next]);

    const nextIndex = (index + 1) % laundryTestimonials.length;

    return (
        <section
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            className="relative py-20 sm:py-28 lg:py-36 px-4 sm:px-6 lg:px-10 bg-slate-50/70 dark:bg-[#070a12] transition-colors duration-500 overflow-hidden"
        >
            {/* Subtle Ambient Brand Glow */}
            <div
                className="pointer-events-none absolute -top-24 -left-24 w-[440px] h-[440px] rounded-full opacity-[0.07] dark:opacity-[0.12] blur-[130px]"
                style={{ backgroundColor: primaryColor }}
            />

            <div className="max-w-[1380px] mx-auto relative z-10">
                {/* --- 1. EDITORIAL HEADER & CAROUSEL CONTROLS --- */}
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-8 mb-12 sm:mb-16">
                    <motion.div
                        initial={{ opacity: 0, x: -16 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.45 }}
                        className="max-w-2xl"
                    >
                        <div className="flex items-center gap-3 mb-4">
                            <span
                                className="h-[2px] w-8 rounded-full"
                                style={{ backgroundColor: primaryColor }}
                            />
                            <EditableElement
                                targetId="drycleaning.home.testimonials.badge"
                                label="Badge Text"
                            >
                                <span
                                    className="text-xs font-extrabold uppercase tracking-[0.25em]"
                                    style={{ color: primaryColor }}
                                >
                                    Client Stories
                                </span>
                            </EditableElement>
                        </div>

                        <EditableElement
                            targetId="drycleaning.home.testimonials.title"
                            label="Section Title"
                        >
                            <h2 className="text-4xl sm:text-6xl lg:text-[4.25rem] font-extrabold text-slate-900 dark:text-white leading-[1.02] tracking-tight">
                                Notes on{" "}
                                <span
                                    className="font-serif italic font-normal"
                                    style={{ color: primaryColor }}
                                >
                                    Pristine Care.
                                </span>
                            </h2>
                        </EditableElement>
                    </motion.div>

                    {/* Proportional Navigation Buttons */}
                    <div className="flex items-center gap-3 self-start md:self-end">
                        <button
                            type="button"
                            onClick={prev}
                            aria-label="Previous testimonial"
                            className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white dark:bg-[#0e1420] border border-slate-200/90 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 transition-all shadow-xs active:scale-95 cursor-pointer"
                        >
                            <ChevronLeftIcon className="w-5 h-5 sm:w-6 sm:h-6" />
                        </button>
                        <button
                            type="button"
                            onClick={next}
                            aria-label="Next testimonial"
                            className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center text-white shadow-lg hover:brightness-110 transition-all active:scale-95 cursor-pointer"
                            style={{
                                backgroundColor: primaryColor,
                                boxShadow: `0 10px 24px -6px ${primaryColor}66`,
                            }}
                        >
                            <ChevronRightIcon className="w-5 h-5 sm:w-6 sm:h-6" />
                        </button>
                    </div>
                </div>

                {/* --- 2. TESTIMONIAL SHOWCASE (SWIPE-ENABLED) --- */}
                <div className="relative">
                    <AnimatePresence mode="wait">
                        <motion.div
                            key={index}
                            initial={{ opacity: 0, x: 24 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -24 }}
                            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                            drag="x"
                            dragConstraints={{ left: 0, right: 0 }}
                            dragElastic={0.18}
                            onDragEnd={(_, info) => {
                                if (info.offset.x < -50) next();
                                if (info.offset.x > 50) prev();
                            }}
                            className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch cursor-grab active:cursor-grabbing"
                        >
                            {/* Primary Active Testimonial */}
                            <div className="lg:col-span-7">
                                <TestimonialCard
                                    testimonial={laundryTestimonials[index]}
                                    isActive={true}
                                    index={index}
                                    primaryColor={primaryColor}
                                />
                            </div>

                            {/* Interactive Next Preview Card (Desktop) */}
                            <div className="hidden lg:block lg:col-span-5">
                                <TestimonialCard
                                    testimonial={laundryTestimonials[nextIndex]}
                                    isActive={false}
                                    index={nextIndex}
                                    primaryColor={primaryColor}
                                    onSelect={next}
                                />
                            </div>
                        </motion.div>
                    </AnimatePresence>

                    {/* --- 3. PROGRESS & VERIFICATION FOOTER --- */}
                    <div className="mt-10 sm:mt-14 pt-6 sm:pt-8 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-6">
                        {/* Step Progress Bars */}
                        <div className="flex items-center gap-2.5">
                            {laundryTestimonials.map((item, i) => (
                                <button
                                    key={item.authorName}
                                    type="button"
                                    onClick={() => setIndex(i)}
                                    aria-label={`View review from ${item.authorName}`}
                                    className={`h-2 transition-all duration-500 rounded-full cursor-pointer ${i === index
                                            ? "w-12 sm:w-16"
                                            : "w-3 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700"
                                        }`}
                                    style={
                                        i === index ? { backgroundColor: primaryColor } : undefined
                                    }
                                />
                            ))}
                        </div>

                        {/* Verified Counter */}
                        <div className="flex items-center gap-5 sm:gap-8">
                            <div className="text-right hidden sm:block">
                                <p className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                                    Verified Client Registry
                                </p>
                                <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mt-0.5">
                                    4.98 Average Rating • 2,400+ Reviews
                                </p>
                            </div>

                            <div className="hidden sm:block h-8 w-px bg-slate-200 dark:bg-slate-800" />

                            <div className="flex items-baseline gap-1.5">
                                <span
                                    className="text-2xl sm:text-3xl font-extrabold tabular-nums"
                                    style={{ color: primaryColor }}
                                >
                                    0{index + 1}
                                </span>
                                <span className="text-xs font-bold text-slate-400 dark:text-slate-500">
                                    / 0{laundryTestimonials.length}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}