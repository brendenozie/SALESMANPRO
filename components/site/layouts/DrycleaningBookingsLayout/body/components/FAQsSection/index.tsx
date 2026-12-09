"use client";

import React, { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useStoreContext } from "@/contexts/StoreContext";
import { EditableElement } from "@/components/site/EditableElement";
import {
  PlusIcon,
  MinusIcon,
  QuestionMarkCircleIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
  ArrowRightIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";

interface FAQEntry {
  question: string;
  answer: string;
  category?: string;
}

interface FAQsSectionProps {
  faqs?: FAQEntry[] | null;
}

const defaultFaqs: FAQEntry[] = [
  {
    category: "Pickup & Delivery",
    question: "How do I schedule a doorstep collection?",
    answer:
      "You can schedule a pickup in seconds using our instant booking bar at the top of the page. Pick your service, select a date and 3-hour arrival window, and our courier will collect your garments right from your doorstep.",
  },
  {
    category: "Cleaning Process",
    question: 'What makes the "Atelier" eco-cleaning process different?',
    answer:
      "Unlike conventional cleaners that rely on harsh petrochemicals, we use biodegradable, pH-neutral organic solvents combined with tension-controlled hand pressing—preserving natural silk luster, wool softness, and color vibrancy.",
  },
  {
    category: "Order Tracking",
    question: "Can I track my garments while they are being cleaned?",
    answer:
      "Yes. Every garment is tagged and logged individually upon pickup. You receive live SMS and email updates from collection, through stain inspection and pressing, right up to delivery dispatch.",
  },
  {
    category: "Turnaround",
    question: "What is your standard and express turnaround time?",
    answer:
      "Standard orders are returned crisp and ready to wear within 24 to 48 hours. Need something urgently? Select our 24-Hour Express or Same-Day service for orders placed before 10:00 AM.",
  },
  {
    category: "Protection",
    question: "Are delicate or designer garments insured during care?",
    answer:
      "Absolutely. Every item is inspected by our textile specialists prior to treatment and is covered under our Garment Protection Protocol up to 10× the service value from pickup to return.",
  },
];

interface FAQItemProps {
  faq: FAQEntry & { originalIndex: number };
  isOpen: boolean;
  onToggle: () => void;
  primaryColor: string;
}

const FAQItem = ({ faq, isOpen, onToggle, primaryColor }: FAQItemProps) => {
  const numLabel =
    faq.originalIndex < 9
      ? `0${faq.originalIndex + 1}`
      : String(faq.originalIndex + 1);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.35 }}
      className={`rounded-2xl sm:rounded-3xl border transition-all duration-300 overflow-hidden ${
        isOpen
          ? "bg-white dark:bg-[#0e1420] shadow-lg dark:shadow-[0_20px_50px_-15px_rgba(0,0,0,0.65)]"
          : "bg-slate-50/70 dark:bg-[#0b101b] border-slate-200/80 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700"
      }`}
      style={
        isOpen
          ? {
              borderColor: `${primaryColor}55`,
            }
          : undefined
      }
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between gap-4 p-5 sm:p-7 text-left cursor-pointer"
      >
        <div className="flex items-start sm:items-center gap-3.5 sm:gap-5 min-w-0">
          <span
            className="text-xs font-mono font-extrabold tracking-wider pt-1 sm:pt-0 shrink-0 transition-colors"
            style={{ color: isOpen ? primaryColor : undefined }}
          >
            {numLabel}
          </span>

          <div className="min-w-0">
            {faq.category && (
              <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">
                {faq.category}
              </span>
            )}
            <EditableElement
              targetId={`drycleaning.home.faqs.item${faq.originalIndex}.question`}
              label={`FAQ ${faq.originalIndex + 1} Question`}
            >
              <h3
                className={`text-base sm:text-xl font-extrabold tracking-tight leading-snug transition-colors ${
                  isOpen
                    ? "text-slate-900 dark:text-white"
                    : "text-slate-700 dark:text-slate-200"
                }`}
              >
                {faq.question}
              </h3>
            </EditableElement>
          </div>
        </div>

        {/* Toggle Icon Pill */}
        <span
          className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 border transition-all duration-300 ${
            isOpen
              ? "text-white border-transparent shadow-sm"
              : "bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 text-slate-500 dark:text-slate-400"
          }`}
          style={isOpen ? { backgroundColor: primaryColor } : undefined}
        >
          {isOpen ? (
            <MinusIcon className="w-4 h-4 stroke-[2.5]" />
          ) : (
            <PlusIcon className="w-4 h-4 stroke-[2.5]" />
          )}
        </span>
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="px-5 sm:px-7 pb-6 sm:pb-7 pt-0 sm:pl-[4.25rem]">
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80">
                <EditableElement
                  targetId={`drycleaning.home.faqs.item${faq.originalIndex}.answer`}
                  label={`FAQ ${faq.originalIndex + 1} Answer`}
                  type="textarea"
                >
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                    {faq.answer}
                  </p>
                </EditableElement>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default function FAQsSection({ faqs }: FAQsSectionProps) {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#00A880";

  const activeFaqs = faqs && faqs.length > 0 ? faqs : defaultFaqs;

  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredFaqs = useMemo(() => {
    const mapped = activeFaqs.map((item, idx) => ({
      ...item,
      originalIndex: idx,
    }));
    if (!searchQuery.trim()) return mapped;
    const q = searchQuery.toLowerCase();
    return mapped.filter(
      (item) =>
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category?.toLowerCase().includes(q)
    );
  }, [activeFaqs, searchQuery]);

  const handleConciergeClick = () => {
    if (typeof window === "undefined") return;
    const contactEl = document.getElementById("contact");
    if (contactEl) {
      contactEl.scrollIntoView({ behavior: "smooth" });
    } else {
      window.location.href = "#contact";
    }
  };

  return (
    <section
      id="faq"
      className="relative py-20 sm:py-28 lg:py-36 px-4 sm:px-6 lg:px-10 bg-slate-50/70 dark:bg-[#070a12] transition-colors duration-500 overflow-hidden"
    >
      {/* Subtle Ambient Brand Glow */}
      <div
        className="pointer-events-none absolute -top-24 right-0 w-[460px] h-[460px] rounded-full opacity-[0.07] dark:opacity-[0.12] blur-[130px]"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1380px] mx-auto relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* --- LEFT COLUMN: EDITORIAL HEADER & CONCIERGE CARD --- */}
          <div className="lg:col-span-5">
            <motion.div
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.45 }}
              className="lg:sticky lg:top-28"
            >
              <div className="flex items-center gap-3 mb-4">
                <span
                  className="h-[2px] w-8 rounded-full"
                  style={{ backgroundColor: primaryColor }}
                />
                <EditableElement
                  targetId="drycleaning.home.faqs.badge"
                  label="Badge Text"
                >
                  <span
                    className="text-xs font-extrabold uppercase tracking-[0.25em]"
                    style={{ color: primaryColor }}
                  >
                    Common Questions
                  </span>
                </EditableElement>
              </div>

              <EditableElement
                targetId="drycleaning.home.faqs.title"
                label="Section Title"
              >
                <h2 className="text-4xl sm:text-5xl lg:text-[3.75rem] font-extrabold text-slate-900 dark:text-white leading-[1.04] tracking-tight mb-5">
                  Clarity on{" "}
                  <span
                    className="font-serif italic font-normal"
                    style={{ color: primaryColor }}
                  >
                    The Ritual.
                  </span>
                </h2>
              </EditableElement>

              <EditableElement
                targetId="drycleaning.home.faqs.description"
                label="Section Description"
                type="textarea"
              >
                <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 font-normal leading-relaxed mb-8 max-w-md">
                  Everything you need to know about our eco-cleaning solvents,
                  doorstep pickup windows, and garment protection standards.
                </p>
              </EditableElement>

              {/* Concierge Help Card */}
              <div className="p-6 sm:p-8 rounded-3xl bg-white dark:bg-[#0e1420] border border-slate-200/90 dark:border-slate-800/90 shadow-sm">
                <div className="flex items-start gap-4">
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-md"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <QuestionMarkCircleIcon className="w-6 h-6" />
                  </div>

                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <SparklesIcon
                        className="w-3.5 h-3.5"
                        style={{ color: primaryColor }}
                      />
                      <span
                        className="text-[11px] font-extrabold uppercase tracking-wider"
                        style={{ color: primaryColor }}
                      >
                        Need Tailored Advice?
                      </span>
                    </div>
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                      Still have a question?
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 mb-5 leading-relaxed">
                      Our garment specialists are happy to advise on delicate
                      fabrics, wedding attire, or custom pickup requests.
                    </p>

                    <button
                      type="button"
                      onClick={handleConciergeClick}
                      className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-white px-5 py-3 rounded-xl shadow-sm hover:brightness-110 transition-all active:scale-[0.98] cursor-pointer"
                      style={{ backgroundColor: primaryColor }}
                    >
                      <span>Ask Our Concierge</span>
                      <ArrowRightIcon className="w-3.5 h-3.5 stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          {/* --- RIGHT COLUMN: SEARCHABLE FAQ ACCORDION --- */}
          <div className="lg:col-span-7 space-y-5">
            {/* Quick Search Input */}
            <div className="relative">
              <MagnifyingGlassIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search questions (e.g., turnaround, silk, tracking, insurance)..."
                className="w-full pl-12 pr-10 py-3.5 sm:py-4 rounded-2xl bg-white dark:bg-[#0e1420] border border-slate-200/90 dark:border-slate-800 focus:border-slate-400 dark:focus:border-slate-600 outline-none text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 shadow-xs transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear question search"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
                >
                  <XMarkIcon className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Accordion List */}
            {filteredFaqs.length === 0 ? (
              <div className="rounded-3xl bg-white dark:bg-[#0e1420] border border-slate-200/80 dark:border-slate-800/80 p-10 text-center">
                <p className="text-base font-bold text-slate-900 dark:text-white">
                  No matching questions found
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 mb-5">
                  Try another keyword or ask our concierge directly.
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider text-white cursor-pointer"
                  style={{ backgroundColor: primaryColor }}
                >
                  Show All Questions
                </button>
              </div>
            ) : (
              <div className="space-y-3.5 sm:space-y-4">
                {filteredFaqs.map((faq) => (
                  <FAQItem
                    key={faq.originalIndex}
                    faq={faq}
                    isOpen={openIndex === faq.originalIndex}
                    onToggle={() =>
                      setOpenIndex(
                        openIndex === faq.originalIndex
                          ? null
                          : faq.originalIndex
                      )
                    }
                    primaryColor={primaryColor}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}