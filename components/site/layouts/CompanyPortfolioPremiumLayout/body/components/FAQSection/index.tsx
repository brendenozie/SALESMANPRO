"use client";

import React, { useState } from 'react';
import { EditableElement } from '@/components/site/EditableElement';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRightIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import { useRouter } from 'next/navigation';
import { FAQ } from '@/types/typings';

const answerVariants = {
  hidden: { opacity: 0, height: 0, marginTop: 0 },
  visible: {
    opacity: 1,
    height: 'auto',
    marginTop: 10,
    transition: {
      opacity: { duration: 0.25 },
      height: { duration: 0.35, ease: [0.16, 1, 0.3, 1] },
    },
  },
  exit: {
    opacity: 0,
    height: 0,
    marginTop: 0,
    transition: {
      opacity: { duration: 0.15 },
      height: { duration: 0.28, ease: [0.16, 1, 0.3, 1] },
    },
  },
};

type FAQItemProps = {
  faq: FAQ;
  index: number;
  isLast: boolean;
  goldAccent: string;
};

const FAQItem: React.FC<FAQItemProps> = ({ faq, index, isLast, goldAccent }) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div
      className={`group transition-colors duration-250 ${
        !isLast ? 'border-b border-amber-500/15' : ''
      } ${isOpen ? 'bg-amber-500/[0.025]' : 'hover:bg-amber-500/[0.015]'}`}
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="w-full py-6 sm:py-7 px-2 sm:px-4 text-left flex items-start justify-between gap-4 focus:outline-none"
      >
        <div className="min-w-0 flex-1">
          {/* Gold Dash + Bold Title */}
          <div className="flex items-center gap-3">
            <span
              className="w-3.5 h-[1.5px] shrink-0 transition-all duration-200 group-hover:w-5"
              style={{ backgroundColor: goldAccent }}
            />
            <EditableElement
              targetId={`company-portfolio.home.faq.item${index}.question`}
              componentKey="FAQSection"
              elementKey="question"
              label={`FAQ #${index + 1} Title / Question`}
              type="text"
              defaultValue={faq.question}
              inline
            >
              {(val) => (
                <h3 className="text-sm sm:text-[15px] font-bold text-[#F5F5F0] group-hover:text-white tracking-tight transition-colors">
                  {val}
                </h3>
              )}
            </EditableElement>
          </div>

          {/* Concise Preview Line When Collapsed */}
          {!isOpen && (
            <p className="mt-2 pl-6.5 text-xs sm:text-[13px] text-zinc-400 leading-[1.68] line-clamp-2 max-w-2xl">
              {faq.answer}
            </p>
          )}
        </div>

        {/* Chevron Indicator */}
        <span
          className="mt-0.5 p-1.5 rounded-[4px] border border-amber-500/15 bg-black/40 text-zinc-400 group-hover:text-amber-300 group-hover:border-amber-500/35 transition-all shrink-0"
          style={isOpen ? { borderColor: `${goldAccent}66`, color: goldAccent } : undefined}
        >
          <ChevronDownIcon
            className={`w-3.5 h-3.5 transition-transform duration-300 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {/* Expandable Full Answer */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="answer"
            variants={answerVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="overflow-hidden px-2 sm:px-4 pb-6 sm:pb-7"
          >
            <div className="pl-6.5 pr-2 sm:pr-8 text-xs sm:text-[13.5px] text-zinc-300 leading-[1.78] border-l border-amber-500/25 ml-1.5">
              <EditableElement
                targetId={`company-portfolio.home.faq.item${index}.answer`}
                componentKey="FAQSection"
                elementKey="answer"
                label={`FAQ #${index + 1} Full Answer`}
                type="textarea"
                defaultValue={faq.answer}
                inline
              >
                {(val) => <p>{val}</p>}
              </EditableElement>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const fallbackIntelFaqs: FAQ[] = [
  {
    id: 'ob-faq-1',
    question: 'Zero Debt Obligations',
    answer:
      'Businesses that partner with us take on no interest charges or fixed repayment schedules. Our return is earned through profit share and ownership in the outcome — full stop.',
    order: 1,
  },
  {
    id: 'ob-faq-2',
    question: 'Incentives Fully Aligned',
    answer:
      'We hold a position in every transaction we back. We succeed only when the businesses and trades we partner with succeed — making our commitment active, not passive.',
    order: 2,
  },
  {
    id: 'ob-faq-3',
    question: 'Speed & Structuring Expertise',
    answer:
      "Our founder's two decades across credit underwriting and trade finance allow us to assess and structure transactions at the pace real opportunities demand — particularly time-sensitive export deals.",
    order: 3,
  },
  {
    id: 'ob-faq-4',
    question: 'Deep African Market Knowledge',
    answer:
      'Headquartered in Nairobi with extensive experience across East and Southern Africa — we understand the market realities that determine whether a transaction succeeds or stalls.',
    order: 4,
  },
  {
    id: 'ob-faq-5',
    question: 'Disciplined Risk Management',
    answer:
      'Every partnership is assessed against the fundamentals of the underlying business: cash flow logic, market demand, counterparties, and a clear exit pathway — before any capital is committed.',
    order: 5,
  },
];

function BottomZigzagBorder({ color }: { color: string }) {
  return (
    <div aria-hidden="true" className="w-full h-[7px] overflow-hidden opacity-75 select-none">
      <svg className="w-full h-full block" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="faq-zigzag-bottom" width="14" height="7" patternUnits="userSpaceOnUse">
            <polyline points="0,7 7,1 14,7" fill="none" stroke={color} strokeWidth="1.25" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#faq-zigzag-bottom)" />
      </svg>
    </div>
  );
}

export default function FAQSection({ pagedata }: { pagedata?: any }) {
  const router = useRouter();
  const goldAccent = pagedata?.themeSettings?.primaryColor || '#EAB308';
  const organizationSlug = pagedata?.slug || 'orchid-bridge';

  const faqsToRender: FAQ[] =
    pagedata?.faqs && Array.isArray(pagedata.faqs) && pagedata.faqs.length > 0
      ? [...pagedata.faqs].sort((a, b) => (a.order || 0) - (b.order || 0))
      : fallbackIntelFaqs;

  const rawTitle = pagedata?.faqTitle || 'We Invest.\nWe Do Not $Lend$.';
  const rawDescription =
    pagedata?.faqDescription ||
    'This distinction is the foundation of everything we do. When Orchid Bridge partners with a business, we commit capital as a co-owner of the outcome — aligning our incentives completely with the success of the venture, not with the certainty of repayment regardless of what happens.';

  const renderFormattedTitle = (text: string) => {
    return text.split('\n').map((line, i, arr) => {
      if (!line.trim()) return null;
      const parts = line.split('$');
      return (
        <React.Fragment key={i}>
          {parts.map((part, idx) =>
            idx % 2 === 1 ? (
              <span key={idx} className="italic font-normal" style={{ color: goldAccent }}>
                {part}
              </span>
            ) : (
              <React.Fragment key={idx}>{part}</React.Fragment>
            )
          )}
          {i < arr.length - 1 && <br />}
        </React.Fragment>
      );
    });
  };

  const handleStartConversation = () => {
    const contactEl = document.getElementById('contact') || document.getElementById('trade-desk');
    if (contactEl) {
      contactEl.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    router.push(`/companyprofile/contact?store=${organizationSlug}`);
  };

  return (
    <section
      id="faq"
      className="relative w-full bg-[#060504] text-white font-sans overflow-hidden"
    >
      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-24 lg:py-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* LEFT COLUMN: STICKY EDITORIAL MANIFESTO & SOLID GOLD CTA */}
          <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-6">
            {/* Eyebrow */}
            <div className="flex items-center gap-3">
              <span className="w-5 h-[1.5px] shrink-0" style={{ backgroundColor: goldAccent }} />
              <EditableElement
                targetId="company-portfolio.home.faq.badge"
                componentKey="FAQSection"
                elementKey="badge"
                label="Section Eyebrow"
                type="text"
                defaultValue="WHY ORCHID BRIDGE"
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
            <EditableElement
              targetId="company-portfolio.home.faq.title"
              componentKey="FAQSection"
              elementKey="title"
              label="Section Serif Title (wrap words in $...$ for gold italic)"
              type="textarea"
              defaultValue={rawTitle}
              inline
            >
              {(val) => (
                <h2 className="font-serif font-normal text-[#F5F5F0] text-[clamp(2.2rem,4.2vw+0.65rem,3.65rem)] leading-[1.08] tracking-[-0.02em]">
                  {renderFormattedTitle(val || rawTitle)}
                </h2>
              )}
            </EditableElement>

            {/* Body Narrative */}
            <EditableElement
              targetId="company-portfolio.home.faq.description"
              componentKey="FAQSection"
              elementKey="description"
              label="Section Narrative"
              type="textarea"
              defaultValue={rawDescription}
              inline
            >
              {(val) => (
                <p className="text-zinc-400 text-xs sm:text-[13.5px] font-normal leading-[1.8] max-w-md">
                  {val}
                </p>
              )}
            </EditableElement>

            {/* Solid Amber-Gold CTA Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleStartConversation}
                style={{ backgroundColor: goldAccent }}
                className="group inline-flex items-center gap-2.5 px-6 py-3.5 rounded-[4px] text-[#0A0A0A] font-mono font-bold text-[10px] sm:text-[11px] uppercase tracking-[0.18em] hover:brightness-110 active:scale-[0.98] transition-all duration-200 shadow-[0_8px_25px_rgba(234,179,8,0.16)]"
              >
                <span>Start a Conversation</span>
                <ArrowRightIcon className="w-3.5 h-3.5 stroke-[2.5] transition-transform duration-200 group-hover:translate-x-1" />
              </button>
            </div>
          </div>

          {/* RIGHT COLUMN: DIVIDED EXPANDABLE PILLARS / FAQS */}
          <div className="lg:col-span-7 border-t border-b border-amber-500/15">
            {faqsToRender.map((faq, index) => (
              <FAQItem
                key={faq.id || index}
                faq={faq}
                index={index}
                isLast={index === faqsToRender.length - 1}
                goldAccent={goldAccent}
              />
            ))}
          </div>
        </div>
      </div>

      {/* BOTTOM GOLD ZIGZAG FILIGREE BORDER */}
      <BottomZigzagBorder color={goldAccent} />
    </section>
  );
}