'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useStoreContext } from '@/contexts/StoreContext';
import {
  CheckCircleIcon,
  FireIcon,
  WrenchScrewdriverIcon,
  CheckBadgeIcon,
  BellAlertIcon,
  UserIcon,
  EnvelopeIcon,
  ChatBubbleBottomCenterTextIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon
} from '@heroicons/react/24/solid';

const DISPATCH_CLASSIFICATIONS = [
  { id: 'tuning', code: '01', label: 'Dyno Tuning' },
  { id: 'parts', code: '02', label: 'OEM Sourcing' },
  { id: 'build', code: '03', label: 'Custom Build' },
  { id: 'general', code: '04', label: 'Pit Support' }
];

const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || '/api';

interface SubmittedReceipt {
  ticketId: string;
  name: string;
  email: string;
  classification: string;
}

export default function AutomotiveDispatchSection() {
  const { storeFormData } = useStoreContext();
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#F59E0B';

  const [activeClassification, setActiveClassification] = useState('tuning');
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    message: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [submittedReceipt, setSubmittedReceipt] = useState<SubmittedReceipt | null>(null);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (submitStatus === 'error') {
      setSubmitStatus('idle');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    setSubmitStatus('idle');

    const selectedClassObj =
      DISPATCH_CLASSIFICATIONS.find((c) => c.id === activeClassification) ||
      DISPATCH_CLASSIFICATIONS[0];

    const formattedContent = [
      'NEW GARAGE DISPATCH INQUIRY',
      `Classification: ${selectedClassObj.code} // ${selectedClassObj.label}`,
      `Name: ${formData.name}`,
      `Email: ${formData.email}`,
      '',
      'Specs / Message:',
      formData.message
    ].join('\n');

    try {
      const res = await fetch(`${apiBaseUrl}/conversations/send-to-admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: storeFormData?.id,
          content: formattedContent
        })
      });

      if (!res.ok) throw new Error('Dispatch API Error');

      setSubmittedReceipt({
        ticketId: `PIT-${Math.floor(100000 + Math.random() * 900000)}`,
        name: formData.name,
        email: formData.email,
        classification: `${selectedClassObj.code} // ${selectedClassObj.label}`
      });
      setSubmitStatus('success');
      setFormData({ name: '', email: '', message: '' });
    } catch {
      setSubmitStatus('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetTerminal = () => {
    setFormData({ name: '', email: '', message: '' });
    setActiveClassification('tuning');
    setSubmitStatus('idle');
    setSubmittedReceipt(null);
  };

  return (
    <section
      style={{ '--primary-color': primaryColor } as React.CSSProperties}
      className="relative py-14 sm:py-20 lg:py-24 overflow-hidden bg-zinc-50/70 dark:bg-[#09090b] border-t border-zinc-200/80 dark:border-zinc-900 transition-colors duration-300"
    >
      {/* Subtle Architectural Dot Grid */}
      <div
        className="absolute inset-0 opacity-[0.035] dark:opacity-[0.06] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
          backgroundSize: '32px 32px'
        }}
      />

      {/* Ambient Accent Glow */}
      <div
        className="absolute -bottom-24 left-[12%] w-[380px] sm:w-[600px] h-[380px] sm:h-[600px] rounded-full blur-[160px] opacity-10 dark:opacity-15 pointer-events-none"
        style={{ backgroundColor: primaryColor }}
      />

      <div className="max-w-[1760px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="relative bg-white dark:bg-[#0f0f12] rounded-2xl sm:rounded-3xl lg:rounded-[2.25rem] border border-zinc-200/90 dark:border-zinc-800/90 shadow-2xl shadow-zinc-200/70 dark:shadow-black/60 p-6 sm:p-10 md:p-14 lg:p-16 xl:p-20 overflow-hidden"
        >
          {/* Ambient Corner Lighting */}
          <div
            className="absolute -top-32 -right-32 w-80 h-80 rounded-full blur-[130px] opacity-15 pointer-events-none"
            style={{ backgroundColor: primaryColor }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 xl:gap-20 items-center relative z-10">
            {/* Left Content: Pit Crew Pitch (6 Columns) */}
            <div className="lg:col-span-6 space-y-6 sm:space-y-8">
              <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 shadow-xs">
                <BellAlertIcon
                  className="w-4 h-4 animate-bounce"
                  style={{ color: primaryColor }}
                />
                <span className="font-mono text-[10px] sm:text-xs font-black uppercase tracking-[0.22em] text-zinc-700 dark:text-zinc-300">
                  Pit Crew Dispatch
                </span>
              </div>

              <h2 className="text-3xl sm:text-5xl md:text-6xl font-black text-zinc-950 dark:text-white leading-[0.96] tracking-tight uppercase">
                Join The{' '}
                <span style={{ color: primaryColor }}>
                  Starting Grid
                </span>
              </h2>

              <p
                className="text-sm sm:text-base text-zinc-600 dark:text-zinc-300 font-medium max-w-xl leading-relaxed border-l-2 pl-4 sm:pl-5"
                style={{ borderColor: primaryColor }}
              >
                Initiate a custom build request, source hard-to-find OEM parts, or connect
                directly with our performance technicians for fitment and tuning support.
              </p>

              {/* 2x2 Feature Matrix */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4 pt-4 border-t border-zinc-200/80 dark:border-zinc-800/80">
                {[
                  { title: 'OEM Parts Sourcing', desc: 'Direct factory & aftermarket access' },
                  { title: 'Performance Tuning', desc: 'Stage I–III calibration specs' },
                  { title: 'Priority Pit Support', desc: 'Under 24-hour technician response' },
                  { title: 'Direct Dispatch Log', desc: 'Tracked request routing ticket' }
                ].map((item) => (
                  <div
                    key={item.title}
                    className="p-3.5 rounded-2xl bg-zinc-50/90 dark:bg-zinc-900/75 border border-zinc-200/80 dark:border-zinc-800/80 flex items-start gap-3"
                  >
                    <CheckCircleIcon
                      className="w-5 h-5 flex-shrink-0 mt-0.5"
                      style={{ color: primaryColor }}
                    />
                    <div>
                      <span className="block text-xs font-extrabold text-zinc-900 dark:text-zinc-100 uppercase tracking-wide">
                        {item.title}
                      </span>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Content: Dispatch Terminal Form (6 Columns) */}
            <div className="lg:col-span-6 relative w-full">
              <AnimatePresence mode="wait">
                {submitStatus !== 'success' ? (
                  <motion.div
                    key="form"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.3 }}
                    className="p-5 sm:p-8 lg:p-9 bg-zinc-50/90 dark:bg-zinc-900/90 border border-zinc-200/90 dark:border-zinc-800 rounded-2xl sm:rounded-3xl shadow-xl relative overflow-hidden"
                  >
                    {/* Top Dynamic Accent Line */}
                    <div
                      className="absolute top-0 inset-x-0 h-1"
                      style={{ backgroundColor: primaryColor }}
                    />

                    {/* Terminal Status Bar */}
                    <div className="flex items-center justify-between gap-2 pb-4 mb-6 border-b border-zinc-200/80 dark:border-zinc-800/80">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                        <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                        <span
                          className="w-2.5 h-2.5 rounded-full animate-pulse"
                          style={{ backgroundColor: primaryColor }}
                        />
                      </div>
                      <span className="font-mono text-[10px] font-bold text-zinc-400 dark:text-zinc-500 tracking-widest">
                        DISPATCH // GARAGE-LINK
                      </span>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-5">
                      {/* Name & Email Row */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="dispatch-name"
                            className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-zinc-600 dark:text-zinc-300"
                          >
                            <UserIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
                            <span>Your Name</span>
                          </label>
                          <input
                            id="dispatch-name"
                            type="text"
                            name="name"
                            required
                            value={formData.name}
                            onChange={handleInputChange}
                            placeholder="e.g. Alex Kamau"
                            className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl py-3 px-4 text-zinc-950 dark:text-white text-sm font-medium outline-none transition-all focus:ring-2"
                            style={
                              {
                                '--tw-ring-color': primaryColor,
                                caretColor: primaryColor
                              } as React.CSSProperties
                            }
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="dispatch-email"
                            className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-zinc-600 dark:text-zinc-300"
                          >
                            <EnvelopeIcon
                              className="w-3.5 h-3.5"
                              style={{ color: primaryColor }}
                            />
                            <span>Email Address</span>
                          </label>
                          <input
                            id="dispatch-email"
                            type="email"
                            name="email"
                            required
                            value={formData.email}
                            onChange={handleInputChange}
                            placeholder="driver@example.com"
                            className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl py-3 px-4 text-zinc-950 dark:text-white text-sm font-medium outline-none transition-all focus:ring-2"
                            style={
                              {
                                '--tw-ring-color': primaryColor,
                                caretColor: primaryColor
                              } as React.CSSProperties
                            }
                          />
                        </div>
                      </div>

                      {/* Request Classification Selector */}
                      <div className="space-y-2">
                        <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                          <WrenchScrewdriverIcon
                            className="w-3.5 h-3.5"
                            style={{ color: primaryColor }}
                          />
                          <span>Request Classification</span>
                        </span>

                        <div className="grid grid-cols-2 gap-2.5">
                          {DISPATCH_CLASSIFICATIONS.map((opt) => {
                            const isSelected = activeClassification === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setActiveClassification(opt.id)}
                                style={
                                  isSelected
                                    ? {
                                        borderColor: primaryColor,
                                        backgroundColor: `${primaryColor}14`
                                      }
                                    : undefined
                                }
                                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                  isSelected
                                    ? 'shadow-xs'
                                    : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                                }`}
                              >
                                <span
                                  className="block font-mono text-[9px] font-black tracking-wider mb-0.5"
                                  style={{ color: isSelected ? primaryColor : '#71717a' }}
                                >
                                  CH-{opt.code}
                                </span>
                                <span className="block text-xs font-extrabold uppercase tracking-wide text-zinc-900 dark:text-zinc-100">
                                  {opt.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Vehicle & Part Specs Textarea */}
                      <div className="space-y-1.5">
                        <label
                          htmlFor="dispatch-message"
                          className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-zinc-600 dark:text-zinc-300"
                        >
                          <ChatBubbleBottomCenterTextIcon
                            className="w-3.5 h-3.5"
                            style={{ color: primaryColor }}
                          />
                          <span>Vehicle & Part Specifications</span>
                        </label>
                        <textarea
                          id="dispatch-message"
                          name="message"
                          required
                          rows={3}
                          value={formData.message}
                          onChange={handleInputChange}
                          placeholder="Share your vehicle make/model, year, or part requirements..."
                          className="w-full bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl py-3 px-4 text-zinc-950 dark:text-white text-sm font-medium outline-none transition-all focus:ring-2 resize-none"
                          style={
                            {
                              '--tw-ring-color': primaryColor,
                              caretColor: primaryColor
                            } as React.CSSProperties
                          }
                        />
                      </div>

                      {/* Error Banner if API Request Fails */}
                      {submitStatus === 'error' && (
                        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-semibold">
                          <ExclamationTriangleIcon className="w-4 h-4 flex-shrink-0" />
                          <span>
                            Could not transmit dispatch right now. Please check your connection and
                            try again.
                          </span>
                        </div>
                      )}

                      {/* Primary Submit CTA */}
                      <motion.button
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.98 }}
                        type="submit"
                        disabled={isSubmitting}
                        style={{ backgroundColor: primaryColor }}
                        className="w-full py-4 px-6 rounded-xl text-zinc-950 font-black text-xs sm:text-sm uppercase tracking-[0.18em] flex items-center justify-center gap-2.5 shadow-lg hover:brightness-105 transition-all disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {isSubmitting ? (
                          <>
                            <span className="w-4 h-4 border-2 border-zinc-950/30 border-t-zinc-950 rounded-full animate-spin" />
                            <span>Transmitting...</span>
                          </>
                        ) : (
                          <>
                            <FireIcon className="w-4 h-4" />
                            <span>Send Garage Dispatch</span>
                          </>
                        )}
                      </motion.button>

                      <p className="text-center font-mono text-[10px] text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">
                        Zero spam · Direct pit-crew routing
                      </p>
                    </form>
                  </motion.div>
                ) : (
                  <motion.div
                    key="success"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.35 }}
                    className="p-7 sm:p-10 rounded-2xl sm:rounded-3xl bg-zinc-950 text-white border border-zinc-800 text-center relative overflow-hidden shadow-2xl"
                  >
                    {/* Top Accent Bar */}
                    <div
                      className="absolute top-0 inset-x-0 h-1.5"
                      style={{ backgroundColor: primaryColor }}
                    />

                    <div className="relative z-10 flex flex-col items-center">
                      <div
                        className="w-16 h-16 rounded-2xl flex items-center justify-center mb-5 shadow-lg text-zinc-950"
                        style={{ backgroundColor: primaryColor }}
                      >
                        <CheckBadgeIcon className="w-9 h-9" />
                      </div>

                      <span
                        className="font-mono text-[10px] font-black uppercase tracking-[0.25em] mb-1.5"
                        style={{ color: primaryColor }}
                      >
                        Signal Confirmed
                      </span>

                      <h3 className="text-2xl sm:text-4xl font-black uppercase tracking-tight mb-2.5">
                        Clear To Race
                      </h3>

                      <p className="text-xs sm:text-sm text-zinc-300 max-w-sm leading-relaxed mb-6">
                        Your inquiry has been logged and routed directly to our technical team.
                      </p>

                      {submittedReceipt && (
                        <div className="w-full max-w-sm bg-zinc-900/90 border border-zinc-800 rounded-2xl p-4 sm:p-5 text-left font-mono text-[11px] space-y-2 mb-7">
                          <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                            <span className="text-[9px] font-bold uppercase tracking-widest text-zinc-400">
                              Dispatch Ticket
                            </span>
                            <span
                              className="font-black"
                              style={{ color: primaryColor }}
                            >
                              {submittedReceipt.ticketId}
                            </span>
                          </div>
                          <p className="truncate text-zinc-200">
                            <span className="text-zinc-500">DRIVER:</span>{' '}
                            {submittedReceipt.name}
                          </p>
                          <p className="truncate text-zinc-200">
                            <span className="text-zinc-500">CHANNEL:</span>{' '}
                            {submittedReceipt.classification}
                          </p>
                          <p className="truncate text-zinc-200">
                            <span className="text-zinc-500">CONTACT:</span>{' '}
                            {submittedReceipt.email}
                          </p>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={resetTerminal}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-extrabold uppercase tracking-wider text-white transition-colors cursor-pointer"
                      >
                        <ArrowPathIcon className="w-3.5 h-3.5" style={{ color: primaryColor }} />
                        <span>Send Another Request</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}