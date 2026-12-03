"use client";

import React from 'react';
import { EditableElement } from '@/components/site/EditableElement';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRightIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  MapPinIcon,
  EnvelopeIcon,
} from '@heroicons/react/24/outline';
import { useStoreContext } from '@/contexts/StoreContext';

export type ThemeSettings = {
  primaryColor?: string;
  secondaryColor?: string;
};

export type StoreForm = {
  id?: string;
  name?: string;
  slug?: string;
  contactEmail?: string;
  location?: string;
  ctaSection?: {
    title?: string;
    subtitle?: string;
    buttonLabel?: string;
    buttonHref?: string;
  };
  themeSettings?: ThemeSettings;
};

function BottomZigzagBorder({ color }: { color: string }) {
  return (
    <div aria-hidden="true" className="w-full h-[7px] overflow-hidden opacity-75 select-none">
      <svg className="w-full h-full block" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="cta-zigzag-bottom" width="14" height="7" patternUnits="userSpaceOnUse">
            <polyline points="0,7 7,1 14,7" fill="none" stroke={color} strokeWidth="1.25" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#cta-zigzag-bottom)" />
      </svg>
    </div>
  );
}

export default function CtaBoldSection({ pagedata }: { pagedata?: any }) {
  const { storeFormData } = useStoreContext();

  const goldAccent =
    pagedata?.themeSettings?.primaryColor ||
    storeFormData?.themeSettings?.primaryColor ||
    '#EAB308';
  const organizationSlug = pagedata?.slug || storeFormData?.slug || 'orchid-bridge';
  const companyId = storeFormData?.id || pagedata?.id;
  const firmName = pagedata?.name || storeFormData?.name || 'Orchid Bridge Limited';
  const contactEmail =
    pagedata?.contactEmail || storeFormData?.contactEmail || 'partnerships@orchidbridge.co.ke';
  const officeLocation =
    pagedata?.location || storeFormData?.location || 'Riverside Drive, Nairobi, Kenya';

  const [formData, setFormData] = React.useState({
    name: '',
    email: '',
    inquiryType: 'Business Investment Partnership',
    message: '',
  });
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitStatus, setSubmitStatus] = React.useState<'idle' | 'success' | 'error'>('idle');

  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || '/api';

  const ctaTitle =
    pagedata?.ctaSection?.title ||
    'Structure Your Next\n$Capital Partnership$';
  const ctaSubtitle =
    pagedata?.ctaSection?.subtitle ||
    `Whether you are scaling a commercial enterprise, executing an export-season trade cycle, or structuring financial instruments, ${firmName} invests alongside you as a committed partner in the outcome.`;
  const ctaButtonLabel = pagedata?.ctaSection?.buttonLabel || 'Submit Inquiry';
  const ctaButtonHref =
    pagedata?.ctaSection?.buttonHref || `/companyprofile/services?store=${organizationSlug}`;

  // Renders $Gold Italic$ spans inside serif headline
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim() || !formData.message.trim()) return;

    setIsSubmitting(true);
    setSubmitStatus('idle');

    const formattedContent = `NEW PARTNERSHIP INQUIRY\n\nName: ${formData.name}\nEmail: ${formData.email}\nFocus Area: ${formData.inquiryType}\n\nBrief:\n${formData.message}`;

    try {
      const res = await fetch(`${apiBaseUrl}/conversations/send-to-admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId, content: formattedContent }),
      });
      if (!res.ok) throw new Error('API Error');
      setSubmitStatus('success');
      setFormData({
        name: '',
        email: '',
        inquiryType: 'Business Investment Partnership',
        message: '',
      });
    } catch {
      setSubmitStatus('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      id="contact"
      className="relative w-full bg-[#060504] text-white font-sans overflow-hidden"
    >
      {/* Ambient Warm Radial Glow & Fine Architectural Grid */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[85vw] max-w-[960px] h-[520px] rounded-full opacity-[0.09] blur-[140px]"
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
        {/* UNIFIED ARCHITECTURAL BORDERED FRAME */}
        <motion.div
          initial={{ opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-[6px] border border-amber-500/20 bg-[#090705] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.8)] grid grid-cols-1 lg:grid-cols-12"
        >
          {/* LEFT COLUMN: EDITORIAL PITCH & DESK CREDENTIALS */}
          <div className="lg:col-span-6 p-7 sm:p-10 lg:p-14 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-amber-500/15 bg-gradient-to-br from-[#0F0B07] via-[#090705] to-[#090705]">
            <div className="space-y-6">
              {/* Eyebrow */}
              <div className="flex items-center gap-3">
                <span className="w-5 h-[1.5px] shrink-0" style={{ backgroundColor: goldAccent }} />
                <EditableElement
                  targetId="company-portfolio.home.ctaBold.tag"
                  componentKey="CtaBoldSection"
                  elementKey="tag"
                  label="CTA Eyebrow Tag"
                  type="text"
                  defaultValue="INITIATE A PARTNERSHIP"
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
              <h2 className="font-serif font-normal text-[#F5F5F0] text-[clamp(2rem,3.8vw+0.6rem,3.25rem)] leading-[1.1] tracking-[-0.02em]">
                <EditableElement
                  targetId="company-portfolio.home.ctaBold.title"
                  componentKey="CtaBoldSection"
                  elementKey="title"
                  label="CTA Title (wrap words in $...$ for gold italic)"
                  type="textarea"
                  defaultValue={ctaTitle}
                  inline
                >
                  {(val) => <>{renderFormattedTitle(val || ctaTitle)}</>}
                </EditableElement>
              </h2>

              {/* Narrative Copy */}
              <EditableElement
                targetId="company-portfolio.home.ctaBold.subtitle"
                componentKey="CtaBoldSection"
                elementKey="subtitle"
                label="CTA Subtitle"
                type="textarea"
                defaultValue={ctaSubtitle}
                inline
              >
                {(val) => (
                  <p className="text-zinc-400 text-sm sm:text-[15px] font-normal leading-[1.78] max-w-lg">
                    {val}
                  </p>
                )}
              </EditableElement>

              {/* Secondary Services Exploration Link */}
              <div className="pt-1">
                <Link
                  href={ctaButtonHref}
                  className="group inline-flex items-center gap-3 px-5 py-3 rounded-[4px] border border-amber-500/25 bg-[#0C0906] hover:bg-amber-500/10 hover:border-amber-400/60 text-white font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.2em] transition-all duration-200"
                >
                  <span>Explore Investment Mandates</span>
                  <ArrowRightIcon
                    className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-1"
                    style={{ color: goldAccent }}
                  />
                </Link>
              </div>
            </div>

            {/* Bottom Nairobi Desk Contact Coordinates */}
            <div className="mt-10 pt-7 border-t border-amber-500/15 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex items-start gap-3">
                <MapPinIcon
                  className="w-4 h-4 shrink-0 mt-0.5"
                  style={{ color: goldAccent }}
                />
                <div>
                  <span className="block font-mono text-[9px] uppercase tracking-[0.2em] text-zinc-500">
                    Headquarters
                  </span>
                  <span className="text-xs text-zinc-300 mt-0.5 block">{officeLocation}</span>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <EnvelopeIcon
                  className="w-4 h-4 shrink-0 mt-0.5"
                  style={{ color: goldAccent }}
                />
                <div className="min-w-0">
                  <span className="block font-mono text-[9px] uppercase tracking-[0.2em] text-zinc-500">
                    Direct Desk
                  </span>
                  <a
                    href={`mailto:${contactEmail}`}
                    className="text-xs text-zinc-300 hover:text-amber-300 transition-colors mt-0.5 block truncate"
                  >
                    {contactEmail}
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: INTERACTIVE DEAL & PARTNERSHIP BRIEF FORM */}
          <div className="lg:col-span-6 p-7 sm:p-10 lg:p-14 bg-[#070604] flex flex-col justify-center">
            <div className="mb-6">
              <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-500 block">
                DIRECT INVESTMENT DESK
              </span>
              <h3 className="font-serif text-xl sm:text-2xl font-normal text-[#F5F5F0] mt-1">
                Submit a Transaction or Growth Brief
              </h3>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="cta-name"
                    className="block font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400 mb-2"
                  >
                    Full Name / Principal
                  </label>
                  <input
                    id="cta-name"
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Wanjiku Mwangi"
                    className="w-full h-11 px-3.5 rounded-[4px] bg-[#0D0A07] border border-amber-500/20 focus:border-amber-400 focus:outline-none text-sm text-white placeholder:text-zinc-600 transition-colors"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cta-email"
                    className="block font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400 mb-2"
                  >
                    Corporate Email
                  </label>
                  <input
                    id="cta-email"
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="name@company.com"
                    className="w-full h-11 px-3.5 rounded-[4px] bg-[#0D0A07] border border-amber-500/20 focus:border-amber-400 focus:outline-none text-sm text-white placeholder:text-zinc-600 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="cta-type"
                  className="block font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400 mb-2"
                >
                  Capital Pillar
                </label>
                <select
                  id="cta-type"
                  value={formData.inquiryType}
                  onChange={(e) => setFormData({ ...formData, inquiryType: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-[4px] bg-[#0D0A07] border border-amber-500/20 focus:border-amber-400 focus:outline-none text-sm text-zinc-200 transition-colors"
                >
                  <option value="Business Investment Partnership">
                    Business Investment Partnership
                  </option>
                  <option value="Trade Finance & Transaction Investment">
                    Trade Finance &amp; Transaction Investment
                  </option>
                  <option value="Financial Instrument Sourcing">
                    Financial Instrument Sourcing (LCs / Guarantees)
                  </option>
                  <option value="Startup Investment">Startup Investment</option>
                  <option value="Institutional Partnership">
                    Institutional Partnership (Bank / SACCO)
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="cta-message"
                  className="block font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400 mb-2"
                >
                  Opportunity Overview &amp; Timeline
                </label>
                <textarea
                  id="cta-message"
                  rows={4}
                  required
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  placeholder="Briefly outline your business, transaction structure, capital requirement, and target timeline..."
                  className="w-full p-3.5 rounded-[4px] bg-[#0D0A07] border border-amber-500/20 focus:border-amber-400 focus:outline-none text-sm text-white placeholder:text-zinc-600 transition-colors resize-none"
                />
              </div>

              {/* Status Alerts */}
              <AnimatePresence mode="wait">
                {submitStatus === 'success' && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-start gap-2.5 p-3.5 rounded-[4px] bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs"
                  >
                    <CheckCircleIcon className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                    <span>
                      Your brief has been routed to the {firmName} investment desk. Our team will respond shortly.
                    </span>
                  </motion.div>
                )}

                {submitStatus === 'error' && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="flex items-start gap-2.5 p-3.5 rounded-[4px] bg-red-950/40 border border-red-500/30 text-red-300 text-xs"
                  >
                    <ExclamationTriangleIcon className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                    <span>
                      Unable to dispatch right now. Please try again or email {contactEmail} directly.
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Solid Amber-Gold Submit Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  style={{ backgroundColor: goldAccent }}
                  className="group w-full h-12 sm:h-[50px] px-7 rounded-[4px] text-[#0A0A0A] font-mono font-bold text-[11px] sm:text-xs uppercase tracking-[0.18em] hover:brightness-110 active:scale-[0.99] disabled:opacity-60 transition-all duration-200 flex items-center justify-center gap-2.5 shadow-[0_8px_25px_rgba(234,179,8,0.18)]"
                >
                  <EditableElement
                    targetId="company-portfolio.home.ctaBold.buttonText"
                    componentKey="CtaBoldSection"
                    elementKey="buttonText"
                    label="CTA Submit Button Label"
                    type="text"
                    defaultValue={ctaButtonLabel}
                    inline
                  >
                    {(val) => <span>{isSubmitting ? 'Dispatching Brief...' : val}</span>}
                  </EditableElement>
                  {!isSubmitting && (
                    <ArrowRightIcon className="w-3.5 h-3.5 stroke-[2.5] transition-transform duration-200 group-hover:translate-x-1" />
                  )}
                </button>
              </div>
            </form>
          </div>
        </motion.div>
      </div>

      {/* BOTTOM GOLD ZIGZAG FILIGREE BORDER */}
      <BottomZigzagBorder color={goldAccent} />
    </section>
  );
}