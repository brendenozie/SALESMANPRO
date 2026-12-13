'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useStoreContext } from '@/contexts/StoreContext';
import {
  CheckCircleIcon,
  CpuChipIcon,
  CommandLineIcon,
  BoltIcon,
  EnvelopeIcon,
  UserIcon,
  ChatBubbleBottomCenterTextIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
  ShieldCheckIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/solid';

const SIGNAL_TYPES = [
  { id: 'general', label: 'General Inquiry', tag: '01' },
  { id: 'integration', label: 'Bulk / Trade Account', tag: '02' },
  { id: 'hardware', label: 'Hardware Specs', tag: '03' },
  { id: 'incident', label: 'Priority Dispatch', tag: '04' },
];

export default function NetworkIntegrationSection() {
  const { storeFormData } = useStoreContext();
  const primary = storeFormData?.themeSettings?.primaryColor || '#F59E0B';
  const secondary = storeFormData?.themeSettings?.secondaryColor || '#0EA5E9';

  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'success'>('idle');
  const [activeSignal, setActiveSignal] = useState('general');
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    message: '',
  });
  const [submittedTicket, setSubmittedTicket] = useState<{
    name: string;
    email: string;
    signalLabel: string;
    ticketId: string;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (status === 'error') {
      setStatus('idle');
      setErrorMessage('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim() || !formData.message.trim()) {
      return;
    }

    setStatus('loading');
    setErrorMessage('');

    const selectedMeta =
      SIGNAL_TYPES.find((t) => t.id === activeSignal)?.label || activeSignal;

    try {
      const response = await fetch('/api/conversations/send-to-admin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          storeId: storeFormData?._id || storeFormData?.id,
          signalType: activeSignal,
          name: formData.name.trim(),
          email: formData.email.trim(),
          message: `[${selectedMeta.toUpperCase()}] ${formData.message.trim()}`,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(
          errData?.message || 'Failed to dispatch inquiry. Please try again.'
        );
      }

      setSubmittedTicket({
        name: formData.name.trim(),
        email: formData.email.trim(),
        signalLabel: selectedMeta,
        ticketId: `REQ-${Math.floor(100000 + Math.random() * 900000)}`,
      });
      setStatus('success');
      setFormData({ name: '', email: '', message: '' });
    } catch (err: any) {
      console.error('Contact Submission Error:', err);
      setStatus('error');
      setErrorMessage(
        err?.message || 'Inquiry delivery failed. Please check your connection.'
      );
    }
  };

  const resetTerminal = () => {
    setFormData({ name: '', email: '', message: '' });
    setActiveSignal('general');
    setSubmittedTicket(null);
    setErrorMessage('');
    setStatus('idle');
  };

  return (
    <section
      aria-label="Direct Engineering and Procurement Dispatch"
      className="relative w-full py-14 sm:py-20 lg:py-24 bg-white dark:bg-[#09090b] border-t border-zinc-100 dark:border-zinc-900 overflow-hidden transition-colors duration-300"
    >
      {/* Precision Blueprint Grid Underlay */}
      <div
        className="absolute inset-0 opacity-[0.03] dark:opacity-[0.055] pointer-events-none text-zinc-900 dark:text-white"
        style={{
          backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
          backgroundSize: '36px 36px',
        }}
      />

      {/* Ambient Brand Spotlight */}
      <div
        className="absolute -bottom-28 left-1/3 w-[340px] sm:w-[560px] h-[340px] sm:h-[560px] rounded-full blur-[140px] opacity-12 dark:opacity-18 pointer-events-none"
        style={{ backgroundColor: primary }}
      />

      <div className="max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="relative rounded-2xl sm:rounded-3xl lg:rounded-[2.25rem] overflow-hidden bg-gradient-to-br from-zinc-900 via-[#121215] to-zinc-950 border border-zinc-800/90 shadow-2xl p-5 sm:p-10 md:p-14 lg:p-16 xl:p-20"
        >
          {/* Top Brand Accent Bar */}
          <div
            className="absolute top-0 inset-x-0 h-1 z-30"
            style={{ backgroundColor: primary }}
          />

          {/* Subtle Internal Blueprint Grid */}
          <div
            className="absolute inset-0 opacity-[0.06] pointer-events-none text-white"
            style={{
              backgroundImage: `linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)`,
              backgroundSize: '36px 36px',
            }}
          />

          {/* Ambient Internal Glow */}
          <div
            className="absolute -top-24 -right-24 w-[320px] sm:w-[460px] h-[320px] sm:h-[460px] rounded-full blur-[120px] opacity-20 pointer-events-none"
            style={{ backgroundColor: primary }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-14 items-center relative z-10">
            {/* =================================================================
                LEFT COLUMN: MISSION & CAPABILITIES (5 Cols on Desktop)
            ================================================================== */}
            <div className="lg:col-span-5 space-y-6 sm:space-y-8">
              <div
                className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.24em]"
                style={{
                  backgroundColor: `${primary}1A`,
                  borderColor: `${primary}4D`,
                  color: primary,
                }}
              >
                <CommandLineIcon className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Direct Dispatch Terminal</span>
              </div>

              <h2 className="text-[clamp(2rem,4.4vw,4rem)] font-black text-white leading-[0.96] tracking-tight uppercase">
                Sync With The{' '}
                <span className="block text-zinc-400">Core System</span>
              </h2>

              <p
                className="text-xs sm:text-sm md:text-base text-zinc-300 font-medium leading-relaxed border-l-4 pl-4 sm:pl-5 max-w-lg"
                style={{ borderColor: primary }}
              >
                Direct route to engineering and trade dispatch. Submit your
                project parameters to request bulk pricing, technical
                schematics, or priority equipment clearance.
              </p>

              {/* Feature Checklist */}
              <div className="grid grid-cols-1 xs:grid-cols-2 gap-3 pt-1">
                {[
                  { label: 'Bulk Trade Quotes', desc: 'Volume tier pricing' },
                  { label: 'Hardware Schematics', desc: 'CAD & load sheets' },
                  { label: 'Regional Dispatch', desc: 'Same-day logistics' },
                  { label: 'Technical Support', desc: 'Direct engineer line' },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-start gap-2.5 p-3 rounded-xl bg-white/[0.04] border border-white/10"
                  >
                    <CheckCircleIcon
                      className="w-4 h-4 mt-0.5 flex-shrink-0"
                      style={{ color: primary }}
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-extrabold text-white uppercase tracking-tight">
                        {item.label}
                      </span>
                      <span className="block text-[11px] font-medium text-zinc-400">
                        {item.desc}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* SLA Status Footer */}
              <div className="pt-2 flex items-center gap-3 text-xs font-mono text-zinc-400">
                <ShieldCheckIcon
                  className="w-4 h-4 flex-shrink-0"
                  style={{ color: secondary }}
                />
                <span>AVG RESPONSE TIME: &lt; 15 MINS // ENCRYPTED</span>
              </div>
            </div>

            {/* =================================================================
                RIGHT COLUMN: INTERACTIVE DISPATCH CONSOLE (7 Cols on Desktop)
            ================================================================== */}
            <div className="lg:col-span-7">
              <AnimatePresence mode="wait">
                {status !== 'success' ? (
                  <motion.div
                    key="terminal-form"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.3 }}
                    className="rounded-2xl sm:rounded-3xl bg-zinc-950/95 border border-zinc-800/90 p-5 sm:p-8 lg:p-10 shadow-2xl relative overflow-hidden"
                  >
                    {/* Console Top Telemetry Header */}
                    <div className="flex items-center justify-between gap-4 pb-4 mb-6 border-b border-zinc-800/90">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[10px] sm:text-xs text-zinc-400 tracking-wider">
                        <span
                          className="w-1.5 h-1.5 rounded-full animate-pulse"
                          style={{ backgroundColor: primary }}
                        />
                        <span>SECURE_CHANNEL // READY</span>
                      </div>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-5 sm:space-y-6">
                      {/* Step 1: Signal Classification Pills */}
                      <div className="space-y-2.5">
                        <label className="block font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.2em] text-zinc-400">
                          01. Inquiry Classification
                        </label>
                        <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-4 gap-2">
                          {SIGNAL_TYPES.map((type) => {
                            const isSelected = activeSignal === type.id;
                            return (
                              <button
                                key={type.id}
                                type="button"
                                onClick={() => setActiveSignal(type.id)}
                                style={
                                  isSelected
                                    ? {
                                      backgroundColor: primary,
                                      borderColor: primary,
                                      color: '#ffffff',
                                    }
                                    : undefined
                                }
                                className={`px-3 py-2.5 sm:py-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1 ${isSelected
                                    ? 'shadow-md'
                                    : 'bg-zinc-900/90 border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white'
                                  }`}
                              >
                                <span
                                  className={`font-mono text-[9px] font-bold ${isSelected ? 'text-white/80' : 'text-zinc-500'
                                    }`}
                                >
                                  //{type.tag}
                                </span>
                                <span className="text-[11px] font-extrabold leading-tight">
                                  {type.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Step 2: Name & Email Inputs */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                        <div className="space-y-2">
                          <label
                            htmlFor="dispatch-name"
                            className="flex items-center gap-2 font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.18em] text-zinc-400"
                          >
                            <UserIcon
                              className="w-3.5 h-3.5"
                              style={{ color: primary }}
                            />
                            <span>Operator / Company Name</span>
                          </label>
                          <input
                            id="dispatch-name"
                            type="text"
                            name="name"
                            required
                            value={formData.name}
                            onChange={handleInputChange}
                            placeholder="e.g. Eng. Kamau / Apex Works"
                            className="w-full rounded-xl bg-zinc-900/90 border border-zinc-800 px-4 py-3 sm:py-3.5 text-sm text-white placeholder:text-zinc-500 outline-none transition-all focus:border-zinc-500 focus:ring-2"
                            style={
                              {
                                caretColor: primary,
                                '--tw-ring-color': `${primary}40`,
                              } as React.CSSProperties
                            }
                          />
                        </div>

                        <div className="space-y-2">
                          <label
                            htmlFor="dispatch-email"
                            className="flex items-center gap-2 font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.18em] text-zinc-400"
                          >
                            <EnvelopeIcon
                              className="w-3.5 h-3.5"
                              style={{ color: primary }}
                            />
                            <span>Return Email Address</span>
                          </label>
                          <input
                            id="dispatch-email"
                            type="email"
                            name="email"
                            required
                            value={formData.email}
                            onChange={handleInputChange}
                            placeholder="name@company.com"
                            className="w-full rounded-xl bg-zinc-900/90 border border-zinc-800 px-4 py-3 sm:py-3.5 text-sm text-white placeholder:text-zinc-500 outline-none transition-all focus:border-zinc-500 focus:ring-2"
                            style={
                              {
                                caretColor: primary,
                                '--tw-ring-color': `${primary}40`,
                              } as React.CSSProperties
                            }
                          />
                        </div>
                      </div>

                      {/* Step 3: Message / Specifications Payload */}
                      <div className="space-y-2">
                        <label
                          htmlFor="dispatch-message"
                          className="flex items-center gap-2 font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.18em] text-zinc-400"
                        >
                          <ChatBubbleBottomCenterTextIcon
                            className="w-3.5 h-3.5"
                            style={{ color: primary }}
                          />
                          <span>Project Specifications / Message</span>
                        </label>
                        <textarea
                          id="dispatch-message"
                          name="message"
                          required
                          rows={4}
                          value={formData.message}
                          onChange={handleInputChange}
                          placeholder="Describe required tools, quantities, site location, or technical specifications..."
                          className="w-full rounded-xl bg-zinc-900/90 border border-zinc-800 px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none transition-all focus:border-zinc-500 focus:ring-2 resize-none"
                          style={
                            {
                              caretColor: primary,
                              '--tw-ring-color': `${primary}40`,
                            } as React.CSSProperties
                          }
                        />
                      </div>

                      {/* Inline Error Feedback */}
                      {status === 'error' && errorMessage && (
                        <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-semibold">
                          <ExclamationTriangleIcon className="w-4 h-4 flex-shrink-0" />
                          <span>{errorMessage}</span>
                        </div>
                      )}

                      {/* Step 4: Submit Button */}
                      <motion.button
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.99 }}
                        type="submit"
                        disabled={status === 'loading'}
                        className="w-full py-3.5 sm:py-4 px-6 rounded-xl sm:rounded-2xl text-white font-extrabold text-xs uppercase tracking-[0.18em] flex items-center justify-center gap-3 shadow-lg hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        style={{ backgroundColor: primary }}
                      >
                        {status === 'loading' ? (
                          <>
                            <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            <span>Transmitting Request...</span>
                          </>
                        ) : (
                          <>
                            <BoltIcon className="w-4 h-4 flex-shrink-0" />
                            <span>Dispatch Inquiry</span>
                          </>
                        )}
                      </motion.button>
                    </form>
                  </motion.div>
                ) : (
                  /* ===============================================================
                      SUCCESS CONFIRMATION RECEIPT
                  =============================================================== */
                  <motion.div
                    key="terminal-success"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.35 }}
                    className="rounded-2xl sm:rounded-3xl bg-zinc-950 border border-zinc-800 p-6 sm:p-10 lg:p-12 text-center shadow-2xl relative overflow-hidden"
                  >
                    <div
                      className="absolute top-0 inset-x-0 h-1"
                      style={{ backgroundColor: primary }}
                    />

                    <div
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl mx-auto mb-6 flex items-center justify-center border border-white/10"
                      style={{ backgroundColor: `${primary}20` }}
                    >
                      <CpuChipIcon
                        className="w-8 h-8 sm:w-10 sm:h-10 animate-pulse"
                        style={{ color: primary }}
                      />
                    </div>

                    <span
                      className="inline-block px-3 py-1 rounded-full font-mono text-[10px] font-extrabold uppercase tracking-[0.22em] mb-3"
                      style={{
                        backgroundColor: `${primary}1A`,
                        color: primary,
                      }}
                    >
                      Dispatch Confirmed
                    </span>

                    <h3 className="text-2xl sm:text-4xl font-black text-white uppercase tracking-tight mb-2">
                      Transmission Received
                    </h3>

                    <p className="text-xs sm:text-sm text-zinc-400 font-medium max-w-md mx-auto mb-6">
                      Your request has been routed to our engineering and trade
                      dispatch desk. A specialist will respond shortly.
                    </p>

                    {submittedTicket && (
                      <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 sm:p-5 text-left font-mono text-xs max-w-md mx-auto space-y-2 mb-7">
                        <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                          <span className="text-[10px] font-bold uppercase text-zinc-500">
                            Routing Receipt
                          </span>
                          <span
                            className="text-[11px] font-extrabold"
                            style={{ color: primary }}
                          >
                            {submittedTicket.ticketId}
                          </span>
                        </div>
                        <p className="text-zinc-300 truncate">
                          <span className="text-zinc-500">Operator:</span>{' '}
                          {submittedTicket.name}
                        </p>
                        <p className="text-zinc-300 truncate">
                          <span className="text-zinc-500">Category:</span>{' '}
                          {submittedTicket.signalLabel}
                        </p>
                        <p className="text-zinc-300 truncate">
                          <span className="text-zinc-500">Reply To:</span>{' '}
                          {submittedTicket.email}
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={resetTerminal}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white text-zinc-950 font-extrabold text-xs uppercase tracking-[0.14em] hover:bg-zinc-200 transition-colors cursor-pointer"
                    >
                      <WrenchScrewdriverIcon className="w-4 h-4" />
                      <span>Submit Another Inquiry</span>
                      <ArrowPathIcon className="w-3.5 h-3.5" />
                    </button>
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